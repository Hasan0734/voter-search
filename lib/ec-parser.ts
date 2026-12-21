/**
 * Raw EC Form-1 PDF parser — the heart of this app.
 *
 * WHY THIS EXISTS
 * ---------------
 * Bangladesh Election Commission voter-list PDFs are generated with iText
 * and an embedded custom "Bangla" CID font (Identity-H). The font's
 * ToUnicode CMap maps only ~74 basic characters. The 67 shaped glyphs
 * (conjuncts like ক্ষ, ন্ত, ণ্ড, গ্র, স্ত্র and vowel-sign variants) have NO
 * Unicode mapping, so normal text extraction (PDF.js, pdftotext, copy-paste)
 * silently drops them and Bangla breaks:
 *   ভোটার -> ভাটার, পেশা -> পশা, জন্ম -> জ, মণ্ডল -> ম ডল, শিক্ষক -> িশ ক
 *
 * No amount of text normalization can recover glyphs that were dropped.
 * But the glyph CIDs themselves are present in the PDF content stream and
 * are stable for this font. So we parse the PDF binary directly:
 *   1. Inflate the FlateDecode streams.
 *   2. Read BT...ET text blocks: Td position + hex Tj strings (2-byte CIDs).
 *   3. Decode CIDs with the file's own ToUnicode map + SHAPED_GLYPHS below
 *      (identified from the embedded font's glyph sheet + word contexts,
 *      verified against a real 104-page EC PDF: 1822 records, all clean).
 *   4. Convert visual glyph order to logical Unicode order
 *      (preposed ি/ে/ৈ, রেফ, split ো/ৌ, ...).
 *   5. Rebuild records from the 3-column box layout using coordinates.
 *
 * If a PDF is not in this format, parseEcPdf returns null and the caller
 * falls back to PDF.js text extraction (lib/pdf-fallback.ts).
 */

import type { AreaMeta, ParseProgress, ParseResult, VoterRecord } from "./types";

/* ------------------------------------------------------------------ */
/* Glyph tables                                                        */
/* ------------------------------------------------------------------ */

// Private-use markers for glyphs that need reordering, not direct output.
const REF = "\uE001"; // রেফ mark — follows its cluster in the stream
const E_KAR = "\uE002"; // preposed ে glyph (also first half of ো/ৌ)
const OI_KAR = "\uE003"; // preposed ৈ glyph

/**
 * Shaped/conjunct glyphs with no ToUnicode mapping in the EC "Bangla" font.
 * CID -> Unicode sequence (logical order within the glyph itself).
 */
export const SHAPED_GLYPHS: Record<number, string> = {
  0x0079: "ক্", 0x008c: "ণ্", 0x008e: "ফ্ফ", 0x0098: "হ্",
  0x00cb: "্য", 0x00ce: REF, 0x00cf: E_KAR, 0x00d0: OI_KAR,
  0x00d1: "ক্ক", 0x00d4: "ক্স", 0x00d7: "ক্ত", 0x00d8: "ক্র",
  0x00d9: "ক্ষ", 0x00dd: "ক্ব", 0x00e5: "গ্র", 0x00ea: "ঙ্গ",
  0x00ee: "ব্ল", 0x00f5: "জ্জ", 0x00f8: "জ্ঞ", 0x00fa: "জ্ব",
  0x00fb: "ঞ্চ", 0x00fd: "ঞ্জ", 0x0103: "ড্র", 0x0113: "ত্ত",
  0x0114: "ত্র", 0x0117: "দ্দ", 0x0119: "দ্র", 0x011c: "দ্ধ",
  0x0122: "ন্ত", 0x0124: "ন্দ", 0x0125: "ন্ম", 0x0127: "ন্দ্র",
  0x0128: "ন্ন", 0x0129: "ন্স", 0x012f: "ন্য", 0x0131: "প্ল",
  0x0134: "প্র", 0x013a: "ব্দ", 0x013c: "ব্ব", 0x013d: "ব্র",
  0x0142: "ন্দ্রা", 0x0144: "ম্ব", 0x0147: "ম্ম", 0x014c: "ল্ল",
  0x0150: "ল্প", 0x0154: "শ্চ", 0x0158: "শ্র", 0x0159: "শ্য",
  0x015b: "শ্ব", 0x015e: "স্ট", 0x0162: "স্ট্র", 0x0166: "স্ক",
  0x0168: "ষ্ট", 0x0169: "স্ত", 0x016b: "স্ন", 0x0171: "স্ত্র",
  0x017d: "গু", 0x017f: "নু", 0x0180: "সু", 0x0181: "রু",
  0x0182: "রূ", 0x0183: "দু", 0x0184: "শু", 0x0185: "হৃ",
  0x0186: "হু", 0x018f: "ন্দু", 0x01a3: "কু",
};

