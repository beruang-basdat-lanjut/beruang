import type {
  AllocationInput,
  PortfolioInput,
  RebalanceFrequency,
  SimulationParams,
} from "./backtest";
import type { MarketSnapshot } from "../types/market";

export interface PortfolioPreset {
  id: string;
  label: string;
  description: string;
  allocations: AllocationInput[];
}

export const PRESETS: PortfolioPreset[] = [
  {
    id: "saham",
    label: "Saham IDX30",
    description: "Empat saham likuid dari daftar awal IDX30.",
    allocations: [
      { symbol: "BBCA.JK", weight: 35 },
      { symbol: "BBRI.JK", weight: 25 },
      { symbol: "TLKM.JK", weight: 20 },
      { symbol: "ASII.JK", weight: 20 },
    ],
  },
  {
    id: "campuran",
    label: "Saham, emas, kripto",
    description: "Satu portofolio lintas tiga kelas aset.",
    allocations: [
      { symbol: "BBCA.JK", weight: 40 },
      { symbol: "GOLD", weight: 30 },
      { symbol: "BTC", weight: 20 },
      { symbol: "ETH", weight: 10 },
    ],
  },
  {
    id: "kripto",
    label: "Kripto besar",
    description: "Tiga aset kripto dengan kapitalisasi terbesar.",
    allocations: [
      { symbol: "BTC", weight: 45 },
      { symbol: "ETH", weight: 30 },
      { symbol: "SOL", weight: 25 },
    ],
  },
  {
    id: "lokal",
    label: "Saham dan emas",
    description: "Dua kelas aset yang mudah diakses investor ritel.",
    allocations: [
      { symbol: "BBCA.JK", weight: 45 },
      { symbol: "BBRI.JK", weight: 25 },
      { symbol: "GOLD", weight: 30 },
    ],
  },
];

export function getPreset(id: string | null): PortfolioPreset {
  return PRESETS.find((preset) => preset.id === id) ?? PRESETS[1];
}

export const PORTFOLIO_IDS = ["A", "B", "C"] as const;

export const PORTFOLIO_COLORS: Record<string, string> = {
  A: "#2f7159",
  B: "#dfa03a",
  C: "#3d6f8e",
  IHSG: "#8b968c",
};

export const DEFAULT_REBALANCE: RebalanceFrequency = "yearly";
export const DEFAULT_CAPITAL = 10_000_000;
export const DEFAULT_START = "2019-01-02";
export const DEFAULT_RISK_FREE = 0.05;

export interface SimulatorState {
  initialCapital: number;
  start: string;
  end: string;
  rebalance: RebalanceFrequency;
  contribution: number;
  riskFree: number;
  portfolios: PortfolioInput[];
}

export function portfolioLabel(id: string): string {
  return `Portofolio ${id}`;
}

export function presetPortfolios(presetId: string): PortfolioInput[] {
  return [
    {
      id: "A",
      label: portfolioLabel("A"),
      allocations: getPreset(presetId).allocations.map((allocation) => ({ ...allocation })),
    },
  ];
}

export function defaultSimulatorState(market: MarketSnapshot | null): SimulatorState {
  return {
    initialCapital: DEFAULT_CAPITAL,
    start: DEFAULT_START,
    end: market?.as_of ?? "2026-11-30",
    rebalance: DEFAULT_REBALANCE,
    contribution: 0,
    riskFree: DEFAULT_RISK_FREE,
    portfolios: presetPortfolios("campuran"),
  };
}

