"use client";

import type { SearchFilters } from "@/lib/types";

interface Props {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
}

export default function AdvancedSearch({ filters, onChange }: Props) {
  const set = (patch: Partial<SearchFilters>) => onChange({ ...filters, ...patch });
  return (
    <div className="advanced" aria-label="বিস্তারিত খোঁজ">
      <div className="advanced-grid">
        <label className="field">
          ভোটার নং
          <input
            className="input"
            value={filters.voterNo}
            onChange={(e) => set({ voterNo: e.target.value })}
            placeholder="যেমন: ৬১০৭৮২…"
            inputMode="numeric"
          />
        </label>
        <label className="field">
          নাম
          <input
            className="input"
            value={filters.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="ভোটারের নাম"
          />
        </label>
        <label className="field">
          পিতার নাম
          <input
            className="input"
            value={filters.fatherName}
            onChange={(e) => set({ fatherName: e.target.value })}
            placeholder="পিতার নাম"
          />
        </label>
        <label className="field">
          ক্রমিক নং
          <input
            className="input"
            value={filters.serial}
            onChange={(e) => set({ serial: e.target.value })}
            placeholder="যেমন: ৪২ বা 42"
            inputMode="numeric"
          />
        </label>
        <label className="field">
          জন্ম তারিখ / সাল
          <input
            className="input"
            value={filters.dob}
            onChange={(e) => set({ dob: e.target.value })}
            placeholder="যেমন: ১৯৮০ বা ১১/০১/১৯৮০"
          />
        </label>
      </div>
    </div>
  );
}
