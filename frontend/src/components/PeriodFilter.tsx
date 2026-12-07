import type { Period } from "../api/client";

const LABELS: [Period, string][] = [
  ["1M", "1B"],
  ["3M", "3B"],
  ["6M", "6B"],
  ["YTD", "YTD"],
  ["1Y", "1T"],
  ["3Y", "3T"],
  ["5Y", "5T"],
  ["MAX", "Maks"],
];

export default function PeriodFilter({
  value,
  onChange,
}: {
  value: Period;
  onChange: (p: Period) => void;
}) {
  return (
    <div className="filters" role="group" aria-label="Periode grafik">
      {LABELS.map(([p, label]) => (
        <button
          key={p}
          type="button"
          className="pill"
          aria-pressed={p === value}
          onClick={() => onChange(p)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
