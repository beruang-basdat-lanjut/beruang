// Loads real market data from the backend API and shapes it the way the UI
// consumes it: one instruments snapshot plus full daily history per symbol.
//
// /market/series/{symbol}?period=MAX returns adjusted close (IDR), raw close,
// volume, and the native (USD) price, so everything the ETL stores per day is
// available without a bulk endpoint.

import { getInstruments, getSeries } from "../api/client";
import { maxDrawdown, sampleStd } from "../lib/analytics";
import type {
  Instrument,
  InstrumentStats,
  LatestQuote,
  MarketSnapshot,
  PriceHistory,
  PriceHistorySeries,
} from "../types/market";

interface RawSeries {
  dates: string[];
  close: number[];
  adj: number[];
  vol: (number | null)[];
  native: (number | null)[] | null;
}

export interface MarketData {
  market: MarketSnapshot;
  prices: PriceHistory;
}

const yearsAgo = (iso: string, years: number): string => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return date.toISOString().slice(0, 10);
};

/** Value at the last date on or before `target` (null when the asset is younger). */
function valueOnOrBefore(dates: string[], values: number[], target: string): number | null {
  let best: number | null = null;
  for (let i = 0; i < dates.length; i += 1) {
    if (dates[i] > target) break;
    if (values[i] > 0) best = values[i];
  }
  return best;
}

function computeStats(dates: string[], adj: number[]): InstrumentStats {
  const last = dates[dates.length - 1] ?? "";
  const stat = (years: number): number | null => {
    const reference = valueOnOrBefore(dates, adj, yearsAgo(last, years));
    if (reference === null || reference <= 0) return null;
    return (adj[adj.length - 1] / reference - 1) * 100;
  };
  const windowFrom = (years: number): number[] => {
    const start = dates.findIndex((date) => date >= yearsAgo(last, years));
    return start <= 0 ? adj : adj.slice(start);
  };
  const yearWindow = windowFrom(1);
  const returns: number[] = [];
  for (let i = 1; i < yearWindow.length; i += 1) {
    if (yearWindow[i - 1] > 0) returns.push(yearWindow[i] / yearWindow[i - 1] - 1);
  }
  const std = sampleStd(returns);
  const drawdownWindow = windowFrom(3);
  return {
    return_1y: stat(1),
    return_3y: stat(3),
    return_5y: stat(5),
    volatility_1y: std !== null ? std * Math.sqrt(252) * 100 : null,
    max_drawdown_3y: drawdownWindow.length > 2 ? maxDrawdown(drawdownWindow) * 100 : null,
  };
}

async function loadMarketData(): Promise<MarketData> {
  const instruments = await getInstruments();
  const relevant = instruments.filter(
    (instrument) => instrument.kind === "asset" || instrument.kind === "benchmark",
  );
  if (!relevant.length) {
    throw new Error("Daftar instrumen kosong. Jalankan pipeline ETL terlebih dahulu.");
  }

  const settled = await Promise.allSettled(
    relevant.map((instrument) => getSeries(instrument.symbol, "MAX")),
  );
  const failed = settled.filter((item) => item.status === "rejected");
  if (failed.length) {
    throw new Error("Sebagian riwayat harga tidak dapat dimuat dari API.");
  }

  const raw = new Map<string, RawSeries>();
  settled.forEach((item, index) => {
    if (item.status !== "fulfilled") return;
    const symbol = relevant[index].symbol;
    const dates: string[] = [];
    const close: number[] = [];
    const adj: number[] = [];
    const vol: (number | null)[] = [];
    let native: (number | null)[] | null = null;
    for (const point of item.value.points) {
      dates.push(point.date);
      close.push(point.close);
      adj.push(point.adj_close ?? point.close);
      vol.push(point.volume ?? null);
      if (point.close_native !== null && point.close_native !== undefined) {
        native ??= [];
      }
      if (native) native.push(point.close_native ?? null);
    }
    raw.set(symbol, { dates, close, adj, vol, native });
  });

  const union = [...new Set([...raw.values()].flatMap((series) => series.dates))].sort();
  const idxDates = raw.get("JKSE")?.dates ?? [];
  if (!idxDates.length) {
    throw new Error("Riwayat IHSG tidak tersedia. Jalankan pipeline ETL terlebih dahulu.");
  }

  const indexOfDay = new Map(union.map((date, index) => [date, index]));
  const history: Record<string, PriceHistorySeries> = {};
  const enriched: Instrument[] = [];
  for (const instrument of relevant) {
    const series = raw.get(instrument.symbol);
    if (!series) continue;

    const adj: (number | null)[] = new Array(union.length).fill(null);
    const vol: (number | null)[] = new Array(union.length).fill(null);
    const native: (number | null)[] | undefined = series.native
      ? new Array(union.length).fill(null)
      : undefined;
    for (let i = 0; i < series.dates.length; i += 1) {
      const index = indexOfDay.get(series.dates[i]) ?? -1;
      if (index < 0) continue;
      adj[index] = series.adj[i];
      vol[index] = series.vol[i];
      if (native) native[index] = series.native?.[i] ?? null;
    }
    history[instrument.symbol] = { adj, vol, ...(native ? { native } : {}) };

    const last = series.dates.length - 1;
    const prev = Math.max(0, last - 1);
    const latest: LatestQuote = {
      date: series.dates[last],
      close_idr: series.close[last],
      adj_close_idr: series.adj[last],
      close_native:
        series.native && instrument.currency === "USD" ? (series.native[last] ?? null) : null,
      change_pct: series.adj[prev] > 0 ? (series.adj[last] / series.adj[prev] - 1) * 100 : 0,
      volume: Math.round(series.vol[last] ?? 0),
    };
    const firstDate = instrument.first_date ?? series.dates[0];
    const lastDate = instrument.last_date ?? series.dates[last];
    enriched.push({
      ...instrument,
      asset_class: instrument.asset_class as Instrument["asset_class"],
      currency: instrument.currency as Instrument["currency"],
      first_date: firstDate,
      last_date: lastDate,
      latest,
      stats: computeStats(series.dates, series.adj),
    });
  }

  const market: MarketSnapshot = {
    as_of: idxDates[idxDates.length - 1],
    generated_at: new Date().toISOString(),
    source: "Yahoo Finance EOD via API backend",
    instruments: enriched,
  };
  const prices: PriceHistory = {
    as_of: market.as_of,
    calendar: union,
    idx_calendar: idxDates,
    series: history,
  };
  return { market, prices };
}

let cache: { promise: Promise<MarketData> } | null = null;

export function loadMarketDataOnce(): Promise<MarketData> {
  cache ??= {
    promise: loadMarketData().catch((error: unknown) => {
      cache = null;
      throw error;
    }),
  };
  return cache.promise;
}

export function resetMarketDataCache(): void {
  cache = null;
}
