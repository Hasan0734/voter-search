"use client";

import { downloadTextFile, statusLabel, voterSlipText } from "@/lib/export";
import type { VoterRecord } from "@/lib/types";

interface Props {
  record: VoterRecord;
  onClose: () => void;
  onToast: (message: string) => void;
}

export default function VoterDetailModal({ record, onClose, onToast }: Props) {
  const slip = voterSlipText(record);

  const copyInfo = async () => {
    try {
      await navigator.clipboard.writeText(slip);
      onToast("ভোটারের তথ্য কপি হয়েছে");
    } catch {
      onToast("কপি করা যায়নি — স্লিপ ডাউনলোড করুন");
    }
  };

  const printSlip = () => {
    const win = window.open("", "_blank", "width=420,height=600");
    if (!win) {
      onToast("প্রিন্ট উইন্ডো খোলা যায়নি — স্লিপ ডাউনলোড করুন");
      return;
    }
    win.document.write(
      `<html><head><title>ভোটার স্লিপ</title><meta charset="utf-8"></head>` +
        `<body style="font-family:sans-serif;padding:24px">` +
        `<pre style="font-size:16px;line-height:1.8;white-space:pre-wrap">${slip
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")}</pre>` +
        `<script>window.onload=()=>window.print()<\/script></body></html>`,
    );
    win.document.close();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="card-top" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <h3>{record.name || "ভোটার"}</h3>
          <span className="serial-badge">ক্রমিক {record.serial}</span>
        </div>
        <span className={`status-pill ${record.status}`}>{statusLabel(record.status)}</span>
        <dl className="kv" style={{ marginTop: 8 }}>
          <dt>ভোটার নং</dt><dd>{record.voterNo || "—"}</dd>
          <dt>পিতা</dt><dd>{record.fatherName || "—"}</dd>
          <dt>মাতা</dt><dd>{record.motherName || "—"}</dd>
          <dt>পেশা</dt><dd>{record.profession || "—"}</dd>
          <dt>জন্ম তারিখ</dt><dd>{record.dob || "—"}</dd>
          <dt>ঠিকানা</dt><dd>{record.address || "—"}</dd>
          <dt>এলাকা</dt><dd>{record.areaLabel}</dd>
        </dl>
        <div className="actions-row">
          <button type="button" className="btn small" onClick={printSlip}>
            স্লিপ প্রিন্ট
          </button>
          <button
            type="button"
            className="btn small secondary"
            onClick={() =>
              downloadTextFile(`voter-slip-${record.serial}.txt`, slip)
            }
          >
            স্লিপ ডাউনলোড
          </button>
          <button type="button" className="btn small secondary" onClick={copyInfo}>
            তথ্য কপি
          </button>
          <button type="button" className="btn small secondary" onClick={onClose}>
            বন্ধ করুন
          </button>
        </div>
      </div>
    </div>
  );
}
