// Pure performance and risk math. Mirrors the conventions in AGENTS.md §8:
// monthly returns are the risk basis, CAGR uses calendar days, and the
// risk-free rate is constant and user supplied.

export interface MonthlyReturn {
  key: string;
  year: number;
  month: number;
  ret: number;
}

export interface AnnualReturn {
  year: number;
  ret: number;
  months: MonthlyReturn[];
}

export interface YearReturn {
  year: number;
  ret: number;
}

export interface RiskMetrics {
  totalReturn: number;
  cagr: number;
  volatility: number | null;
  maxDrawdown: number;
  sharpe: number | null;
  sortino: number | null;
  bestYear: YearReturn | null;
  worstYear: YearReturn | null;
  correlation: number | null;
  months: number;
  positiveMonths: number;
}

export interface DatedPoint {
  date: string;
  value: number;
}

const DAY_MS = 86_400_000;

export function monthKey(date: string): string {
  return date.slice(0, 7);
}

export function monthOf(key: string): number {
  return Number(key.slice(5, 7));
}

export function monthlyReturns(dates: string[], index: number[]): MonthlyReturn[] {
  if (dates.length < 2 || index.length !== dates.length) return [];
  const result: MonthlyReturn[] = [];
  let groupKey = monthKey(dates[0]);
  let previous = index[0];
  for (let i = 0; i < dates.length; i += 1) {
    const key = monthKey(dates[i]);
    if (key !== groupKey) {
      const previousKey = groupKey;
      const end = index[i - 1];
      result.push({
        key: previousKey,
        year: Number(previousKey.slice(0, 4)),
        month: monthOf(previousKey),
        ret: previous ? end / previous - 1 : 0,
      });
      previous = end;
      groupKey = key;
    }
  }
  const finalEnd = index[index.length - 1];
  result.push({
    key: groupKey,
    year: Number(groupKey.slice(0, 4)),
    month: monthOf(groupKey),
    ret: previous ? finalEnd / previous - 1 : 0,
  });
  return result;
}

export function annualReturns(monthly: MonthlyReturn[]): AnnualReturn[] {
  const byYear = new Map<number, MonthlyReturn[]>();
  for (const item of monthly) {
    const list = byYear.get(item.year) ?? [];
    list.push(item);
    byYear.set(item.year, list);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, months]) => {
      const ret = months.reduce((value, item) => value * (1 + item.ret), 1) - 1;
      return { year, ret, months };
    });
}

export function maxDrawdown(values: number[]): number {
  if (values.length === 0) return 0;
  let peak = values[0];
  let worst = 0;
  for (const value of values) {
    if (value > peak) peak = value;
    if (peak > 0) worst = Math.min(worst, value / peak - 1);
  }
  return worst;
}

export function drawdownSeries(dates: string[], values: number[]): DatedPoint[] {
  let peak = values[0] ?? 0;
  return values.map((value, i) => {
    if (value > peak) peak = value;
    return { date: dates[i], value: peak > 0 ? value / peak - 1 : 0 };
  });
}

export function dailyReturns(values: number[]): number[] {
  const result: number[] = [];
  for (let i = 1; i < values.length; i += 1) {
    result.push(values[i - 1] ? values[i] / values[i - 1] - 1 : 0);
  }
  return result;
}

