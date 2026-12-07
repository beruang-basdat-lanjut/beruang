import { describe, expect, it } from "vitest";
import { DEFAULT_FORM, decodeForm, encodeForm, formErrors, toRequest } from "./backtestUrl";

const FORM = {
  ...DEFAULT_FORM,
  end: "2026-11-30",
  contribution: 1_000_000,
  contributionFreq: "quarterly" as const,
  portfolios: [
    {
      name: "Saham + Emas",
      holdings: [
        { symbol: "BBCA.JK", weight: 60 },
        { symbol: "GOLD", weight: 40 },
      ],
    },
    { name: "Kripto", holdings: [{ symbol: "BTC", weight: 100 }] },
  ],
};

describe("backtest URL state", () => {
  it("round-trips through the query string", () => {
    expect(decodeForm(encodeForm(FORM))).toEqual(FORM);
  });

  it("returns null without portfolios and sanitises bad values", () => {
    expect(decodeForm("start=2015-01-01")).toBeNull();
    const f = decodeForm("start=nope&rebal=weekly&rf=abc&p=X~GOLD:100");
    expect(f?.start).toBe(DEFAULT_FORM.start);
    expect(f?.rebalance).toBe(DEFAULT_FORM.rebalance);
    expect(f?.riskFreePct).toBe(DEFAULT_FORM.riskFreePct);
  });

  it("builds the API request", () => {
    const r = toRequest(FORM);
    expect(r.risk_free).toBeCloseTo(0.05);
    expect(r.contribution).toEqual({ amount: 1_000_000, frequency: "quarterly" });
    expect(toRequest({ ...FORM, contribution: 0 }).contribution).toBeNull();
  });

  it("validates weights and duplicates", () => {
    expect(formErrors(FORM)).toEqual([]);
    const bad = {
      ...FORM,
      portfolios: [
        {
          name: "A",
          holdings: [
            { symbol: "GOLD", weight: 50 },
            { symbol: "GOLD", weight: 40 },
          ],
        },
      ],
    };
    const errs = formErrors(bad);
    expect(errs.some((e) => e.includes("dua kali"))).toBe(true);
    expect(errs.some((e) => e.includes("harus 100%"))).toBe(true);
  });
});
