import { useEffect, useState } from "react";

/** Chart colors, read from the CSS tokens in styles.css so light/dark stay in one place. */
export interface ChartTheme {
  surface: string;
  text: string;
  textSecondary: string;
  muted: string;
  grid: string;
  axis: string;
  series1: string;
  series: string[]; // categorical slots 1-3 (portfolios)
  bench: string;
  classes: Record<string, string>; // asset class -> color (slots 7, 4, 5)
  pos: string;
  neg: string;
  font: string;
}

function readTheme(): ChartTheme {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    surface: v("--surface-1"),
    text: v("--text-primary"),
    textSecondary: v("--text-secondary"),
    muted: v("--text-muted"),
    grid: v("--grid"),
    axis: v("--axis"),
    series1: v("--series-1"),
    series: [v("--series-1"), v("--series-2"), v("--series-3")],
    bench: v("--series-bench"),
    classes: {
      stock: v("--class-stock"),
      commodity: v("--class-commodity"),
      crypto: v("--class-crypto"),
    },
    pos: v("--pos"),
    neg: v("--neg"),
    font: v("--font"),
  };
}

export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setTheme(readTheme());
    mq.addEventListener("change", update);
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      mq.removeEventListener("change", update);
      obs.disconnect();
    };
  }, []);
  return theme;
}

/** Shared tooltip chrome: value strong, label secondary, surface background. */
export function tooltipBase(t: ChartTheme) {
  return {
    backgroundColor: t.surface,
    borderColor: t.grid,
    borderWidth: 1,
    padding: [8, 10],
    textStyle: { color: t.text, fontFamily: t.font, fontSize: 12 },
    extraCssText: "box-shadow: 0 4px 12px rgba(0,0,0,0.12); border-radius: 8px;",
  };
}

export function axisBase(t: ChartTheme) {
  return {
    axisLine: { lineStyle: { color: t.axis } },
    axisTick: { show: false },
    axisLabel: { color: t.muted, fontFamily: t.font, fontSize: 11 },
    splitLine: { lineStyle: { color: t.grid, width: 1 } },
  };
}

/** Escape API-provided text before it goes into tooltip HTML. */
export function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
}
