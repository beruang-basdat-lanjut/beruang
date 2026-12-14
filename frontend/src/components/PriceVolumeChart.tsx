import { useMemo } from "react";
import type { ECElementEvent, EChartsOption } from "echarts";

import EChart from "../charts/EChart";
import { areaGradient, axisLabelMono, chartColors, tooltipShell, withAlpha } from "../charts/theme";
import type { PricePoint } from "../lib/series";
import {
  formatCompactNumber,
  formatCompactRupiah,
  formatDate,
  formatMonthYear,
  formatUnitPrice,
} from "../lib/format";

interface TooltipItem {
  seriesName?: string;
  marker?: string;
  dataIndex?: number;
  axisValue?: string;
  value?: number | string | { value?: number | string };
}

function tooltipItems(params: unknown): TooltipItem[] {
  return Array.isArray(params) ? (params as TooltipItem[]) : [params as TooltipItem];
}

function tooltipValue(item: TooltipItem | undefined): number {
  if (!item) return 0;
  const value = item.value;
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  // On time axes ECharts passes [timestamp, y] pairs; index 1 is the value.
  if (Array.isArray(value)) return Number(value[1] ?? value[0] ?? 0);
  if (value && typeof value === "object") return Number(value.value ?? 0);
  return 0;
}

function isoFromAxisValue(value: unknown): string {
  if (typeof value === "number") return new Date(value).toISOString().slice(0, 10);
  if (typeof value === "string") return value.slice(0, 10);
  return "";
}

function usdCompact(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace(/\s/g, " ");
}

function nearestPointIndex(points: PricePoint[], timestamp: number): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length; i += 1) {
    const distance = Math.abs(Date.parse(`${points[i].date}T00:00:00Z`) - timestamp);
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  }
  return best;
}

export default function PriceVolumeChart({
  points,
  currency,
  height = "clamp(250px, 34vw, 330px)",
  onPointSelect,
  ariaLabel,
}: {
  points: PricePoint[];
  currency: "IDR" | "USD";
  height?: number | string;
  onPointSelect: (point: PricePoint | null) => void;
  ariaLabel: string;
}) {
  const option = useMemo<EChartsOption>(() => {
    const prices = points.map((point) => [point.date, point.value]);
    const volumes = points.map((point, index) => {
      const previous = points[index - 1]?.value ?? point.value;
      const up = point.value >= previous;
      return {
        value: [point.date, point.volume ?? 0],
        itemStyle: {
          color: up ? withAlpha(chartColors.jade, 0.5) : withAlpha(chartColors.brick, 0.42),
        },
      };
    });
    const formatAxis = (value: number) =>
      currency === "IDR" ? formatCompactRupiah(value) : usdCompact(value);

    return {
      animationDuration: 500,
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      grid: [
        { left: 6, right: 12, top: 18, bottom: 74, containLabel: true },
        { left: 6, right: 12, height: 42, bottom: 18, containLabel: true },
      ],
      tooltip: {
        ...tooltipShell,
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: chartColors.sage, type: "dashed" } },
        formatter: (params: unknown) => {
          const items = tooltipItems(params);
          const priceItem = items.find((item) => item.seriesName === "Harga");
          const volumeItem = items.find((item) => item.seriesName === "Volume");
          const date = isoFromAxisValue(items[0]?.axisValue);
          const priceRow = priceItem
            ? `<div style="display:flex;justify-content:space-between;gap:18px;margin-top:6px"><span>${priceItem.marker ?? ""}Harga</span><strong>${formatUnitPrice(tooltipValue(priceItem), currency)}</strong></div>`
            : "";
          const volumeRow = volumeItem
            ? `<div style="display:flex;justify-content:space-between;gap:18px;margin-top:4px;color:#c5cdc2"><span>Volume</span><span>${formatCompactNumber(tooltipValue(volumeItem))}</span></div>`
            : "";
          return `<div style="font-family:'Azeret Mono',monospace;font-size:11px;opacity:.7">${formatDate(date)}</div>${priceRow}${volumeRow}`;
        },
      },
      xAxis: [
        {
          type: "time",
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { show: false },
        },
        {
          type: "time",
          gridIndex: 1,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            ...axisLabelMono,
            hideOverlap: true,
            formatter: (value: number) =>
              formatMonthYear(new Date(value).toISOString().slice(0, 10)),
          },
        },
      ],
      yAxis: [
        {
          type: "value",
          scale: true,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            ...axisLabelMono,
            formatter: (value: string | number) => formatAxis(Number(value)),
          },
          splitLine: { lineStyle: { color: chartColors.grid, type: "dashed" } },
        },
        {
          type: "value",
          gridIndex: 1,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { show: false },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Harga",
          type: "line",
          data: prices,
          showSymbol: false,
          triggerLineEvent: true,
          symbol: "circle",
          symbolSize: 5,
          lineStyle: { width: 2, color: chartColors.jade },
          itemStyle: { color: chartColors.jade },
          areaStyle: { color: areaGradient(chartColors.jade, 0.16) },
        },
        {
          name: "Volume",
          type: "bar",
          xAxisIndex: 1,
          yAxisIndex: 1,
          data: volumes,
          barWidth: "55%",
        },
      ],
    };
  }, [currency, points]);

  return (
    <EChart
      option={option}
      height={height}
      ariaLabel={ariaLabel}
      onClick={(params: ECElementEvent) => {
        if (typeof params.dataIndex === "number") {
          onPointSelect(points[params.dataIndex] ?? null);
        }
      }}
      onCanvasClick={(point, instance) => {
        if (!points.length) return;
        const converted = instance.convertFromPixel({ gridIndex: 0 }, point);
        if (!Array.isArray(converted)) return;
        const timestamp = Number(converted[0]);
        if (!Number.isFinite(timestamp)) return;
        onPointSelect(points[nearestPointIndex(points, timestamp)] ?? null);
      }}
    />
  );
}
