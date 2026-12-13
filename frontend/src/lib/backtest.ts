// Simulator data plumbing. The math runs in the backend (POST /api/backtest,
// AGENTS.md section 8); this module only shapes the response for the UI and
// keeps the calendar-alignment helpers used by the analysis page.

import type { AssetSeries, BacktestMetrics, BacktestResult } from "../api/client";
import type { AnnualReturn, DatedPoint, MonthlyReturn, RiskMetrics } from "./analytics";
import type { PriceHistory } from "../types/market";

export type RebalanceFrequency = "none" | "monthly" | "quarterly" | "yearly";

export interface AllocationInput {
  symbol: string;
  weight: number;
}

export interface PortfolioInput {
  id: "A" | "B" | "C";
  label: string;
  allocations: AllocationInput[];
}

/** Simulator form state (also the source of the shared URL). */
export interface SimulationParams {
  initialCapital: number;
  start: string;
  end: string;
  rebalance: RebalanceFrequency;
  contribution: number;
  riskFree: number;
  portfolios: PortfolioInput[];
}

export interface AssetPosition {
  symbol: string;
  value: number;
  weight: number;
  assetReturn: number | null;
}

export interface PerformanceResult {
  id: string;
  label: string;
  kind: "portfolio" | "benchmark";
  dates: string[];
  values: number[];
  investedSeries: number[];
  drawdown: DatedPoint[];
  monthly: MonthlyReturn[];
  annual: AnnualReturn[];
  metrics: RiskMetrics;
  finalValue: number;
  invested: number;
  profit: number;
  contributions: number;
  finalAllocation: AssetPosition[];
  initialAllocation: AssetPosition[];
  assetValues: Record<string, number[]> | null;
}

export interface ClampInfo {
  requested: string;
  actual: string;
  symbols: string[];
}

export interface SimulationResult {
  start: string;
  end: string;
  requestedStart: string;
  requestedEnd: string;
  initialCapital: number;
  contribution: number;
  riskFree: number;
  rebalance: RebalanceFrequency;
  portfolios: PerformanceResult[];
  benchmark: PerformanceResult;
  startClamp: ClampInfo | null;
  endClamp: ClampInfo | null;
  weightNotices: { portfolio: string; total: number }[];
  dataAsOf: string;
  cached: boolean;
}

// ---------------------------------------------------------------------------
// Alignment helpers (analysis page): prices on the union calendar, forward
// filled across IDX trading days exactly like the backend does.
// ---------------------------------------------------------------------------

interface AlignedSeries {
  values: (number | null)[];
  native: (number | null)[] | null;
  firstValid: number;
  lastValid: number;
}

export interface AlignedMarket {
  dates: string[];
  firstDate: string;
  lastDate: string;
  series: Map<string, AlignedSeries>;
}

const alignmentCache = new WeakMap<PriceHistory, AlignedMarket>();

function buildAlignedMarket(history: PriceHistory): AlignedMarket {
  const cached = alignmentCache.get(history);
  if (cached) return cached;

  const dates = history.idx_calendar;
  const unionIndex = new Map(history.calendar.map((date, index) => [date, index]));
  const series = new Map<string, AlignedSeries>();
  for (const [symbol, raw] of Object.entries(history.series)) {
    const values: (number | null)[] = new Array(dates.length).fill(null);
    const native = raw.native ? (new Array(dates.length).fill(null) as (number | null)[]) : null;
    let last: number | null = null;
    let lastNative: number | null = null;
    let firstValid = -1;
    let lastValid = -1;
    for (let i = 0; i < dates.length; i += 1) {
      const union = unionIndex.get(dates[i]);
      if (union !== undefined) {
        const value = raw.adj[union];
        if (value !== null && value !== undefined) {
          last = value;
          if (firstValid < 0) firstValid = i;
          lastValid = i;
        }
        if (native && raw.native) {
          const nativeValue = raw.native[union];
          if (nativeValue !== null && nativeValue !== undefined) lastNative = nativeValue;
        }
      }
      values[i] = last;
      if (native) native[i] = lastNative;
    }
    series.set(symbol, { values, native, firstValid, lastValid });
  }

  const aligned: AlignedMarket = {
    dates,
    firstDate: dates[0] ?? "",
    lastDate: dates[dates.length - 1] ?? "",
    series,
  };
  alignmentCache.set(history, aligned);
  return aligned;
}

export function getAlignedMarket(history: PriceHistory): AlignedMarket {
  return buildAlignedMarket(history);
}

