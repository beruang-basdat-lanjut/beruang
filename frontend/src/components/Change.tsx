import { changeTone, formatSignedPercent } from "../lib/format";

interface ChangeProps {
  value: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export default function Change({ value, size = "md", className = "" }: ChangeProps) {
  const tone = changeTone(value);
  const toneLabel = tone === "up" ? "Naik" : tone === "down" ? "Turun" : "Tidak berubah";
  return (
    <span
      className={`change change-${tone} change-${size} ${className}`.trim()}
      role="img"
      aria-label={`${toneLabel} ${formatSignedPercent(value)}`}
    >
      <span aria-hidden="true" className="change-caret">
        {tone === "up" ? "▲" : tone === "down" ? "▼" : "–"}
      </span>
      <span aria-hidden="true">{formatSignedPercent(value)}</span>
    </span>
  );
}
