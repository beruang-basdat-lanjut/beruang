import { useMemo } from "react";
import { formatDate } from "../lib/format";
import EChart from "./EChart";
import { axisBase, esc, tooltipBase, useChartTheme } from "./theme";

export interface LineSeries {
  name: string;
  values: number[];
  color: string;
  dashed?: boolean;
}

export interface MultiLineChartProps {
  dates: string[];
  series: LineSeries[];
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  log?: boolean;
  area?: boolean; // fill below zero line (drawdown)
  height?: number;
  selectedIndex?: number | null;
  onSelectIndex?: (i: number) => void;
  ariaLabel: string;
}

/**
 * Several series over the same dates, one y-axis. Crosshair tooltip lists every series
 * (value first, name second). Legend is rendered outside by the caller.
 */
export default function MultiLineChart({
  dates,
  series,
  format,
  axisFormat,
  log,
  area,
  height = 340,
  selectedIndex,
  onSelectIndex,
  ariaLabel,
}: MultiLineChartProps) {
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
          const i = ps[0].dataIndex;
          const rows = series
            .map(
              (s) =>
                `<div style="display:flex;gap:8px;align-items:center">
                  <span style="display:inline-block;width:12px;height:2px;background:${s.color}"></span>
                  <strong>${esc(format(s.values[i]))}</strong>
                  <span style="color:${t.textSecondary}">${esc(s.name)}</span></div>`,
            )
            .join("");
          return `<div style="color:${t.muted};margin-bottom:4px">${esc(formatDate(dates[i]))}</div>${rows}`;
        },
      },
      xAxis: {
        type: "category",
        data: dates,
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
        type: log ? "log" : "value",
        scale: !area,
        ...axisBase(t),
        axisLine: { show: false },
        axisLabel: { ...axisBase(t).axisLabel, formatter: axisFormat ?? format },
      },
      series: series.map((s, idx) => ({
        type: "line",
        name: s.name,
        data: s.values,
        showSymbol: false,
        symbolSize: 8,
        lineStyle: { width: 2, color: s.color, type: s.dashed ? "dashed" : "solid" },
        itemStyle: { color: s.color },
        areaStyle: area ? { color: s.color, opacity: 0.08 } : undefined,
        emphasis: { disabled: true },
        markLine:
          idx === 0 && selectedIndex != null
            ? {
                silent: true,
                symbol: "none",
                label: { show: false },
                lineStyle: { color: t.textSecondary, width: 1, type: "solid" },
                data: [{ xAxis: selectedIndex }],
              }
            : undefined,
      })),
    }),
    [t, dates, series, format, axisFormat, log, area, selectedIndex],
  );
  return (
    <EChart option={option} height={height} ariaLabel={ariaLabel} onAxisClick={onSelectIndex} />
  );
}
