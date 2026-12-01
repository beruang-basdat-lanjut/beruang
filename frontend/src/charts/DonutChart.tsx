import { useMemo } from "react";
import { formatPercent } from "../lib/format";
import EChart from "./EChart";
import { esc, tooltipBase, useChartTheme } from "./theme";

export interface Slice {
  key: string;
  label: string;
  value: number; // fraction
  color: string;
}

/** Allocation donut with direct labels (relief for light-mode low-contrast slots). */
export default function DonutChart({
  slices,
  onSelect,
  ariaLabel,
  height = 260,
}: {
  slices: Slice[];
  onSelect?: (key: string) => void;
  ariaLabel: string;
  height?: number;
}) {
  const t = useChartTheme();
  const option = useMemo(
    () => ({
      animation: false,
      tooltip: {
        ...tooltipBase(t),
        trigger: "item",
        formatter: (p: { dataIndex: number }) => {
          const s = slices[p.dataIndex];
          return `<strong>${esc(formatPercent(s.value))}</strong>
            <span style="color:${t.textSecondary}"> ${esc(s.label)}</span>`;
        },
      },
      series: [
        {
          type: "pie",
          radius: ["52%", "78%"],
          center: ["50%", "50%"],
          avoidLabelOverlap: true,
          padAngle: 1,
          itemStyle: { borderColor: t.surface, borderWidth: 2, borderRadius: 4 },
          label: {
            show: true,
            color: t.textSecondary,
            fontSize: 12,
            formatter: (p: { dataIndex: number }) =>
              `${slices[p.dataIndex].label}\n${formatPercent(slices[p.dataIndex].value)}`,
          },
          labelLine: { lineStyle: { color: t.axis } },
          emphasis: { scale: true, scaleSize: 4 },
          data: slices.map((s) => ({
            name: s.label,
            value: s.value,
            itemStyle: { color: s.color },
          })),
        },
      ],
    }),
    [t, slices],
  );
  return (
    <EChart
      option={option}
      height={height}
      ariaLabel={ariaLabel}
      onClick={onSelect ? (p) => onSelect(slices[p.dataIndex].key) : undefined}
    />
  );
}