/**
 * Basic CID -> Unicode map as found in real EC PDFs. In production the map
 * is read from each file's own ToUnicode CMap; this default exists for
 * tests and as a safety net if a file's CMap cannot be read.
 * (Note: প = 0x003e, জ = 0x0031 — verified against the real file.)
 */
export const DEFAULT_BASIC_CID_MAP: Record<number, string> = {
  0x0003: " ", 0x000b: "(", 0x000c: ")", 0x000d: "*", 0x000e: "+",
  0x000f: ",", 0x0010: "-", 0x0011: ".", 0x0012: "/", 0x0013: ":",
  0x001b: "ঁ", 0x001c: "ং", 0x001d: "ঃ", 0x001e: "অ", 0x001f: "আ",
  0x0020: "ই", 0x0021: "ঈ", 0x0022: "উ", 0x0026: "এ", 0x0028: "ও",
  0x002a: "ক", 0x002b: "খ", 0x002c: "গ", 0x002d: "ঘ", 0x002e: "ঙ",
  0x002f: "চ", 0x0030: "ছ", 0x0031: "জ", 0x0033: "ঞ", 0x0034: "ট",
  0x0035: "ঠ", 0x0036: "ড", 0x0038: "ণ", 0x0039: "ত", 0x003a: "থ",
  0x003b: "দ", 0x003c: "ধ", 0x003d: "ন", 0x003e: "প", 0x003f: "ফ",
  0x0040: "ব", 0x0041: "ভ", 0x0042: "ম", 0x0043: "য", 0x0044: "র",
  0x0045: "ল", 0x0046: "শ", 0x0047: "ষ", 0x0048: "স", 0x0049: "হ",
  0x004b: "া", 0x004c: "ি", 0x004d: "ী", 0x004e: "ু", 0x004f: "ূ",
  0x0050: "ৃ", 0x0052: "ে", 0x0053: "ৈ", 0x0056: "্", 0x0057: "ৎ",
  0x0058: "ৗ", 0x0059: "\u09dc", 0x005b: "\u09df",
  0x0060: "০", 0x0061: "১", 0x0062: "২", 0x0063: "৩", 0x0064: "৪",
  0x0065: "৫", 0x0066: "৬", 0x0067: "৭", 0x0068: "৮", 0x0069: "৯",
  0x0078: "◌",
};

/* ------------------------------------------------------------------ */
/* CID decoding + visual -> logical order normalization                */
/* ------------------------------------------------------------------ */

/** Decode a CID sequence to (still visual-order) Unicode text. */
export function decodeCids(
  codes: number[],
  toUnicode: Record<number, string> = DEFAULT_BASIC_CID_MAP,
): string {
  let out = "";
  for (const code of codes) {
    if (SHAPED_GLYPHS[code] !== undefined) out += SHAPED_GLYPHS[code];
    else if (toUnicode[code] !== undefined) out += toUnicode[code];
    else out += `{${code.toString(16).padStart(4, "0")}}`;
  }
  return out;
}

// Consonants, including \u09df (U+09DF), \u09dc (U+09DC), \u09dd (U+09DD).
const CONS = new Set(
  "কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহ\u09dc\u09dd\u09df".split(""),
);
const HASANT = "্";

