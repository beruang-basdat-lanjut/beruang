// Single ECharts wrapper: every chart goes through here so theme, number format,
// and click handling stay consistent (AGENTS.md section 10).
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

export type EChartsOption = echarts.EChartsCoreOption;
export type ChartClick = { dataIndex: number; name: string; value: unknown };

export interface EChartProps {
  option: EChartsOption;
  height?: number;
  onClick?: (params: ChartClick) => void;
  ariaLabel: string;
  dimmed?: boolean;
}

export default function EChart({ option, height = 320, onClick, ariaLabel, dimmed }: EChartProps) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const instance = echarts.init(el.current);
    chart.current = instance;
    const ro = new ResizeObserver(() => instance.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption(option, true);
  }, [option]);

  useEffect(() => {
    const instance = chart.current;
    if (!instance || !onClick) return;
    const handler = (p: unknown) => onClick(p as ChartClick);
    instance.on("click", handler);
    return () => {
      instance.off("click", handler);
    };
  }, [onClick]);

  return (
    <div
      ref={el}
      role="img"
      aria-label={ariaLabel}
      className={dimmed ? "loading" : undefined}
      style={{ width: "100%", height, cursor: onClick ? "pointer" : undefined }}
    />
  );
}
