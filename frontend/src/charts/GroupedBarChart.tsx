import { useMemo } from "react";
import EChart from "./EChart";
import { axisBase, esc, tooltipBase, useChartTheme } from "./theme";

export interface BarSeries {
  name: string;
  color: string;
  values: (number | null)[];
}

export interface GroupedBarChartProps {
  categories: string[];
  series: BarSeries[];
  format: (v: number) => string;
  selected?: string | null;
  onSelect?: (category: string) => void;
  height?: number;
  ariaLabel: string;
}

/** Vertical bars grouped by category (e.g. year), one bar per series. */
export default function GroupedBarChart({
  categories,
  series,
  format,
  selected,
  onSelect,
  height = 300,
  ariaLabel,
}: GroupedBarChartProps) {
  const t = useChartTheme();
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 8, right: 8, top: 12, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(t),
        trigger: "axis",
        axisPointer: { type: "shadow", shadowStyle: { color: "rgba(128,128,128,0.08)" } },
        formatter: (ps: { dataIndex: number }[]) => {
          const i = ps[0].dataIndex;
          const rows = series
            .map((s) => {
              const v = s.values[i];
              return `<div style="display:flex;gap:8px;align-items:center">
                <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${s.color}"></span>
                <strong>${v == null ? "–" : esc(format(v))}</strong>
                <span style="color:${t.textSecondary}">${esc(s.name)}</span></div>`;
            })
            .join("");
          return `<div style="color:${t.muted};margin-bottom:4px">${esc(categories[i])}</div>${rows}`;
        },
      },
      xAxis: {
        type: "category",
        data: categories,
        ...axisBase(t),
        splitLine: { show: false },
        axisLabel: {
          ...axisBase(t).axisLabel,
          fontWeight: (v: string) => (v === selected ? 700 : 400),
        },
      },
      yAxis: {
        type: "value",
        ...axisBase(t),
        axisLine: { show: false },
        axisLabel: { ...axisBase(t).axisLabel, formatter: format },
      },
      series: series.map((s) => ({
        type: "bar",
        name: s.name,
        barMaxWidth: 16,
        barGap: "12%",
        data: s.values.map((v, i) => ({
          value: v,
          itemStyle: {
            color: s.color,
            // 4px rounding on the data end, square at the zero baseline
            borderRadius: v != null && v < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0],
            opacity: selected && selected !== categories[i] ? 0.4 : 1,
          },
        })),
      })),
    }),
    [t, categories, series, format, selected],
  );
  return (
    <EChart
      option={option}
      height={height}
      ariaLabel={ariaLabel}
      onAxisClick={onSelect ? (i) => categories[i] && onSelect(categories[i]) : undefined}
    />
  );
}
