import { formatSignedPercent } from "../lib/format";

/** Daily change: arrow + signed value + color, so the sign never relies on color alone. */
export default function Delta({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="muted">–</span>;
  const cls = value > 0 ? "delta-up" : value < 0 ? "delta-down" : "muted";
  const arrow = value > 0 ? "▲" : value < 0 ? "▼" : "■";
  return (
    <span className={cls}>
      <span aria-hidden="true" style={{ fontSize: "0.8em" }}>
        {arrow}
      </span>{" "}
      {formatSignedPercent(value)}
    </span>
  );
}