/** End index (exclusive) of the consonant cluster starting at `i`. */
function clusterEnd(s: string, i: number): number {
  let j = i;
  if (j < s.length && CONS.has(s[j])) {
    j += 1;
    while (j + 1 < s.length && s[j] === HASANT && CONS.has(s[j + 1])) j += 2;
  }
  return j;
}

/**
 * Convert visual glyph order (as stored in the PDF) to logical Unicode.
 * Examples: িপতা -> পিতা, ে+ভা -> ভো, ও\u09dfাড+রেফ -> ও\u09dfার্ড,
 * হ,ে,\u09df,ে,ছ -> হ\u09dfেছে, চঁাদপুর -> চাঁদপুর.
 */
export function normalizeBangla(input: string): string {
  // 0) Compose nukta forms so \u09df/\u09dc/\u09dd are single consonants for clustering
  //    (sources vary: U+09DF vs য+়, U+09DC vs ড+়, U+09DD vs ঢ+়).
  input = input
    .replace(/য\u09bc/g, "\u09df")
    .replace(/ড\u09bc/g, "\u09dc")
    .replace(/ঢ\u09bc/g, "\u09dd");

  // 1) রেফ: follows its cluster in the stream; logically র্ comes before it.
  let s = "";
  for (const ch of input) {
    if (ch === REF) {
      let k = s.length - 1;
      while (k >= 0 && !CONS.has(s[k])) k -= 1;
      if (k >= 0) {
        let start = k;
        while (start >= 2 && s[start - 1] === HASANT && CONS.has(s[start - 2])) {
          start -= 2;
        }
        s = s.slice(0, start) + "র্" + s.slice(start);
      }
      continue;
    }
    s += ch;
  }

  // 2) Preposed vowel signs appear BEFORE their cluster; move them after.
  let out = "";
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "ি" || ch === "ে" || ch === "ৈ" || ch === E_KAR || ch === OI_KAR) {
      const j = clusterEnd(s, i + 1);
      if (j > i + 1) {
        const cluster = s.slice(i + 1, j);
        const rest = s.slice(j);
        if (ch === "ে" || ch === E_KAR) {
          if (rest.startsWith("া")) { out += cluster + "ো"; i = j + 1; continue; }
          if (rest.startsWith("ৗ")) { out += cluster + "ৌ"; i = j + 1; continue; }
          out += cluster + "ে"; i = j; continue;
        }
        if (ch === "ৈ" || ch === OI_KAR) { out += cluster + "ৈ"; i = j; continue; }
        out += cluster + "ি"; i = j; continue;
      }
    }
    out += ch;
    i += 1;
  }
  s = out;

  // 3) Small fixups.
  s = s.replace(/ঁা/g, "াঁ"); // চঁাদপুর -> চাঁদপুর
  s = s.replace(new RegExp(`([${[...CONS].join("")}])ৗ`, "g"), "$1ৌ"); // পৗর -> পৌর
  s = s.replace(/◌/g, ""); // dotted circle placeholder
  return s;
}

/** Convenience for tests: CID hex sequence -> clean Bangla text. */
export function cidsToText(
  codes: number[],
  toUnicode: Record<number, string> = DEFAULT_BASIC_CID_MAP,
): string {
  return normalizeBangla(decodeCids(codes, toUnicode));
}

/* ------------------------------------------------------------------ */
/* Minimal PDF binary reading                                          */
/* ------------------------------------------------------------------ */

interface PdfObject {
  num: number;
  dict: string; // latin1 text before the stream (or whole body)
  stream?: Uint8Array; // raw (still compressed) stream bytes
}

/** Byte-preserving latin1 decode (1 char === 1 byte). */
function latin1(bytes: Uint8Array): string {
  let out = "";
  const CHUNK = 8192;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return out;
}

