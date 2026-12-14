import { describe, expect, it } from "vitest";

import type { BacktestResult } from "../api/client";
import {
  normalizeWeights,
  toBacktestRequest,
  toSimulationResult,
  type SimulationParams,
} from "./backtest";

function businessDays(startIso: string, count: number): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${startIso}T00:00:00Z`);
  while (dates.length < count) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

const DATES = businessDays("2024-01-02", 60);

/** Minimal backend response fixture for one portfolio + IHSG. */
function makeResponse(): BacktestResult {
  const value = DATES.map((_, i) => 10_000_000 + i * 10_000);
  const holdingsA = DATES.map((_, i) => 6_000_000 + i * 7_000);
  const holdingsB = DATES.map((_, i) => 4_000_000 + i * 3_000);
  return {
    data_as_of: DATES[DATES.length - 1],
    requested_start: DATES[0],
    start: DATES[0],
    end: DATES[DATES.length - 1],
    truncated: false,
    late_assets: [],
    rebalance: "annual",
    risk_free: 0.05,
    dates: DATES,
    cached: false,
    series: [
      {
        key: "p1",
        name: "Portofolio A",
        kind: "portfolio",
        weights: [
          { symbol: "AAA.JK", name: "Asset A", asset_class: "stock", sector: null, weight: 0.6 },
          { symbol: "BBB", name: "Asset B", asset_class: "crypto", sector: null, weight: 0.4 },
        ],
        values: value,
        drawdown: DATES.map(() => -0.01),
        metrics: {
          final_value: value[value.length - 1],
          total_contributions: 10_000_000,
          total_return: 0.0589,
          cagr: 0.55,
          volatility: 0.1,
          max_drawdown: -0.01,
          max_drawdown_peak: DATES[0],
          max_drawdown_trough: DATES[1],
          max_drawdown_recovery: DATES[2],
          sharpe: 1.5,
          sortino: 2,
          best_year: { year: 2024, value: 0.06, partial: true },
          worst_year: { year: 2024, value: 0.06, partial: true },
          correlation_benchmark: 0.8,
        },
        annual: [{ year: 2024, value: 0.06, partial: true }],
        monthly: [
          { year: 2024, month: 1, value: 0.02 },
          { year: 2024, month: 2, value: -0.01 },
          { year: 2024, month: 3, value: 0.05 },
        ],
        holdings: [
          { symbol: "AAA.JK", values: holdingsA },
          { symbol: "BBB", values: holdingsB },
        ],
      },
      {
        key: "benchmark",
        name: "IHSG",
        kind: "benchmark",
        weights: [],
        values: value,
        drawdown: DATES.map(() => -0.02),
        metrics: {
          final_value: value[value.length - 1],
          total_contributions: 10_000_000,
          total_return: 0.0589,
          cagr: 0.55,
          volatility: 0.09,
          max_drawdown: -0.02,
          max_drawdown_peak: null,
          max_drawdown_trough: null,
          max_drawdown_recovery: null,
          sharpe: 1.4,
          sortino: 1.9,
          best_year: null,
          worst_year: null,
          correlation_benchmark: null,
        },
        annual: [{ year: 2024, value: 0.06, partial: true }],
        monthly: [
          { year: 2024, month: 1, value: 0.02 },
          { year: 2024, month: 2, value: -0.01 },
          { year: 2024, month: 3, value: 0.05 },
        ],
        holdings: [],
      },
    ],
    prices: [
      { symbol: "AAA.JK", values: DATES.map((_, i) => 1000 + i) },
      { symbol: "BBB", values: DATES.map((_, i) => 500 + i * 2) },
    ],
    filled: [
      { symbol: "AAA.JK", values: DATES.map(() => 0) },
      { symbol: "BBB", values: DATES.map(() => 0) },
    ],
  };
}

const baseParams: SimulationParams = {
  initialCapital: 10_000_000,
  start: DATES[0],
  end: DATES[DATES.length - 1],
  rebalance: "yearly",
  contribution: 0,
  riskFree: 0.05,
  portfolios: [
    {
      id: "A",
      label: "Portofolio A",
      allocations: [
        { symbol: "AAA.JK", weight: 60 },
        { symbol: "BBB", weight: 40 },
      ],
    },
  ],
};

describe("request building", () => {
  it("maps the yearly label to the API's annual and keeps contributions monthly", () => {
    const request = toBacktestRequest({ ...baseParams, contribution: 500_000 });
    expect(request.rebalance).toBe("annual");
    expect(request.contribution).toEqual({ amount: 500_000, frequency: "monthly" });
    expect(request.risk_free).toBe(0.05);
    expect(request.portfolios[0].holdings).toEqual([
      { symbol: "AAA.JK", weight: 60 },
      { symbol: "BBB", weight: 40 },
    ]);
  });

  it("normalises weights that drift from 100%", () => {
    expect(
      normalizeWeights([
        { symbol: "A", weight: 50 },
        { symbol: "B", weight: 30 },
      ]),
    ).toEqual([
      { symbol: "A", weight: 62.5 },
      { symbol: "B", weight: 37.5 },
    ]);
    expect(
      normalizeWeights([
        { symbol: "A", weight: 40 },
        { symbol: "B", weight: 60 },
      ]),
    ).toEqual([
      { symbol: "A", weight: 40 },
      { symbol: "B", weight: 60 },
    ]);
    expect(normalizeWeights([{ symbol: "A", weight: 0 }])).toEqual([]);
  });
});

describe("response shaping", () => {
  it("maps portfolio and benchmark series into the results UI shape", () => {
    const result = toSimulationResult(makeResponse(), baseParams);
    expect(result.portfolios).toHaveLength(1);
    expect(result.portfolios[0].id).toBe("A");
    expect(result.benchmark.id).toBe("IHSG");
    expect(result.rebalance).toBe("yearly");

    const portfolio = result.portfolios[0];
    expect(portfolio.finalValue).toBe(10_590_000);
    expect(portfolio.invested).toBe(10_000_000);
    expect(portfolio.contributions).toBe(0);
    expect(portfolio.metrics.totalReturn).toBeCloseTo(0.0589);
    expect(portfolio.metrics.bestYear?.year).toBe(2024);
    expect(portfolio.metrics.months).toBe(3);
    expect(portfolio.metrics.positiveMonths).toBe(2);
    expect(portfolio.annual[0].months).toHaveLength(3);
    expect(portfolio.drawdown[0]).toEqual({ date: DATES[0], value: -0.01 });

    const weights = portfolio.finalAllocation.map((row) => row.weight);
    expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 8);
    expect(portfolio.finalAllocation[0].symbol).toBe("AAA.JK");
    const lastA = DATES.length - 1;
    expect(portfolio.finalAllocation[0].assetReturn).toBeCloseTo((1000 + lastA) / 1000 - 1, 8);
    expect(portfolio.initialAllocation[0].assetReturn).toBeNull();
    expect(portfolio.assetValues?.["AAA.JK"][0]).toBe(6_000_000);
    expect(result.benchmark.assetValues).toBeNull();
  });

  it("tracks invested capital with monthly contributions at month ends", () => {
    const result = toSimulationResult(makeResponse(), {
      ...baseParams,
      contribution: 100_000,
    });
    const invested = result.portfolios[0].investedSeries;
    expect(invested[0]).toBe(10_000_000);
    // Contributions land at month-end closes that are not the final day.
    const janEnd = DATES.indexOf("2024-01-31");
    expect(janEnd).toBeGreaterThan(0);
    expect(invested[janEnd]).toBe(10_100_000);
    const febEnd = DATES.findIndex((date) => date > "2024-02-28" && date.slice(5, 7) === "03");
    expect(invested[febEnd]).toBe(10_200_000);
    expect(invested[invested.length - 1]).toBe(10_200_000);
  });

  it("reports a late asset and an end date clamp", () => {
    const resp = makeResponse();
    resp.truncated = true;
    resp.late_assets = [{ symbol: "BBB", name: "Asset B", first_date: DATES[10] }];
    resp.start = DATES[10];
    const result = toSimulationResult(resp, { ...baseParams, end: "2099-12-31" });
    expect(result.startClamp?.symbols).toContain("BBB");
    expect(result.startClamp?.requested).toBe(DATES[0]);
    expect(result.endClamp?.actual).toBe(DATES[DATES.length - 1]);
    expect(result.weightNotices).toHaveLength(0);
  });

  it("lists weight notices for portfolios that do not sum to 100", () => {
    const result = toSimulationResult(makeResponse(), {
      ...baseParams,
      portfolios: [
        {
          id: "A",
          label: "Portofolio A",
          allocations: [{ symbol: "AAA.JK", weight: 90 }],
        },
      ],
    });
    expect(result.weightNotices[0]).toEqual({ portfolio: "Portofolio A", total: 90 });
  });
});
