import { useMemo } from "react";
import type { PipelineRun } from "../api/client";
import { formatDateTime, formatDuration, formatInteger } from "../lib/format";
import EChart from "./EChart";
import { axisBase, esc, tooltipBase, useChartTheme } from "./theme";

export interface RunsBarChartProps {
  runs: PipelineRun[];
  selected?: string | null;
  onSelect: (runId: string) => void;
}

/** Events loaded per pipeline run (oldest left). Click a bar to open the run. */
export default function RunsBarChart({ runs, selected, onSelect }: RunsBarChartProps) {
  const t = useChartTheme();
  const ordered = useMemo(() => [...runs].reverse(), [runs]);
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 8, right: 8, top: 12, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(t),
        trigger: "item",
        formatter: (p: { dataIndex: number }) => {
          const r = ordered[p.dataIndex];
          const meta = [
            r.dag_id,
            r.status,
            r.duration_s != null ? formatDuration(r.duration_s) : null,
          ].filter(Boolean);
          return `<div style="font-weight:600;font-size:13px">${esc(formatInteger(r.rows?.events ?? 0))} event</div>
            <div style="color:${t.textSecondary}">${esc(meta.join(" · "))}</div>
            <div style="color:${t.muted}">${r.started_at ? esc(formatDateTime(r.started_at)) : ""}</div>`;
        },
      },
      xAxis: {
        type: "category",
        data: ordered.map((r) => r.run_id),
        ...axisBase(t),
        splitLine: { show: false },
        axisLabel: {
          ...axisBase(t).axisLabel,
          hideOverlap: true,
          formatter: (id: string) => {
            const r = ordered.find((x) => x.run_id === id);
            return r?.started_at ? formatDateTime(r.started_at).slice(0, 6) : "";
          },
        },
      },
      yAxis: {
        type: "value",
        ...axisBase(t),
        axisLine: { show: false },
        axisLabel: { ...axisBase(t).axisLabel, formatter: (v: number) => formatInteger(v) },
      },
      series: [
        {
          type: "bar",
          barMaxWidth: 28,
          data: ordered.map((r) => ({
            value: r.rows?.events ?? 0,
            itemStyle: {
              color: t.series1,
              borderRadius: [4, 4, 0, 0],
              opacity: selected && selected !== r.run_id ? 0.45 : 1,
            },
          })),
          emphasis: { itemStyle: { opacity: 1, borderColor: t.text, borderWidth: 1 } },
        },
      ],
    }),
    [t, ordered, selected],
  );
  return (
    <EChart
      option={option}
      height={220}
      ariaLabel="Jumlah event per run pipeline"
      onClick={(p) => onSelect(ordered[p.dataIndex].run_id)}
    />
  );
}