function extractObjects(bytes: Uint8Array): PdfObject[] {
  const text = latin1(bytes);
  const objects: PdfObject[] = [];
  const re = /(\d+)\s+0\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const num = parseInt(m[1], 10);
    const bodyStart = m.index + m[0].length;
    const streamIdx = text.indexOf("stream", bodyStart);
    const endObjIdx = text.indexOf("endobj", bodyStart);
    if (endObjIdx === -1) break;
    if (streamIdx !== -1 && streamIdx < endObjIdx) {
      const dict = text.slice(bodyStart, streamIdx);
      // Stream data starts after "stream" + EOL (\r\n or \n).
      let dataStart = streamIdx + "stream".length;
      if (text[dataStart] === "\r") dataStart += 1;
      if (text[dataStart] === "\n") dataStart += 1;
      // Prefer the declared /Length for exact slicing.
      const lenMatch = /\/Length\s+(\d+)/.exec(dict);
      let stream: Uint8Array;
      if (lenMatch) {
        const len = parseInt(lenMatch[1], 10);
        stream = bytes.subarray(dataStart, dataStart + len);
      } else {
        const endStreamIdx = text.indexOf("endstream", dataStart);
        let dataEnd = endStreamIdx === -1 ? endObjIdx : endStreamIdx;
        while (dataEnd > dataStart && (text[dataEnd - 1] === "\n" || text[dataEnd - 1] === "\r")) {
          dataEnd -= 1;
        }
        stream = bytes.subarray(dataStart, dataEnd);
      }
      objects.push({ num, dict, stream });
      re.lastIndex = endObjIdx + "endobj".length;
    } else {
      objects.push({ num, dict: text.slice(bodyStart, endObjIdx) });
      re.lastIndex = endObjIdx + "endobj".length;
    }
  }
  return objects;
}

async function inflate(data: Uint8Array): Promise<Uint8Array | null> {
  const DS = (globalThis as { DecompressionStream?: typeof DecompressionStream })
    .DecompressionStream;
  if (!DS) return null;
  const attempts: Array<{ format: CompressionFormat; bytes: Uint8Array }> = [
    { format: "deflate", bytes: data }, // zlib-wrapped (PDF FlateDecode)
    { format: "deflate-raw", bytes: data.subarray(2) }, // fallback
  ];
  for (const attempt of attempts) {
    try {
      const stream = new Blob([attempt.bytes as BlobPart])
        .stream()
        .pipeThrough(new DS(attempt.format));
      const buf = await new Response(stream).arrayBuffer();
      return new Uint8Array(buf);
    } catch {
      // try next format
    }
  }
  return null;
}

/** Parse a ToUnicode CMap (beginbfrange / beginbfchar) into CID -> string. */
export function parseToUnicodeCMap(cmapText: string): Record<number, string> {
  const map: Record<number, string> = {};
  // <src> <src> <dst>
  for (const m of cmapText.matchAll(/<([0-9a-fA-F]{4})>\s*<([0-9a-fA-F]{4})>\s*<([0-9a-fA-F]+)>/g)) {
    const src = parseInt(m[1], 16);
    const dstHex = m[3];
    let dst = "";
    for (let i = 0; i + 4 <= dstHex.length; i += 4) {
      dst += String.fromCharCode(parseInt(dstHex.slice(i, i + 4), 16));
    }
    map[src] = dst;
  }
  // <src> <dst>  (bfchar pairs not already captured)
  for (const m of cmapText.matchAll(/<([0-9a-fA-F]{4})>\s*<([0-9a-fA-F]{4,})>/g)) {
    const src = parseInt(m[1], 16);
    if (map[src] !== undefined) continue;
    let dst = "";
    for (let i = 0; i + 4 <= m[2].length; i += 4) {
      dst += String.fromCharCode(parseInt(m[2].slice(i, i + 4), 16));
    }
    if (dst) map[src] = dst;
  }
  return map;
}

/* ------------------------------------------------------------------ */
/* Page lines -> records                                               */
/* ------------------------------------------------------------------ */

