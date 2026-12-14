// Shared chart tokens. Values mirror the CSS custom properties in
// styles/global.css so charts and the page chrome stay one visual system.

const tokens = {
  paper: "#eef0e7",
  surface: "#faf9f2",
  surface2: "#f2f1e8",
  ink: "#18211c",
  soft: "#58645b",
  muted: "#637067",
  grid: "#d9dccd",
  sage: "#b9c1b1",
  lineStrong: "#b9c1b1",
  cream: "#f4f1e4",
  forest: "#163b30",
  jade: "#2f7159",
  jadeBright: "#4b9577",
  amber: "#e0a13b",
  amberDeep: "#8a5b13",
  amberSoft: "#f1ddb4",
  brick: "#b8493a",
  brickSoft: "#f1d9d2",
  sky: "#3d6f8e",
} as const;

export const chartColors = tokens;

export type ChartColor = keyof typeof tokens;

/** "#2f7159" + 0.5 -> "rgba(47, 113, 89, 0.5)". */
export function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Faded fill under a line, brightest at the top. */
export function areaGradient(hex: string, alpha = 0.2) {
  return {
    type: "linear" as const,
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: withAlpha(hex, alpha) },
      { offset: 1, color: withAlpha(hex, 0) },
    ],
  };
}

/** Categorical palette for asset slices (allocations, multi-line series). */
export const seriesPalette = [
  tokens.jade,
  tokens.amber,
  tokens.sky,
  tokens.brick,
  tokens.jadeBright,
  tokens.amberDeep,
  tokens.soft,
  tokens.forest,
];

export const tooltipShell = {
  backgroundColor: tokens.surface,
  borderColor: tokens.lineStrong,
  borderWidth: 1,
  padding: [10, 12] as [number, number],
  textStyle: {
    color: tokens.ink,
    fontFamily: '"Schibsted Grotesk", sans-serif',
    fontSize: 12,
  },
  extraCssText: "box-shadow: 0 10px 26px rgba(22, 32, 27, 0.14); border-radius: 8px;",
};

export const axisLabelMono = {
  fontFamily: '"Azeret Mono", monospace',
  fontSize: 10,
  color: tokens.muted,
};
