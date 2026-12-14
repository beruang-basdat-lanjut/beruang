export type AssetClass = "stock" | "crypto" | "commodity";

export type InstrumentKind = "asset" | "benchmark" | "fx";

export interface LatestQuote {
  date: string;
  close_idr: number;
  adj_close_idr: number;
  close_native: number | null;
  change_pct: number;
  volume: number;
}

export interface InstrumentStats {
  return_1y: number | null;
  return_3y: number | null;
  return_5y: number | null;
  volatility_1y: number | null;
  max_drawdown_3y: number | null;
}

export interface Instrument {
  symbol: string;
  name: string;
  kind: InstrumentKind;
  asset_class: AssetClass | "index" | "fx";
  sector: string | null;
  currency: "IDR" | "USD";
  first_date: string;
  last_date: string;
  latest: LatestQuote;
  stats: InstrumentStats;
}

export interface SparkPoint {
  date: string;
  value: number;
}

/** Assembled in the browser from /instruments plus one series call per symbol. */
export interface MarketSnapshot {
  as_of: string;
  generated_at: string;
  source: string;
  instruments: Instrument[];
}

export interface PriceHistorySeries {
  adj: (number | null)[];
  vol: (number | null)[];
  native?: (number | null)[];
}

export interface PriceHistory {
  as_of: string;
  calendar: string[];
  idx_calendar: string[];
  series: Record<string, PriceHistorySeries>;
}

export const assetClassLabel: Record<AssetClass, string> = {
  stock: "Saham",
  crypto: "Kripto",
  commodity: "Komoditas",
};

export function instrumentClass(instrument: Instrument): AssetClass | null {
  if (
    instrument.asset_class === "stock" ||
    instrument.asset_class === "crypto" ||
    instrument.asset_class === "commodity"
  ) {
    return instrument.asset_class;
  }
  return null;
}

export function assetInstruments(market: MarketSnapshot): Instrument[] {
  return market.instruments.filter((instrument) => instrument.kind === "asset");
}

export function stockInstruments(market: MarketSnapshot): Instrument[] {
  return assetInstruments(market).filter((instrument) => instrument.asset_class === "stock");
}