export interface TextLine {
  x: number;
  y: number;
  text: string;
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export function banglaToEnglishDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

function linesFromContentStream(
  content: string,
  toUnicode: Record<number, string>,
): { lines: TextLine[]; unknownGlyphs: number } {
  const lines: TextLine[] = [];
  let unknownGlyphs = 0;
  for (const blockMatch of content.matchAll(/BT([\s\S]*?)ET/g)) {
    const block = blockMatch[1];
    // Skip the big rotated watermark (huge font size).
    const tf = /\/F\d+\s+([\d.]+)\s+Tf/.exec(block);
    if (tf && parseFloat(tf[1]) > 30) continue;
    const td = /(-?[\d.]+)\s+(-?[\d.]+)\s+Td/.exec(block);
    const x = td ? parseFloat(td[1]) : 0;
    const y = td ? parseFloat(td[2]) : 0;
    if (y < 0) continue;
    let raw = "";
    for (const hexMatch of block.matchAll(/<([0-9a-fA-F]+)>\s*Tj/g)) {
      const hex = hexMatch[1];
      const codes: number[] = [];
      for (let i = 0; i + 4 <= hex.length; i += 4) {
        codes.push(parseInt(hex.slice(i, i + 4), 16));
      }
      raw += decodeCids(codes, toUnicode);
    }
    if (!raw.trim()) continue;
    unknownGlyphs += (raw.match(/\{[0-9a-f]{4}\}/g) ?? []).length;
    const text = normalizeBangla(raw).replace(/\s+/g, " ").trim();
    if (text) lines.push({ x, y, text });
  }
  return { lines, unknownGlyphs };
}

const SERIAL_RE = /^([০-৯]{4})\.\s*(.*)$/;

type RawRecord = ParseResult["records"][number];

export function recordFromLines(lines: string[]): RawRecord | null {
  const first = lines[0] ?? "";
  const serialMatch = SERIAL_RE.exec(first);
  if (!serialMatch) return null;
  const serial = serialMatch[1];
  // Compose nukta so status/label matching works for both য় forms
  // (raw parser output is composed; .txt/fallback input may not be).
  const joined = lines
    .join("\n")
    .replace(/য\u09bc/g, "\u09df")
    .replace(/ড\u09bc/g, "\u09dc")
    .replace(/ঢ\u09bc/g, "\u09dd");
  const base: RawRecord = {
    serial,
    serialNumber: parseInt(banglaToEnglishDigits(serial), 10),
    status: "active",
    name: "",
    voterNo: "",
    fatherName: "",
    motherName: "",
    profession: "",
    dob: "",
    address: "",
  };
  if (/মাইগ্রেট হ\u09dfেছে/.test(joined)) return { ...base, status: "migrated" };
  if (/কর্তন করা হ\u09dfেছে/.test(joined)) return { ...base, status: "deleted" };

  const grab = (re: RegExp): string => {
    const m = re.exec(joined);
    return m ? m[1].replace(/\s+/g, " ").trim() : "";
  };
  base.name = grab(/নাম:\s*([^\n]+)/);
  base.voterNo = grab(/ভোটার নং:\s*([০-৯]+)/);
  base.fatherName = grab(/পিতা:\s*([^\n]+)/);
  base.motherName = grab(/মাতা:\s*([^\n]+)/);
  base.profession = grab(/পেশা:\s*([^,\n]+)/);
  base.dob = grab(/জন্ম তারিখ:\s*([০-৯]{2}\/[০-৯]{2}\/[০-৯]{4})/);
  base.address = grab(/ঠিকানা:\s*([^\n]+)/);
  return base;
}

/**
 * Rebuild records from all pages' lines using the 3-column box layout.
 * `pageWidth` scales the column thresholds (reference width 842.4pt).
 */
export function recordsFromPages(
  pages: TextLine[][],
  pageWidth = 842.4,
): RawRecord[] {
  const scale = pageWidth / 842.4;
  const col1Max = 250 * scale;
  const col2Max = 480 * scale;
  const records: RawRecord[] = [];

  for (const pageLines of pages) {
    const columns: TextLine[][] = [[], [], []];
    for (const line of pageLines) {
      if (line.y > 565) continue; // running header
      if (/^[০-৯]+$/.test(line.text) && line.y < 80 && line.x > 400 * scale) {
        continue; // page number
      }
      const col = line.x < col1Max ? 0 : line.x < col2Max ? 1 : 2;
      columns[col].push(line);
    }
    for (const column of columns) {
      column.sort((a, b) => b.y - a.y);
      let current: string[] | null = null;
      const flush = () => {
        if (current) {
          const rec = recordFromLines(current);
          if (rec) records.push(rec);
        }
        current = null;
      };
      for (const line of column) {
        if (SERIAL_RE.test(line.text)) {
          flush();
          current = [line.text];
        } else if (current) {
          current.push(line.text);
        }
      }
      flush();
    }
  }
  return records;
}

/** Extract area/header metadata from cover + header lines. */
export function metaFromPages(pages: TextLine[][]): AreaMeta {
  // Join header-ish lines row by row so "label: value" pairs stay together
  // whether they were one text block or separate blocks on the same row.
  const chunks: string[] = [];
  pages.slice(0, 4).forEach((pageLines, pageIndex) => {
    const rows = new Map<number, TextLine[]>();
    for (const line of pageLines) {
      if (pageIndex > 0 && line.y <= 565) continue;
      const key = Math.round(line.y);
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key)!.push(line);
    }
    for (const [, row] of [...rows.entries()].sort((a, b) => b[0] - a[0])) {
      chunks.push(
        row.sort((a, b) => a.x - b.x).map((l) => l.text).join(" "),
      );
    }
  });
  const text = chunks.join(" | ");
  // Numeric header fields (postcode etc.) live in the first list page's
  // detailed header, below the running-header cutoff — search all lines
  // of the first pages for those specific patterns.
  const allText = pages
    .slice(0, 4)
    .flatMap((pageLines) => pageLines.map((l) => l.text))
    .join(" | ");

