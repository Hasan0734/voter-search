/** CSV export + JSON backup/restore helpers (all client-side). */

import type { Dataset, VoterRecord } from "./types";

const STATUS_LABEL: Record<VoterRecord["status"], string> = {
  active: "সক্রিয়",
  migrated: "মাইগ্রেট",
  deleted: "কর্তন",
};

export function statusLabel(status: VoterRecord["status"]): string {
  return STATUS_LABEL[status];
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function recordsToCsv(records: VoterRecord[]): string {
  const header = [
    "ক্রমিক নং", "নাম", "ভোটার নং", "পিতা", "মাতা",
    "পেশা", "জন্ম তারিখ", "ঠিকানা", "এলাকা", "অবস্থা",
  ];
  const rows = records.map((r) =>
    [
      r.serial, r.name, r.voterNo, r.fatherName, r.motherName,
      r.profession, r.dob, r.address, r.areaLabel, STATUS_LABEL[r.status],
    ]
      .map(csvCell)
      .join(","),
  );
  // BOM so Excel opens Bangla correctly.
  return "\uFEFF" + [header.map(csvCell).join(","), ...rows].join("\r\n");
}

export interface BackupFile {
  app: "voter-list-nextjs";
  version: 1;
  exportedAt: string;
  datasets: Dataset[];
}

export function datasetsToBackup(datasets: Dataset[]): string {
  const backup: BackupFile = {
    app: "voter-list-nextjs",
    version: 1,
    exportedAt: new Date().toISOString(),
    datasets,
  };
  return JSON.stringify(backup, null, 2);
}

export function parseBackup(json: string): Dataset[] {
  const data = JSON.parse(json) as Partial<BackupFile>;
  if (!Array.isArray(data.datasets)) {
    throw new Error("Invalid backup file");
  }
  return data.datasets.filter(
    (d): d is Dataset =>
      !!d && typeof d.id === "string" && Array.isArray(d.records),
  );
}

export function downloadTextFile(
  fileName: string,
  content: string,
  mime = "text/plain;charset=utf-8",
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** Plain-text voter slip, used for copy + print/download. */
export function voterSlipText(record: VoterRecord): string {
  const lines = [
    "ভোটার তথ্য",
    "------------------------------",
    `ক্রমিক নং: ${record.serial}`,
    `নাম: ${record.name || "-"}`,
    `ভোটার নং: ${record.voterNo || "-"}`,
    `পিতা: ${record.fatherName || "-"}`,
    `মাতা: ${record.motherName || "-"}`,
    `পেশা: ${record.profession || "-"}`,
    `জন্ম তারিখ: ${record.dob || "-"}`,
    `ঠিকানা: ${record.address || "-"}`,
    `এলাকা: ${record.areaLabel}`,
    `অবস্থা: ${STATUS_LABEL[record.status]}`,
  ];
  return lines.join("\n");
}
