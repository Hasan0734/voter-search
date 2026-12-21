import { toBanglaNumber } from "@/lib/search";

interface Props {
  total: number;
  active: number;
  migrated: number;
  deleted: number;
  files: number;
}

export default function StatsBar({ total, active, migrated, deleted, files }: Props) {
  const stats: Array<[number, string]> = [
    [total, "মোট ভোটার"],
    [active, "সক্রিয়"],
    [migrated, "মাইগ্রেট"],
    [deleted, "কর্তন"],
    [files, "আপলোড করা ফাইল"],
  ];
  return (
    <div className="container">
      <div className="stats" aria-label="তালিকার পরিসংখ্যান">
        {stats.map(([num, label]) => (
          <div className="stat" key={label}>
            <div className="num">{toBanglaNumber(num)}</div>
            <div className="label">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