  const grab = (re: RegExp, source: string = text): string | undefined => {
    const m = re.exec(source);
    if (!m) return undefined;
    const value = m[1].replace(/\s+/g, " ").trim().replace(/[:|]+$/, "").trim();
    return value || undefined;
  };
  const stopLabels =
    "(?=\\s*(?:জেলা|উপজেলা|ইউনি\u09dfন|ও\u09dfার্ড|ডাকঘর|পোস্টকোড|ভোটার এলাকার|সিটি|অঞ্চল|প্রকাশের|\\|)|$)";

  const meta: AreaMeta = {
    district: grab(new RegExp(`জেলা:\\s*([^|]+?)${stopLabels}`)),
    upazila: grab(new RegExp(`উপজেলা(?:/থানা)?:\\s*([^|]+?)${stopLabels}`)),
    union: grab(new RegExp(`ইউনি\u09dfন[^:|]*:\\s*([^|]+?)${stopLabels}`)),
    ward: grab(/ও\u09dfার্ড নম্বর[^:]*:\s*([০-৯]+)/, allText),
    postOffice: grab(new RegExp(`ডাকঘর\\s*:\\s*([^|]+?)${stopLabels}`)),
    postcode: grab(/পোস্টকোড\s*:\s*([০-৯]+)/, allText),
    areaName: grab(new RegExp(`ভোটার এলাকার নাম\\s*:\\s*([^|]+?)${stopLabels}`)),
    areaCode: grab(/ভোটার এলাকার (?:নম্বর|কোড)\s*:\s*([০-৯]+)/, allText),
    publishedOn: grab(
      /প্রকাশের তারিখ:\s*([০-৯]{1,2}\/[০-৯]{1,2}\/[০-৯]{4})/,
      allText,
    ),
  };
  if (/মহিলা/.test(text)) meta.listType = "মহিলা";
  else if (/পুরুষ/.test(text)) meta.listType = "পুরুষ";
  return meta;
}

