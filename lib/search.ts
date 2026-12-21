/**
 * Search + text normalization helpers.
 *
 * Matching is forgiving on purpose — field workers type fast, in Bangla
 * or English digits, with or without leading zeros:
 *  - Bangla digits ০-৯ and English digits 0-9 are interchangeable.
 *  - Nukta forms match both ways: য় (U+09DF) === য + ়, ড় === ড + ়, ঢ় === ঢ + ়.
 *  - Serial (ক্রমিক নং): 42, 0042, ৪২, ০০৪২ all mean serial 42,
 *    and an exact serial match ranks first in universal search.
 */

import { banglaToEnglishDigits } from "./ec-parser";
import type { SearchFilters, VoterRecord } from "./types";

/** Canonical form for comparison: English digits, nukta decomposed, trimmed. */
export function normalizeForSearch(s: string): string {
  return banglaToEnglishDigits(s)
    .replace(/\u09df/g, "য\u09bc") // য় -> য + ়
    .replace(/\u09dc/g, "ড\u09bc") // ড় -> ড + ়
    .replace(/\u09dd/g, "ঢ\u09bc") // ঢ় -> ঢ + ়
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** "০০৪২" / "0042" / "৪২" / "42" -> 42. Returns null if not a plain number. */
export function parseSerialQuery(token: string): number | null {
  const digits = banglaToEnglishDigits(token.trim());
  if (!/^\d{1,6}$/.test(digits)) return null;
  return parseInt(digits, 10);
}

function dobMatches(dob: string, query: string): boolean {
  const q = banglaToEnglishDigits(query).replace(/[-.]/g, "/").trim();
  if (!q) return true;
  const d = banglaToEnglishDigits(dob);
  if (d.includes(q)) return true;
  // Year-only search, e.g. "1980" or "১৯৮০".
  if (/^\d{4}$/.test(q)) return d.endsWith(`/${q}`);
  // DD/MM without year.
  if (/^\d{1,2}\/\d{1,2}$/.test(q)) {
    const [dd, mm] = q.split("/");
    return d.startsWith(`${dd.padStart(2, "0")}/${mm.padStart(2, "0")}/`);
  }
  return false;
}

function fieldIncludes(field: string, query: string): boolean {
  if (!query.trim()) return true;
  return normalizeForSearch(field).includes(normalizeForSearch(query));
}

/** All searchable text of a record, normalized once per search run. */
function haystack(record: VoterRecord): string {
  return normalizeForSearch(
    [
      record.name,
      record.voterNo,
      record.serial,
      String(record.serialNumber),
      record.fatherName,
      record.motherName,
      record.profession,
      record.dob,
      record.address,
      record.areaLabel,
    ].join(" "),
  );
}

export interface SearchOutcome {
  results: VoterRecord[];
  /** Serial number the query exactly matched, if any (for highlighting). */
  exactSerial: number | null;
}

/**
 * Universal + advanced search over all datasets together.
 * Universal query tokens are AND-ed; a token that is a plain number also
 * matches the serial number exactly (and ranks those records first).
 */
export function searchRecords(
  records: VoterRecord[],
  filters: SearchFilters,
): SearchOutcome {
  const tokens = filters.query.trim().split(/\s+/).filter(Boolean);
  const serialTokens = tokens
    .map(parseSerialQuery)
    .filter((n): n is number => n !== null);
  const exactSerial = serialTokens.length === 1 ? serialTokens[0] : null;

  const matched = records.filter((record) => {
    if (filters.status !== "all" && record.status !== filters.status) return false;
    if (filters.area !== "all" && record.datasetId !== filters.area) return false;
    if (!fieldIncludes(record.voterNo, filters.voterNo)) return false;
    if (!fieldIncludes(record.name, filters.name)) return false;
    if (!fieldIncludes(record.fatherName, filters.fatherName)) return false;
    if (filters.serial.trim()) {
      const wanted = parseSerialQuery(filters.serial);
      if (wanted === null || record.serialNumber !== wanted) return false;
    }
    if (!dobMatches(record.dob, filters.dob)) return false;

    if (tokens.length === 0) return true;
    const hay = haystack(record);
    return tokens.every((token) => {
      const asSerial = parseSerialQuery(token);
      if (asSerial !== null && record.serialNumber === asSerial) return true;
      if (dobMatches(record.dob, token) && /[0-9০-৯]/.test(token)) return true;
      return hay.includes(normalizeForSearch(token));
    });
  });

  // Exact serial matches first, then serial order.
  matched.sort((a, b) => {
    if (exactSerial !== null) {
      const aExact = a.serialNumber === exactSerial ? 0 : 1;
      const bExact = b.serialNumber === exactSerial ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
    }
    return a.serialNumber - b.serialNumber;
  });

  return { results: matched, exactSerial };
}

/** Split text into [before, match, after] parts for <mark> highlighting. */
export function highlightParts(
  text: string,
  query: string,
): Array<{ text: string; match: boolean }> {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length || !text) return [{ text, match: false }];

  // Find the first token that appears (digit/nukta-insensitively) in text.
  // Normalization is length-preserving for digits; nukta decomposition can
  // shift offsets, so we search on a digit-normalized copy and map back
  // only when lengths still align — otherwise fall back to plain search.
  const digitNormalized = banglaToEnglishDigits(text);
  for (const token of tokens) {
    const needle = banglaToEnglishDigits(token);
    const idx = digitNormalized.indexOf(needle);
    if (idx !== -1 && digitNormalized.length === text.length) {
      return [
        { text: text.slice(0, idx), match: false },
        { text: text.slice(idx, idx + needle.length), match: true },
        { text: text.slice(idx + needle.length), match: false },
      ].filter((p) => p.text.length > 0);
    }
    const plainIdx = text.indexOf(token);
    if (plainIdx !== -1) {
      return [
        { text: text.slice(0, plainIdx), match: false },
        { text: text.slice(plainIdx, plainIdx + token.length), match: true },
        { text: text.slice(plainIdx + token.length), match: false },
      ].filter((p) => p.text.length > 0);
    }
  }
  return [{ text, match: false }];
}

const BN = "০১২৩৪৫৬৭৮৯";
/** Format a number with Bangla digits for display: 1822 -> "১,৮২২" style groups. */
export function toBanglaNumber(n: number): string {
  return n
    .toLocaleString("en-IN")
    .replace(/\d/g, (d) => BN[parseInt(d, 10)]);
}
