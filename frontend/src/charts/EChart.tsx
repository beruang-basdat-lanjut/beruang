// Single ECharts wrapper: every chart goes through here so theme, number format,
// and click handling stay consistent (AGENTS.md section 10).
import { HeatmapChart, LineChart, BarChart, PieChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  MarkPointComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  HeatmapChart,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  MarkPointComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

export type EChartsOption = echarts.EChartsCoreOption;
export type ECElementEvent = import("echarts").ECElementEvent;

export interface EChartProps {
  option: EChartsOption;
  /** Pixel height, or any CSS height such as "clamp(280px, 38vw, 390px)". */
  height?: number | string;
  /** Click on a mark (bar, slice, point symbol, heatmap cell). */
  onClick?: (params: ECElementEvent) => void;
  /**
   * Click anywhere inside a chart: raw pixel coordinates plus the instance,
   * for pages that convert to a data index themselves.
   */
  onCanvasClick?: (point: [number, number], instance: echarts.ECharts) => void;
  ariaLabel: string;
}

export default function EChart({
  option,
  height = 320,
  onClick,
  onCanvasClick,
  ariaLabel,
}: EChartProps) {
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
    const handler = (params: unknown) => onClick(params as ECElementEvent);
    instance.on("click", handler);
    return () => {
      instance.off("click", handler);
    };
  }, [onClick]);

  useEffect(() => {
    const instance = chart.current;
    if (!instance || !onCanvasClick) return;
    const zr = instance.getZr();
    const handler = (event: { offsetX?: number; offsetY?: number }) => {
      onCanvasClick([event.offsetX ?? 0, event.offsetY ?? 0], instance);
    };
    zr.on("click", handler);
    return () => {
      zr.off("click", handler);
    };
  }, [onCanvasClick]);

  return (
    <div
      ref={el}
      role="img"
      aria-label={ariaLabel}
      style={{
        width: "100%",
        height,
        cursor: onClick || onCanvasClick ? "pointer" : undefined,
      }}
    />
  );
}
