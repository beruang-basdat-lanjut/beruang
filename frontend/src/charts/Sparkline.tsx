import { useId } from "react";

import type { SparkPoint } from "../types/market";

interface SparklineProps {
  points: SparkPoint[];
  tone?: "up" | "down" | "neutral" | "cream" | "amber";
  height?: number;
  label?: string;
}

const toneColor = {
  up: "#3f8a6b",
  down: "#c15a49",
  neutral: "#5d6a61",
  cream: "#f4f1e4",
  amber: "#dfa03a",
};

export default function Sparkline({
  points,
  tone = "neutral",
  height = 48,
  label,
}: SparklineProps) {
  const gradientId = useId().replace(/:/g, "");
  if (points.length < 2) return <div style={{ height }} aria-hidden="true" />;

  const width = 240;
  const pad = 3;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((value, index) => {
    const x = pad + (index / (values.length - 1)) * (width - pad * 2);
    const y = pad + (1 - (value - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = coords.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const area = `${line} L${coords[coords.length - 1][0]},${height - pad} L${coords[0][0]},${height - pad} Z`;
  const color = toneColor[tone];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      width="100%"
      height={height}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ display: "block", overflow: "visible" }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