export function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function sampleStd(values: number[]): number | null {
  if (values.length < 2) return null;
  const average = mean(values);
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function correlation(a: number[], b: number[]): number | null {
  const length = Math.min(a.length, b.length);
  if (length < 2) return null;
  const left = a.slice(0, length);
  const right = b.slice(0, length);
  const meanLeft = mean(left);
  const meanRight = mean(right);
  let covariance = 0;
  let varianceLeft = 0;
  let varianceRight = 0;
  for (let i = 0; i < length; i += 1) {
    const dl = left[i] - meanLeft;
    const dr = right[i] - meanRight;
    covariance += dl * dr;
    varianceLeft += dl * dl;
    varianceRight += dr * dr;
  }
  if (varianceLeft === 0 || varianceRight === 0) return null;
  return covariance / Math.sqrt(varianceLeft * varianceRight);
}

export function alignMonthly(
  left: MonthlyReturn[],
  right: MonthlyReturn[],
): { left: number[]; right: number[] } {
  const rightMap = new Map(right.map((item) => [item.key, item.ret]));
  const leftValues: number[] = [];
  const rightValues: number[] = [];
  for (const item of left) {
    const match = rightMap.get(item.key);
    if (match !== undefined) {
      leftValues.push(item.ret);
      rightValues.push(match);
    }
  }
  return { left: leftValues, right: rightValues };
}

export function calendarYears(start: string, end: string): number {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;
  return (endMs - startMs) / DAY_MS / 365.25;
}

export function computeMetrics(
  dates: string[],
  index: number[],
  riskFreeAnnual: number,
  benchmarkMonthly?: MonthlyReturn[],
): RiskMetrics {
  if (dates.length < 2 || index.length < 2) {
    return {
      totalReturn: 0,
      cagr: 0,
      volatility: null,
      maxDrawdown: 0,
      sharpe: null,
      sortino: null,
      bestYear: null,
      worstYear: null,
      correlation: null,
      months: 0,
      positiveMonths: 0,
    };
  }

  const monthly = monthlyReturns(dates, index);
  const years = annualReturns(monthly);
  const rfMonthly = (1 + riskFreeAnnual) ** (1 / 12) - 1;
  const excess = monthly.map((item) => item.ret - rfMonthly);
  const std = sampleStd(excess);
  const meanExcess = mean(excess);
  const downside = Math.sqrt(mean(excess.map((value) => Math.min(value, 0) ** 2)));
  const totalReturn = index[index.length - 1] / index[0] - 1;
  const yearsElapsed = calendarYears(dates[0], dates[dates.length - 1]);
  const cagr =
    yearsElapsed > 0 ? (index[index.length - 1] / index[0]) ** (1 / yearsElapsed) - 1 : 0;
  const best = years.reduce<YearReturn | null>(
    (winner, item) =>
      !winner || item.ret > winner.ret ? { year: item.year, ret: item.ret } : winner,
    null,
  );
  const worst = years.reduce<YearReturn | null>(
    (winner, item) =>
      !winner || item.ret < winner.ret ? { year: item.year, ret: item.ret } : winner,
    null,
  );

  let correlationValue: number | null = null;
  if (benchmarkMonthly?.length) {
    const aligned = alignMonthly(monthly, benchmarkMonthly);
    correlationValue = correlation(aligned.left, aligned.right);
  }

  return {
    totalReturn,
    cagr,
    volatility: std !== null ? std * Math.sqrt(12) : null,
    maxDrawdown: maxDrawdown(index),
    sharpe: std !== null && std > 0 ? (meanExcess / std) * Math.sqrt(12) : null,
    sortino: downside > 0 ? (meanExcess / downside) * Math.sqrt(12) : null,
    bestYear: best,
    worstYear: worst,
    correlation: correlationValue,
    months: monthly.length,
    positiveMonths: monthly.filter((item) => item.ret > 0).length,
  };
}

export function rollingReturn(dates: string[], index: number[], windowYears: number): DatedPoint[] {
  const windowDays = Math.max(2, Math.round(252 * windowYears));
  const result: DatedPoint[] = [];
  for (let i = windowDays; i < dates.length; i += 1) {
    const start = index[i - windowDays];
    if (start > 0) {
      result.push({
        date: dates[i],
        value: (index[i] / start) ** (1 / windowYears) - 1,
      });
    }
  }
  return result;
}

export function rollingVolatility(
  dates: string[],
  index: number[],
  windowYears: number,
): DatedPoint[] {
  const windowDays = Math.max(3, Math.round(252 * windowYears));
  const returns = dailyReturns(index);
  const result: DatedPoint[] = [];
  for (let i = windowDays; i < dates.length; i += 1) {
    const window = returns.slice(i - windowDays, i);
    const std = sampleStd(window);
    if (std !== null) {
      result.push({ date: dates[i], value: std * Math.sqrt(252) });
    }
  }
  return result;
}

export function compound(returns: number[]): number {
  return returns.reduce((value, item) => value * (1 + item), 1) - 1;
}

export function periodReturn(values: number[]): number {
  if (values.length < 2 || !values[0]) return 0;
  return values[values.length - 1] / values[0] - 1;
}
