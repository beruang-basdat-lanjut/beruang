import type { PriceHistory } from "../types/market";
import {
  dailyReturns,
  drawdownSeries,
  maxDrawdown,
  periodReturn,
  sampleStd,
  type DatedPoint,
} from "./analytics";

export interface PricePoint {
  date: string;
  value: number;
  volume: number | null;
}

export function symbolPoints(history: PriceHistory, symbol: string, native = false): PricePoint[] {
  const raw = history.series[symbol];
  if (!raw) return [];
  const source = native && raw.native ? raw.native : raw.adj;
  const result: PricePoint[] = [];
  for (let i = 0; i < history.calendar.length; i += 1) {
    const value = source[i];
    if (value === null || value === undefined) continue;
    const volume = raw.vol[i];
    result.push({
      date: history.calendar[i],
      value,
      volume: volume ?? null,
    });
  }
  return result;
}

export function subtractMonths(iso: string, months: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

export function pointsSince(points: PricePoint[], months: number | null): PricePoint[] {
  if (months === null || points.length === 0) return points;
  const cutoff = subtractMonths(points[points.length - 1].date, months);
  return points.filter((point) => point.date >= cutoff);
}

export interface PriceStats {
  periodReturn: number;
  annualisedVolatility: number | null;
  maxDrawdown: number;
  high: number;
  low: number;
  latestChange: number;
  drawdown: DatedPoint[];
}

export function priceStats(points: PricePoint[]): PriceStats {
  const values = points.map((point) => point.value);
  const returns = dailyReturns(values);
  const std = sampleStd(returns);
  const latest = values[values.length - 1] ?? 0;
  const previous = values[values.length - 2] ?? latest;
  return {
    periodReturn: periodReturn(values),
    annualisedVolatility: std !== null ? std * Math.sqrt(252) : null,
    maxDrawdown: maxDrawdown(values),
    high: values.length ? Math.max(...values) : 0,
    low: values.length ? Math.min(...values) : 0,
    latestChange: previous ? latest / previous - 1 : 0,
    drawdown: drawdownSeries(
      points.map((point) => point.date),
      values,
    ),
  };
}

export interface AlignedPair {
  dates: string[];
  left: number[];
  right: number[];
}

export function alignedPair(
  history: PriceHistory,
  leftSymbol: string,
  rightSymbol: string,
): AlignedPair {
  const left = history.series[leftSymbol]?.adj;
  const right = history.series[rightSymbol]?.adj;
  if (!left || !right) return { dates: [], left: [], right: [] };
  const dates: string[] = [];
  const leftValues: number[] = [];
  const rightValues: number[] = [];
  for (let i = 0; i < history.calendar.length; i += 1) {
    const a = left[i];
    const b = right[i];
    if (a === null || a === undefined || b === null || b === undefined) continue;
    dates.push(history.calendar[i]);
    leftValues.push(a);
    rightValues.push(b);
  }
  return { dates, left: leftValues, right: rightValues };
}

export function slicePairSince(pair: AlignedPair, months: number | null): AlignedPair {
  if (months === null || pair.dates.length === 0) return pair;
  const cutoff = subtractMonths(pair.dates[pair.dates.length - 1], months);
  const start = pair.dates.findIndex((date) => date >= cutoff);
  if (start <= 0) return pair;
  return {
    dates: pair.dates.slice(start),
    left: pair.left.slice(start),
    right: pair.right.slice(start),
  };
}
