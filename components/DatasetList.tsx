"use client";

import { areaLabelFromMeta } from "@/lib/ec-parser";
import { toBanglaNumber } from "@/lib/search";
import type { Dataset } from "@/lib/types";

interface Props {
  datasets: Dataset[];
  onDelete: (id: string) => void;
}

export default function DatasetList({ datasets, onDelete }: Props) {
  if (datasets.length === 0) return null;
  return (
    <div style={{ marginTop: 18 }}>
      {datasets.map((dataset) => {
        const active = dataset.records.filter((r) => r.status === "active").length;
        const migrated = dataset.records.filter((r) => r.status === "migrated").length;
        const deleted = dataset.records.filter((r) => r.status === "deleted").length;
        return (
          <div className="dataset-row" key={dataset.id}>
            <div className="grow">
              <div className="title">{areaLabelFromMeta(dataset.meta)}</div>
              <div className="meta">
                {dataset.fileName} · মোট {toBanglaNumber(dataset.records.length)} জন
                (সক্রিয় {toBanglaNumber(active)}, মাইগ্রেট {toBanglaNumber(migrated)},
                কর্তন {toBanglaNumber(deleted)})
                {dataset.meta.listType ? ` · ${dataset.meta.listType} তালিকা` : ""}
              </div>
            </div>
            <button
              type="button"
              className="btn small secondary"
              onClick={() => {
                if (window.confirm("এই তালিকাটি মুছে ফেলবেন?")) onDelete(dataset.id);
              }}
            >
              মুছুন
            </button>
          </div>
        );
      })}
    </div>
  );
}
