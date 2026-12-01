import { useMemo } from "react";
import { formatDate } from "../lib/format";
import EChart from "./EChart";
import { axisBase, esc, tooltipBase, useChartTheme } from "./theme";

export interface PriceLineChartProps {
  name: string;
  points: { date: string; close: number }[];
  format: (v: number) => string;
  height?: number;
  dimmed?: boolean;
}

/** Single-series price line with a crosshair tooltip. The card title names the series. */
export default function PriceLineChart({
  name,
  points,
  format,
  height,
  dimmed,
}: PriceLineChartProps) {
  const t = useChartTheme();
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 8, right: 16, top: 12, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(t),
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: t.axis, width: 1 } },
        formatter: (ps: { dataIndex: number }[]) => {
          const p = points[ps[0].dataIndex];
          return `<div style="font-weight:600;font-size:13px">${esc(format(p.close))}</div>
            <div style="color:${t.textSecondary}">${esc(name)} · ${esc(formatDate(p.date))}</div>`;
        },
      },
      xAxis: {
        type: "category",
        data: points.map((p) => p.date),
        boundaryGap: false,
        ...axisBase(t),
        splitLine: { show: false },
        axisLabel: {
          ...axisBase(t).axisLabel,
          hideOverlap: true,
          formatter: (d: string) => formatDate(d).slice(3),
        },
      },
      yAxis: {
        type: "value",
        scale: true,
        ...axisBase(t),
        axisLine: { show: false },
        axisLabel: { ...axisBase(t).axisLabel, formatter: (v: number) => format(v) },
      },
      series: [
        {
          type: "line",
          name,
          data: points.map((p) => p.close),
          showSymbol: false,
          symbolSize: 8,
          lineStyle: { width: 2, color: t.series1 },
          itemStyle: { color: t.series1 },
          emphasis: { focus: "none" },
        },
      ],
    }),
    [t, points, name, format],
  );
  return (
    <EChart option={option} height={height} ariaLabel={`Grafik harga ${name}`} dimmed={dimmed} />
  );
}