export function areaLabelFromMeta(meta: AreaMeta): string {
  const parts: string[] = [];
  if (meta.areaName) parts.push(meta.areaName);
  if (meta.ward) parts.push(`ও\u09dfার্ড ${meta.ward}`);
  if (meta.union) parts.push(meta.union);
  if (meta.upazila) parts.push(meta.upazila);
  if (meta.district && meta.district !== meta.upazila) parts.push(meta.district);
  return parts.join(", ") || "অজানা এলাকা";
}

/* ------------------------------------------------------------------ */
/* Main entry point                                                    */
/* ------------------------------------------------------------------ */

/**
 * Parse an EC Form-1 PDF from its raw bytes.
 * Returns null when the file does not look like an EC glyph-font PDF
 * (caller should then try the PDF.js fallback).
 */
export async function parseEcPdf(
  buffer: ArrayBuffer,
  onProgress?: (progress: ParseProgress) => void,
): Promise<ParseResult | null> {
  const bytes = new Uint8Array(buffer);
  const objects = extractObjects(bytes);
  const byNum = new Map(objects.map((o) => [o.num, o]));

  // Pages in document order + their content stream references.
  const pageContents: number[][] = [];
  let pageWidth = 842.4;
  for (const obj of objects) {
    if (!/\/Type\s*\/Page(?![a-zA-Z])/.test(obj.dict)) continue;
    const mediaBox = /\/MediaBox\s*\[\s*[\d.]+\s+[\d.]+\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(obj.dict);
    if (mediaBox) pageWidth = parseFloat(mediaBox[1]);
    const contents = /\/Contents\s+(\d+)\s+0\s+R/.exec(obj.dict);
    const contentsArray = /\/Contents\s*\[([^\]]+)\]/.exec(obj.dict);
    if (contents) pageContents.push([parseInt(contents[1], 10)]);
    else if (contentsArray) {
      const refs = [...contentsArray[1].matchAll(/(\d+)\s+0\s+R/g)].map((m) =>
        parseInt(m[1], 10),
      );
      if (refs.length) pageContents.push(refs);
    }
  }
  if (pageContents.length === 0) return null;

  // ToUnicode map from the file itself (fall back to the known basic map).
  let toUnicode: Record<number, string> = { ...DEFAULT_BASIC_CID_MAP };
  for (const obj of objects) {
    if (!obj.stream) continue;
    const inflated = await inflate(obj.stream);
    if (!inflated) continue;
    const text = latin1(inflated);
    if (text.includes("beginbfrange") || text.includes("beginbfchar")) {
      const parsed = parseToUnicodeCMap(text);
      if (Object.keys(parsed).length >= 20) toUnicode = { ...toUnicode, ...parsed };
      break;
    }
  }

  const pages: TextLine[][] = [];
  let unknownGlyphs = 0;
  for (let p = 0; p < pageContents.length; p += 1) {
    const pageLines: TextLine[] = [];
    for (const ref of pageContents[p]) {
      const obj = byNum.get(ref);
      if (!obj?.stream) continue;
      const inflated = await inflate(obj.stream);
      if (!inflated) continue;
      const { lines, unknownGlyphs: unknown } = linesFromContentStream(
        latin1(inflated),
        toUnicode,
      );
      pageLines.push(...lines);
      unknownGlyphs += unknown;
    }
    pages.push(pageLines);
    onProgress?.({ page: p + 1, totalPages: pageContents.length });
    // Yield every few pages so the UI stays responsive on big files.
    if (p % 8 === 7) await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const records = recordsFromPages(pages, pageWidth);
  const active = records.filter((r) => r.status === "active" && r.voterNo);
  // Not an EC glyph-font list (or scanned/image PDF): let caller fall back.
  if (records.length < 3 || active.length === 0) return null;

  return {
    meta: metaFromPages(pages),
    records,
    parser: "ec-raw",
    unknownGlyphs,
  };
}
