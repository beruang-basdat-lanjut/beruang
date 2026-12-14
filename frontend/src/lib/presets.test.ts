import { describe, expect, it } from "vitest";

import type { Instrument, MarketSnapshot } from "../types/market";
import { parseSimulatorQuery, serializeSimulatorQuery, defaultSimulatorState } from "./presets";

function instrument(
  symbol: string,
  assetClass: Instrument["asset_class"],
  name: string,
): Instrument {
  return {
    symbol,
    name,
    kind: "asset",
    asset_class: assetClass,
    sector: assetClass === "stock" ? "Keuangan" : null,
    currency: assetClass === "stock" ? "IDR" : "USD",
    first_date: "2015-01-02",
    last_date: "2026-11-30",
    latest: {
      date: "2026-11-30",
      close_idr: 1000,
      adj_close_idr: 1000,
      close_native: 1,
      change_pct: 0,
      volume: 10,
    },
    stats: {
      return_1y: 0,
      return_3y: 0,
      return_5y: 0,
      volatility_1y: 0,
      max_drawdown_3y: 0,
    },
  };
}

const market: MarketSnapshot = {
  as_of: "2026-11-30",
  generated_at: "2026-11-30T00:00:00Z",
  source: "test",
  instruments: [
    instrument("BBCA.JK", "stock", "Bank Central Asia"),
    instrument("GOLD", "commodity", "Emas"),
    instrument("BTC", "crypto", "Bitcoin"),
    { ...instrument("JKSE", "index", "IHSG"), kind: "benchmark" },
  ],
};

describe("simulator URL state", () => {
  it("parses a shared multi-portfolio URL", () => {
    const parsed = parseSimulatorQuery(
      new URLSearchParams(
        "cap=20000000&from=2020-01-02&to=2025-12-31&rebal=quarterly&rf=6&dca=500000&p=BBCA.JK%3A60%2CGOLD%3A40%7CBTC%3A100",
      ),
      market,
    );

    expect(parsed.state.initialCapital).toBe(20_000_000);
    expect(parsed.state.start).toBe("2020-01-02");
    expect(parsed.state.end).toBe("2025-12-31");
    expect(parsed.state.rebalance).toBe("quarterly");
    expect(parsed.state.riskFree).toBeCloseTo(0.06, 8);
    expect(parsed.state.contribution).toBe(500_000);
    expect(parsed.state.portfolios.map((portfolio) => portfolio.id)).toEqual(["A", "B"]);
    expect(parsed.state.portfolios[0].allocations).toEqual([
      { symbol: "BBCA.JK", weight: 60 },
      { symbol: "GOLD", weight: 40 },
    ]);
    expect(parsed.unknownSymbols).toEqual([]);
  });

  it("encodes and decodes the same parameters", () => {
    const state = parseSimulatorQuery(
      new URLSearchParams("cap=15000000&rebal=monthly&rf=4.5&dca=250000&p=BBCA.JK%3A100"),
      market,
    ).state;
    const encoded = serializeSimulatorQuery(state);
    const decoded = parseSimulatorQuery(new URLSearchParams(encoded), market).state;

    expect(decoded.initialCapital).toBe(state.initialCapital);
    expect(decoded.rebalance).toBe(state.rebalance);
    expect(decoded.riskFree).toBeCloseTo(state.riskFree, 8);
    expect(decoded.contribution).toBe(state.contribution);
    expect(decoded.portfolios[0].allocations).toEqual(state.portfolios[0].allocations);
  });

  it("drops unknown symbols and falls back to a preset", () => {
    const parsed = parseSimulatorQuery(
      new URLSearchParams("p=BBCA.JK%3A50%2CUNKNOWN%3A50"),
      market,
    );
    expect(parsed.state.portfolios[0].allocations).toEqual([{ symbol: "BBCA.JK", weight: 50 }]);
    expect(parsed.unknownSymbols).toContain("UNKNOWN");

    const preset = parseSimulatorQuery(new URLSearchParams("preset=kripto"), market);
    expect(preset.state.portfolios[0].allocations.map((item) => item.symbol)).toEqual([
      "BTC",
      "ETH",
      "SOL",
    ]);
  });

  it("builds defaults from the market date", () => {
    const defaults = defaultSimulatorState(market);
    expect(defaults.end).toBe(market.as_of);
    expect(defaults.portfolios[0].allocations.length).toBeGreaterThan(0);
  });
});