export function getAlignedSeries(history: PriceHistory, symbol: string): AlignedSeries | null {
  return buildAlignedMarket(history).series.get(symbol) ?? null;
}

// ---------------------------------------------------------------------------
// Request building
// ---------------------------------------------------------------------------

/** Weights scaled to exactly 100 so the backend validator accepts them. */
export function normalizeWeights(allocations: AllocationInput[]): AllocationInput[] {
  const picked = allocations.filter((allocation) => allocation.weight > 0);
  if (!picked.length) return [];
  const total = picked.reduce((sum, allocation) => sum + allocation.weight, 0);
  if (Math.abs(total - 100) <= 0.01) return picked.map((a) => ({ ...a }));
  const scaled = picked.map((allocation) => ({
    ...allocation,
    weight: Number(((allocation.weight / total) * 100).toFixed(4)),
  }));
  const drift = 100 - scaled.reduce((sum, allocation) => sum + allocation.weight, 0);
  scaled[scaled.length - 1].weight = Number((scaled[scaled.length - 1].weight + drift).toFixed(4));
  return scaled;
}

/** Request body for POST /api/backtest from the simulator form state. */
export function toBacktestRequest(input: SimulationParams) {
  const portfolios = input.portfolios
    .map((portfolio, index) => ({
      name: portfolio.label || `Portofolio ${index + 1}`,
      holdings: normalizeWeights(portfolio.allocations).map((allocation) => ({
        symbol: allocation.symbol,
        weight: allocation.weight,
      })),
    }))
    .filter((portfolio) => portfolio.holdings.length > 0);
  if (!portfolios.length) {
    throw new Error("Tambahkan minimal satu aset ke portofolio.");
  }
  return {
    start: input.start,
    end: input.end || null,
    initial: input.initialCapital,
    rebalance: input.rebalance === "yearly" ? ("annual" as const) : input.rebalance,
    contribution:
      input.contribution > 0 ? { amount: input.contribution, frequency: "monthly" as const } : null,
    risk_free: input.riskFree,
    portfolios,
  };
}

// ---------------------------------------------------------------------------
// Response shaping
// ---------------------------------------------------------------------------

const PORTFOLIO_IDS = ["A", "B", "C"] as const;

/** Cash invested by day: contributions land at month-end closes, never the final day. */
function investedSeriesFor(dates: string[], initial: number, contribution: number): number[] {
  const series: number[] = new Array(dates.length);
  let invested = initial;
  for (let i = 0; i < dates.length; i += 1) {
    const monthEnd =
      contribution > 0 &&
      i > 0 &&
      i < dates.length - 1 &&
      dates[i].slice(0, 7) !== dates[i + 1].slice(0, 7);
    if (monthEnd) invested += contribution;
    series[i] = invested;
  }
  return series;
}

function monthlyFromApi(months: { year: number; month: number; value: number }[]): MonthlyReturn[] {
  return months.map((item) => ({
    key: `${item.year}-${String(item.month).padStart(2, "0")}`,
    year: item.year,
    month: item.month,
    ret: item.value,
  }));
}

function annualFromApi(
  annual: { year: number; value: number }[],
  monthly: MonthlyReturn[],
): AnnualReturn[] {
  return annual.map((item) => ({
    year: item.year,
    ret: item.value,
    months: monthly.filter((month) => month.year === item.year),
  }));
}

function metricsFromApi(metrics: BacktestMetrics, monthly: MonthlyReturn[]): RiskMetrics {
  const positiveMonths = monthly.filter((item) => item.ret > 0).length;
  return {
    totalReturn: metrics.total_return,
    cagr: metrics.cagr ?? 0,
    volatility: metrics.volatility,
    maxDrawdown: metrics.max_drawdown,
    sharpe: metrics.sharpe,
    sortino: metrics.sortino,
    bestYear: metrics.best_year
      ? { year: metrics.best_year.year, ret: metrics.best_year.value }
      : null,
    worstYear: metrics.worst_year
      ? { year: metrics.worst_year.year, ret: metrics.worst_year.value }
      : null,
    correlation: metrics.correlation_benchmark,
    months: monthly.length,
    positiveMonths,
  };
}

function priceReturns(prices: AssetSeries[]): Map<string, { first: number; last: number }> {
  return new Map(
    prices
      .filter((series) => series.values.length > 0)
      .map((series) => [
        series.symbol,
        { first: series.values[0], last: series.values[series.values.length - 1] },
      ]),
  );
}

