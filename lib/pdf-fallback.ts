/**
 * Fallback parser for PDFs that are NOT EC glyph-font Form-1 files
 * (e.g. properly Unicode-encoded PDFs). Uses PDF.js text extraction.
 *
 * For EC PDFs this path produces broken Bangla — that is exactly why
 * lib/ec-parser.ts exists and runs first. This fallback only runs when
 * the raw parser finds no records.
 */

import {
  metaFromPages,
  normalizeBangla,
  recordFromLines,
  recordsFromPages,
  type TextLine,
} from "./ec-parser";
import type { ParseProgress, ParseResult } from "./types";

export async function parsePdfWithPdfJs(
  buffer: ArrayBuffer,
  onProgress?: (progress: ParseProgress) => void,
): Promise<ParseResult | null> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages: TextLine[][] = [];

  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    // Normalise coordinates to the EC reference page (842.4 x 597.6)
    // so the shared 3-column record builder works unchanged.
    const sx = 842.4 / viewport.width;
    const sy = 597.6 / viewport.height;

    // Group text items into lines by rounded y, ordered by x.
    const byY = new Map<number, Array<{ x: number; str: string }>>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const x = item.transform[4] * sx;
      const y = item.transform[5] * sy;
      const key = Math.round(y / 4) * 4;
      if (!byY.has(key)) byY.set(key, []);
      byY.get(key)!.push({ x, str: item.str });
    }
    const lines: TextLine[] = [];
    for (const [y, parts] of byY.entries()) {
      parts.sort((a, b) => a.x - b.x);
      const text = normalizeBangla(parts.map((part) => part.str).join(" "))
        .replace(/\s+/g, " ")
        .trim();
      if (text) lines.push({ x: parts[0].x, y, text });
    }
    pages.push(lines);
    onProgress?.({ page: p, totalPages: pdf.numPages });
  }

  const records = recordsFromPages(pages);
  if (records.length < 3) return null;
  return { meta: metaFromPages(pages), records, parser: "pdfjs", unknownGlyphs: 0 };
}

/**
 * Parse a plain .txt export of a voter list (same labels, one record
 * after another). Useful when someone already extracted text elsewhere.
 */
export function parseTextList(text: string): ParseResult | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => normalizeBangla(line).trim())
    .filter(Boolean);
  const records: ParseResult["records"] = [];
  let current: string[] | null = null;
  const flush = () => {
    if (current) {
      const rec = recordFromLines(current);
      if (rec) records.push(rec);
    }
    current = null;
  };
  for (const line of lines) {
    if (/^[০-৯]{4}\./.test(line)) {
      flush();
      current = [line];
    } else if (current) {
      current.push(line);
    }
  }
  flush();
  if (records.length < 1) return null;
  return { meta: {}, records, parser: "pdfjs", unknownGlyphs: 0 };
}
