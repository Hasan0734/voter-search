"use client";

import { statusLabel } from "@/lib/export";
import { highlightParts } from "@/lib/search";
import type { VoterRecord } from "@/lib/types";

function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, i) =>
        part.match ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
      )}
    </>
  );
}

interface Props {
  record: VoterRecord;
  query: string;
  onSelect: (record: VoterRecord) => void;
}

export default function VoterCard({ record, query, onSelect }: Props) {
  return (
    <button
      type="button"
      className="voter-card"
      onClick={() => onSelect(record)}
      aria-label={`${record.name || "ভোটার"}, ক্রমিক ${record.serial}`}
    >
      <div className="card-top">
        <div className="name">
          <Highlighted text={record.name || "—"} query={query} />
        </div>
        <span className="serial-badge">
          ক্রমিক <Highlighted text={record.serial} query={query} />
        </span>
      </div>
      <span className={`status-pill ${record.status}`}>{statusLabel(record.status)}</span>
      {record.status === "active" ? (
        <dl className="kv">
          <dt>ভোটার নং</dt>
          <dd><Highlighted text={record.voterNo} query={query} /></dd>
          <dt>পিতা</dt>
          <dd><Highlighted text={record.fatherName} query={query} /></dd>
          <dt>মাতা</dt>
          <dd>{record.motherName}</dd>
          <dt>জন্ম তারিখ</dt>
          <dd>{record.dob}</dd>
          <dt>ঠিকানা</dt>
          <dd>{record.address}</dd>
          <dt>এলাকা</dt>
          <dd>{record.areaLabel}</dd>
        </dl>
      ) : (
        <dl className="kv">
          <dt>এলাকা</dt>
          <dd>{record.areaLabel}</dd>
        </dl>
      )}
    </button>
  );
}
