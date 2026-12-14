// Relative base by default so the same build works locally and on any host.
const BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function getJson<T>(path: string): Promise<T> {
  const resp = await fetch(`${BASE}${path}`);
  const body = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new ApiError(resp.status, body?.detail ?? `HTTP ${resp.status}`);
  }
  return body as T;
}

const qs = (params: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
};

// ---------- types (mirror backend/app/schemas) ----------

export interface Quote {
  symbol: string;
  name: string;
  date: string;
  close: number;
  prev_close: number | null;
  change_pct: number | null;
}

export interface StockQuote extends Quote {
  sector: string | null;
  volume: number | null;
  stale: boolean;
}

export interface OtherQuote extends Quote {
  asset_class: string;
  close_native: number | null;
  native_currency: string | null;
}

export interface SectorStat {
  sector: string;
  avg_change_pct: number;
  count: number;
  advancers: number;
  decliners: number;
}

export interface MarketSummary {
  date: string;
  generated_at: string | null;
  benchmarks: Quote[];
  stocks: StockQuote[];
  sectors: SectorStat[];
  others: OtherQuote[];
  breadth: { advancers: number; decliners: number; unchanged: number };
  gainers: StockQuote[];
  losers: StockQuote[];
}

export type Period = "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "5Y" | "MAX";

export interface Series {
  symbol: string;
  name: string;
  period: Period;
  points: {
    date: string;
    close: number;
    adj_close?: number | null;
    volume?: number | null;
    close_native?: number | null;
  }[];
}

export interface Issue {
  rule: string;
  symbol: string | null;
  date: string | null;
  detail: string;
}

export interface PipelineRun {
  run_id: string;
  dag_id: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  duration_s: number | null;
  window: { start: string; end: string } | null;
  sources: string[];
  rows: { raw_rows: number; clean_rows: number; events: number; issues: number } | null;
  issue_count: number;
  error: string | null;
  market_summary_date: string | null;
}

export interface PipelineRunDetail extends PipelineRun {
  issues: Issue[];
}

export interface PipelineStatus {
  collections: Record<string, number>;
  freshness: { collection: string; asset_class: string; last_date: string; symbols: number }[];
  kafka: {
    topic: string;
    group: string;
    lag: number | null;
    partitions: Record<string, number>;
    error: string | null;
  };
}

// ---------- endpoints ----------

export interface ReadyStatus {
  status: "ok" | "error";
  mongo: string;
}

export const getReady = () => getJson<ReadyStatus>("/health/ready");
export const getMarketSummary = () => getJson<MarketSummary>("/market/summary");
export const getSeries = (symbol: string, period: Period) =>
  getJson<Series>(`/market/series/${encodeURIComponent(symbol)}${qs({ period })}`);
export const getPipelineRuns = (limit = 30) =>
  getJson<PipelineRun[]>(`/pipeline/runs${qs({ limit: String(limit) })}`);
export const getPipelineRun = (runId: string) =>
  getJson<PipelineRunDetail>(`/pipeline/runs/${encodeURIComponent(runId)}`);
export const getPipelineStatus = () => getJson<PipelineStatus>("/pipeline/status");

// ---------- instruments & backtest ----------

export interface Instrument {
  symbol: string;
  name: string;
  kind: "asset" | "benchmark" | "fx";
  asset_class: string;
  sector: string | null;
  currency: string;
  first_date: string | null;
  last_date: string | null;
}

export const getInstruments = (kind?: string) =>
  getJson<Instrument[]>(`/instruments${qs({ kind })}`);

export interface YearReturn {
  year: number;
  value: number;
  partial: boolean;
}

export interface BacktestMetrics {
  final_value: number;
  total_contributions: number;
  total_return: number;
  cagr: number | null;
  volatility: number | null;
  max_drawdown: number;
  max_drawdown_peak: string | null;
  max_drawdown_trough: string | null;
  max_drawdown_recovery: string | null;
  sharpe: number | null;
  sortino: number | null;
  best_year: YearReturn | null;
  worst_year: YearReturn | null;
  correlation_benchmark: number | null;
}

export interface AssetSeries {
  symbol: string;
  values: number[];
}

export interface BacktestSeries {
  key: string;
  name: string;
  kind: "portfolio" | "benchmark";
  weights: {
    symbol: string;
    name: string;
    asset_class: string;
    sector: string | null;
    weight: number;
  }[];
  values: number[];
  drawdown: number[];
  metrics: BacktestMetrics;
  annual: YearReturn[];
  monthly: { year: number; month: number; value: number }[];
  holdings: AssetSeries[];
}

export interface BacktestResult {
  data_as_of: string;
  requested_start: string;
  start: string;
  end: string;
  truncated: boolean;
  late_assets: { symbol: string; name: string; first_date: string | null }[];
  rebalance: "none" | "monthly" | "quarterly" | "annual";
  risk_free: number;
  dates: string[];
  series: BacktestSeries[];
  prices: AssetSeries[];
  filled: AssetSeries[];
  cached: boolean;
}

export async function postBacktest(body: unknown): Promise<BacktestResult> {
  const resp = await fetch(`${BASE}/backtest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    const detail = data?.detail;
    const msg = Array.isArray(detail)
      ? detail.map((d: { msg: string }) => d.msg.replace(/^Value error, /, "")).join("; ")
      : (detail ?? `HTTP ${resp.status}`);
    throw new ApiError(resp.status, msg);
  }
  return data as BacktestResult;
}
