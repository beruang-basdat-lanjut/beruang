import { useMemo } from "react";
import { formatSignedPercent } from "../lib/format";
import EChart from "./EChart";
import { axisBase, esc, tooltipBase, useChartTheme } from "./theme";

export interface ChangeBar {
  label: string;
  value: number;
  detail?: string;
}

export interface ChangeBarChartProps {
  bars: ChangeBar[];
  selected?: string | null;
  onSelect?: (label: string) => void;
  ariaLabel: string;
}

/**
 * Horizontal diverging bars for % change: rise and fall use the validated blue/red pair,
 * the sign is also in the label so color never carries meaning alone.
 */
export default function ChangeBarChart({
  bars,
  selected,
  onSelect,
  ariaLabel,
}: ChangeBarChartProps) {
  const t = useChartTheme();
  const ordered = useMemo(() => [...bars].reverse(), [bars]); // first bar on top
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 8, right: 56, top: 4, bottom: 4, containLabel: true },
      tooltip: {
        ...tooltipBase(t),
        trigger: "item",
        formatter: (p: { dataIndex: number }) => {
          const b = ordered[p.dataIndex];
          return `<div style="font-weight:600;font-size:13px">${esc(formatSignedPercent(b.value))}</div>
            <div style="color:${t.textSecondary}">${esc(b.label)}${b.detail ? ` · ${esc(b.detail)}` : ""}</div>`;
        },
      },
      xAxis: {
        type: "value",
        ...axisBase(t),
        axisLine: { show: false },
        axisLabel: { show: false },
      },
      yAxis: {
        type: "category",
        data: ordered.map((b) => b.label),
        ...axisBase(t),
        splitLine: { show: false },
        axisLabel: {
          ...axisBase(t).axisLabel,
          color: t.textSecondary,
          fontSize: 12,
          fontWeight: (v: string) => (v === selected ? 700 : 400),
        },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 18,
          barCategoryGap: "35%",
          data: ordered.map((b) => {
            const up = b.value >= 0;
            const isSel = selected === b.label;
            return {
              value: b.value,
              itemStyle: {
                color: up ? t.pos : t.neg,
                borderRadius: up ? [0, 4, 4, 0] : [4, 0, 0, 4],
                opacity: selected && !isSel ? 0.45 : 1,
              },
              label: {
                show: true,
                position: up ? "right" : "left",
                color: t.textSecondary,
                fontSize: 11,
                formatter: () => formatSignedPercent(b.value),
              },
            };
          }),
          emphasis: { itemStyle: { opacity: 1, borderColor: t.text, borderWidth: 1 } },
          markLine: {
            silent: true,
            symbol: "none",
            label: { show: false },
            lineStyle: { color: t.axis, width: 1, type: "solid" },
            data: [{ xAxis: 0 }],
          },
        },
      ],
    }),
    [t, ordered, selected],
  );
  return (
    <EChart
      option={option}
      height={Math.max(160, ordered.length * 34 + 16)}
      ariaLabel={ariaLabel}
      onClick={onSelect ? (p) => onSelect(ordered[p.dataIndex].label) : undefined}
    />
  );
}
