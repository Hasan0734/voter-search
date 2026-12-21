/**
 * Core domain types for the voter-list app.
 *
 * Everything is client-side today (IndexedDB in the user's browser).
 * When you add a backend later, these same shapes map cleanly to
 * API responses / database rows.
 */

export type VoterStatus = "active" | "migrated" | "deleted";

/** Header metadata parsed from a Form-1 PDF (cover + list pages). */
export interface AreaMeta {
  district?: string; // জেলা
  upazila?: string; // উপজেলা/থানা
  union?: string; // ইউনিয়ন/ওয়ার্ড/ক্যান্টঃ বোর্ড
  ward?: string; // ওয়ার্ড নম্বর
  postOffice?: string; // ডাকঘর
  postcode?: string; // পোস্টকোড
  areaName?: string; // ভোটার এলাকার নাম
  areaCode?: string; // ভোটার এলাকার নম্বর/কোড
  listType?: string; // পুরুষ / মহিলা
  publishedOn?: string; // প্রকাশের তারিখ
}

export interface VoterRecord {
  /** Stable local id: `${datasetId}:${serial}` (serial alone repeats across files). */
  id: string;
  datasetId: string;
  serial: string; // ক্রমিক নং, Bangla digits as printed, e.g. "০০৪২"
  serialNumber: number; // numeric serial for matching/ranking, e.g. 42
  status: VoterStatus;
  name: string;
  voterNo: string; // Bangla digits as printed
  fatherName: string;
  motherName: string;
  profession: string;
  /** Date of birth as printed, DD/MM/YYYY in Bangla digits. */
  dob: string;
  address: string;
  /** Denormalised area label for cards/search, e.g. "চাঁদপুর, ওয়ার্ড ১, বাক্তা". */
  areaLabel: string;
}

/** One uploaded PDF = one dataset, stored in IndexedDB. */
export interface Dataset {
  id: string;
  fileName: string;
  uploadedAt: number; // epoch ms
  meta: AreaMeta;
  records: VoterRecord[];
  /** How the file was parsed: raw EC glyph parser or PDF.js fallback. */
  parser: "ec-raw" | "pdfjs" | "sample" | "import";
}

export interface SearchFilters {
  query: string; // universal search box
  voterNo: string;
  name: string;
  fatherName: string;
  serial: string;
  dob: string;
  status: VoterStatus | "all";
  /** Dataset id, or "all". */
  area: string;
}

export const EMPTY_FILTERS: SearchFilters = {
  query: "",
  voterNo: "",
  name: "",
  fatherName: "",
  serial: "",
  dob: "",
  status: "all",
  area: "all",
};

export interface ParseProgress {
  page: number;
  totalPages: number;
}

export interface ParseResult {
  meta: AreaMeta;
  /** Records without datasetId/id/areaLabel filled in (caller stamps them). */
  records: Omit<VoterRecord, "id" | "datasetId" | "areaLabel">[];
  parser: "ec-raw" | "pdfjs";
  unknownGlyphs: number;
}
