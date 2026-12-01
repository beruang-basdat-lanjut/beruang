// Single ECharts wrapper: every chart goes through here so theme, number format,
// and click handling stay consistent (AGENTS.md section 10).
import { BarChart, LineChart, PieChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

export type EChartsOption = echarts.EChartsCoreOption;
export type ChartClick = { dataIndex: number; seriesIndex: number; name: string; value: unknown };

export interface EChartProps {
  option: EChartsOption;
  height?: number;
  /** Click on a mark (bar, slice, point symbol). */
  onClick?: (params: ChartClick) => void;
  /** Click anywhere in the plot area of a category x-axis chart: index of the nearest x. */
  onAxisClick?: (dataIndex: number) => void;
  ariaLabel: string;
  dimmed?: boolean;
}

export default function EChart({
  option,
  height = 320,
  onClick,
  onAxisClick,
  ariaLabel,
  dimmed,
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
    const handler = (p: unknown) => onClick(p as ChartClick);
    instance.on("click", handler);
    return () => {
      instance.off("click", handler);
    };
  }, [onClick]);

  useEffect(() => {
    const instance = chart.current;
    if (!instance || !onAxisClick) return;
    const zr = instance.getZr();
    const handler = (e: { offsetX: number; offsetY: number }) => {
      const point = [e.offsetX, e.offsetY];
      if (!instance.containPixel({ gridIndex: 0 }, point)) return;
      const [x] = instance.convertFromPixel({ gridIndex: 0 }, point) as number[];
      if (Number.isFinite(x)) onAxisClick(Math.round(x));
    };
    zr.on("click", handler);
    return () => {
      zr.off("click", handler);
    };
  }, [onAxisClick]);

  return (
    <div
      ref={el}
      role="img"
      aria-label={ariaLabel}
      className={dimmed ? "loading" : undefined}
      style={{
        width: "100%",
        height,
        cursor: onClick || onAxisClick ? "pointer" : undefined,
      }}
    />
  );
}
