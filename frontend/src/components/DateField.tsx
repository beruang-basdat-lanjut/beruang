import { formatDate } from "../lib/format";
import { CalendarIcon } from "./icons";

export default function DateField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min?: string;
  max?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field date-field">
      <span className="field-label">{label}</span>
      <span className="date-shell">
        <CalendarIcon width={15} height={15} />
        <span className="date-display">{value ? formatDate(value) : "Pilih tanggal"}</span>
        <input
          type="date"
          lang="id-ID"
          aria-label={label}
          min={min}
          max={max}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="date-native"
        />
      </span>
    </label>
  );
}