function positionsFromHoldings(
  holdings: AssetSeries[],
  index: number,
  priceIndex: Map<string, { first: number; last: number }>,
  withReturn: boolean,
): AssetPosition[] {
  const rows = holdings
    .map((holding) => ({
      symbol: holding.symbol,
      value: holding.values[index] ?? 0,
    }))
    .filter((row) => row.value > 0);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return rows
    .map((row) => {
      const price = priceIndex.get(row.symbol);
      const assetReturn =
        withReturn && price && price.first > 0 ? price.last / price.first - 1 : null;
      return {
        symbol: row.symbol,
        value: row.value,
        weight: total > 0 ? row.value / total : 0,
        assetReturn,
      };
    })
    .sort((a, b) => b.value - a.value);
}

function shapeSeries(
  series: BacktestResult["series"][number],
  index: number,
  resp: BacktestResult,
  input: SimulationParams,
): PerformanceResult {
  const dates = resp.dates;
  const monthly = monthlyFromApi(series.monthly);
  const annual = annualFromApi(series.annual, monthly);
  const priceIndex = priceReturns(resp.prices);
  const invested = series.metrics.total_contributions;
  const finalValue = series.metrics.final_value;
  const isBenchmark = series.kind === "benchmark";

  return {
    id: isBenchmark ? "IHSG" : (PORTFOLIO_IDS[index] ?? `p${index + 1}`),
    label: series.name,
    kind: series.kind,
    dates,
    values: series.values,
    investedSeries: investedSeriesFor(dates, input.initialCapital, input.contribution),
    drawdown: series.drawdown.map((value, i) => ({ date: dates[i] ?? "", value })),
    monthly,
    annual,
    metrics: metricsFromApi(series.metrics, monthly),
    finalValue,
    invested,
    profit: finalValue - invested,
    contributions: invested - input.initialCapital,
    finalAllocation: isBenchmark
      ? [
          {
            symbol: "JKSE",
            value: finalValue,
            weight: 1,
            assetReturn:
              input.contribution > 0 || !series.values.length
                ? null
                : series.values[series.values.length - 1] / series.values[0] - 1,
          },
        ]
      : positionsFromHoldings(series.holdings, dates.length - 1, priceIndex, true),
    initialAllocation: isBenchmark
      ? [{ symbol: "JKSE", value: input.initialCapital, weight: 1, assetReturn: null }]
      : positionsFromHoldings(series.holdings, 0, priceIndex, false),
    assetValues: isBenchmark
      ? null
      : Object.fromEntries(series.holdings.map((holding) => [holding.symbol, holding.values])),
  };
}

/** Adapt a backend backtest response into the shape the results UI consumes. */
export function toSimulationResult(
  resp: BacktestResult,
  input: SimulationParams,
): SimulationResult {
  const portfolioSeries = resp.series.filter((series) => series.kind === "portfolio");
  const benchmarkSeries = resp.series.find((series) => series.kind === "benchmark");
  if (!benchmarkSeries) throw new Error("Response backtest tanpa benchmark IHSG.");

  const portfolios = portfolioSeries.map((series, index) =>
    shapeSeries(series, index, resp, input),
  );
  const benchmark = shapeSeries(benchmarkSeries, 0, resp, input);

  const startClamp: ClampInfo | null =
    resp.truncated && resp.late_assets.length
      ? {
          requested: resp.requested_start,
          actual: resp.start,
          symbols: resp.late_assets.map((asset) => asset.symbol),
        }
      : null;
  const endClamp: ClampInfo | null =
    input.end > resp.end ? { requested: input.end, actual: resp.end, symbols: [] } : null;
  const weightNotices = input.portfolios
    .map((portfolio) => ({
      portfolio: portfolio.label,
      total: portfolio.allocations.reduce((sum, allocation) => sum + allocation.weight, 0),
    }))
    .filter((notice) => Math.abs(notice.total - 100) > 0.01);

  return {
    start: resp.start,
    end: resp.end,
    requestedStart: resp.requested_start,
    requestedEnd: input.end,
    initialCapital: input.initialCapital,
    contribution: input.contribution,
    riskFree: resp.risk_free,
    rebalance: resp.rebalance === "annual" ? "yearly" : resp.rebalance,
    portfolios,
    benchmark,
    startClamp,
    endClamp,
    weightNotices,
    dataAsOf: resp.data_as_of,
    cached: resp.cached,
  };
}