export function comparablePortfolio(id: "B" | "C"): PortfolioInput {
  const defaultSymbol = id === "B" ? "BBCA.JK" : "GOLD";
  return {
    id,
    label: portfolioLabel(id),
    allocations: [{ symbol: defaultSymbol, weight: 100 }],
  };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const REBALANCE_VALUES: RebalanceFrequency[] = ["none", "monthly", "quarterly", "yearly"];

function parsePositive(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseNonNegative(value: string | null, fallback: number): number {
  if (value === null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function parseSimulatorQuery(
  query: URLSearchParams,
  market: MarketSnapshot | null,
): { state: SimulatorState; presetId: string | null; unknownSymbols: string[] } {
  const base = defaultSimulatorState(market);
  const validSymbols = new Set(
    (market?.instruments ?? [])
      .filter((instrument) => instrument.kind === "asset")
      .map((instrument) => instrument.symbol),
  );
  const presetParam = query.get("preset");
  const unknownSymbols: string[] = [];
  let portfolios = base.portfolios;

  const serialized = query.get("p");
  if (serialized) {
    const parsed = serialized
      .split("|")
      .slice(0, 3)
      .map((chunk, index) => {
        const allocations = chunk
          .split(",")
          .map((part) => {
            const [symbol, weightText] = part.split(":");
            if (!symbol) return null;
            if (validSymbols.size > 0 && !validSymbols.has(symbol)) {
              unknownSymbols.push(symbol);
              return null;
            }
            const weight = Number(weightText);
            if (!Number.isFinite(weight) || weight < 0) return null;
            return { symbol, weight } satisfies AllocationInput;
          })
          .filter((allocation): allocation is AllocationInput => allocation !== null);
        if (!allocations.length) return null;
        const id = PORTFOLIO_IDS[index];
        return {
          id,
          label: portfolioLabel(id),
          allocations,
        } satisfies PortfolioInput;
      })
      .filter((portfolio): portfolio is PortfolioInput => portfolio !== null);
    if (parsed.length) portfolios = parsed;
  } else if (presetParam) {
    portfolios = presetPortfolios(presetParam);
  }

  const requestedStart = query.get("from");
  const requestedEnd = query.get("to");
  const minDate = "2015-01-02";
  const maxDate = market?.as_of ?? base.end;
  const startValue =
    requestedStart && DATE_PATTERN.test(requestedStart) ? requestedStart : base.start;
  const endValue = requestedEnd && DATE_PATTERN.test(requestedEnd) ? requestedEnd : base.end;
  const clampDate = (value: string) =>
    value < minDate ? minDate : value > maxDate ? maxDate : value;
  const rebalance = query.get("rebal") ?? "";
  const riskFreePercent = query.get("rf");

  return {
    state: {
      initialCapital: parsePositive(query.get("cap"), base.initialCapital),
      start: clampDate(startValue),
      end: clampDate(endValue),
      rebalance: REBALANCE_VALUES.includes(rebalance as RebalanceFrequency)
        ? (rebalance as RebalanceFrequency)
        : base.rebalance,
      contribution: parseNonNegative(query.get("dca"), base.contribution),
      riskFree:
        riskFreePercent !== null
          ? Math.min(30, parseNonNegative(riskFreePercent, base.riskFree * 100)) / 100
          : base.riskFree,
      portfolios,
    },
    presetId: serialized ? null : presetParam,
    unknownSymbols,
  };
}

export function serializeSimulatorQuery(state: SimulatorState): string {
  const params = new URLSearchParams();
  params.set("cap", String(Math.round(state.initialCapital)));
  params.set("from", state.start);
  params.set("to", state.end);
  if (state.rebalance !== DEFAULT_REBALANCE) params.set("rebal", state.rebalance);
  if (state.contribution > 0) params.set("dca", String(Math.round(state.contribution)));
  if (Math.abs(state.riskFree - DEFAULT_RISK_FREE) > 0.0001) {
    params.set("rf", String(Number((state.riskFree * 100).toFixed(2))));
  }
  params.set(
    "p",
    state.portfolios
      .map((portfolio) =>
        portfolio.allocations
          .filter((allocation) => allocation.weight > 0)
          .map((allocation) => `${allocation.symbol}:${Number(allocation.weight.toFixed(2))}`)
          .join(","),
      )
      .filter(Boolean)
      .join("|"),
  );
  return params.toString();
}

export function stateToParams(state: SimulatorState): SimulationParams {
  return {
    initialCapital: state.initialCapital,
    start: state.start,
    end: state.end,
    rebalance: state.rebalance,
    contribution: state.contribution,
    riskFree: state.riskFree,
    portfolios: state.portfolios,
  };
}

export function simulatorHref(presetId?: string): string {
  return presetId ? `/simulator?preset=${encodeURIComponent(presetId)}` : "/simulator";
}
