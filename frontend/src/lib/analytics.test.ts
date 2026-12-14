import { describe, expect, it } from "vitest";

import {
  annualReturns,
  calendarYears,
  computeMetrics,
  correlation,
  maxDrawdown,
  monthlyReturns,
  rollingReturn,
} from "./analytics";

describe("performance math", () => {
  it("finds the deepest peak-to-trough drawdown", () => {
    expect(maxDrawdown([100, 120, 90, 110])).toBeCloseTo(-0.25, 10);
  });

  it("builds monthly returns from a daily index", () => {
    const result = monthlyReturns(["2024-01-31", "2024-02-29", "2024-03-31"], [100, 110, 99]);
    expect(result.map((item) => item.key)).toEqual(["2024-01", "2024-02", "2024-03"]);
    expect(result[0].ret).toBe(0);
    expect(result[1].ret).toBeCloseTo(0.1, 10);
    expect(result[2].ret).toBeCloseTo(-0.1, 10);
  });

  it("compounds monthly returns into annual returns", () => {
    const annual = annualReturns([
      { key: "2024-01", year: 2024, month: 1, ret: 0.1 },
      { key: "2024-02", year: 2024, month: 2, ret: -0.05 },
      { key: "2023-12", year: 2023, month: 12, ret: 0.2 },
    ]);
    expect(annual.map((item) => item.year)).toEqual([2023, 2024]);
    expect(annual[1].ret).toBeCloseTo(0.045, 10);
  });

  it("computes total return, drawdown, and risk metrics", () => {
    const metrics = computeMetrics(
      ["2024-01-31", "2024-02-29", "2024-03-31", "2024-04-30"],
      [100, 110, 99, 121],
      0,
    );
    expect(metrics.totalReturn).toBeCloseTo(0.21, 10);
    expect(metrics.maxDrawdown).toBeCloseTo(-0.1, 10);
    expect(metrics.months).toBe(4);
    expect(metrics.volatility).not.toBeNull();
    expect(metrics.sharpe).not.toBeNull();
    expect(metrics.bestYear?.year).toBe(2024);
  });

  it("correlates two aligned series", () => {
    expect(correlation([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1, 10);
    expect(correlation([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1, 10);
  });

  it("uses calendar days for CAGR", () => {
    expect(calendarYears("2024-01-01", "2025-01-01")).toBeCloseTo(366 / 365.25, 10);
  });

  it("computes rolling annualised returns", () => {
    const start = Date.parse("2024-01-01T00:00:00Z");
    const dates = Array.from({ length: 260 }, (_, index) =>
      new Date(start + index * 86_400_000).toISOString().slice(0, 10),
    );
    const index = dates.map((_, i) => 100 * 1.001 ** i);
    const points = rollingReturn(dates, index, 1);
    expect(points).toHaveLength(8);
    expect(points[0].value).toBeCloseTo(1.001 ** 252 - 1, 8);
  });
});
