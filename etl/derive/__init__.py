"""Derived, cached data (AGENTS.md section 4, step 'derive').

`build_market_summary` is pure: it takes recent daily rows and returns the document stored in
`market_summary` for the "Pasar hari ini" page.
"""

from typing import Any

import pandas as pd

# Columns expected in `rows`: symbol, date (YYYY-MM-DD), close, volume, close_native.
# Columns expected in `instruments`: symbol, name, kind, asset_class, sector, currency.


def _last_two(rows: pd.DataFrame) -> pd.DataFrame:
    """Per symbol: latest row plus previous close and daily change (raw close, not adjusted)."""
    rows = rows.sort_values(["symbol", "date"])
    rows = rows.assign(prev_close=rows.groupby("symbol")["close"].shift(1))
    last = rows.groupby("symbol").tail(1).copy()
    last["change_pct"] = last["close"] / last["prev_close"] - 1
    return last


def _records(df: pd.DataFrame, cols: list[str]) -> list[dict[str, Any]]:
    out = df[cols].astype(object).where(df[cols].notna(), None)
    return out.to_dict("records")


def build_market_summary(rows: pd.DataFrame, instruments: pd.DataFrame) -> dict[str, Any] | None:
    """Summary as of the latest stock trading date. None when there are no stock rows."""
    meta = instruments[["symbol", "name", "kind", "asset_class", "sector", "currency"]].rename(
        columns={"currency": "native_currency"}
    )
    last = _last_two(rows).merge(meta, on="symbol")
    stocks = last[last["asset_class"] == "stock"]
    if stocks.empty:
        return None
    as_of = stocks["date"].max()

    stocks = stocks.assign(stale=stocks["date"] != as_of)
    fresh = stocks[~stocks["stale"] & stocks["change_pct"].notna()]

    sectors = (
        fresh.groupby("sector")
        .agg(
            avg_change_pct=("change_pct", "mean"),
            count=("symbol", "size"),
            advancers=("change_pct", lambda s: int((s > 0).sum())),
            decliners=("change_pct", lambda s: int((s < 0).sum())),
        )
        .reset_index()
        .sort_values("avg_change_pct", ascending=False)
    )

    bench = last[(last["kind"] == "benchmark") & (last["date"] <= as_of)]
    # Crypto trades every day: show its latest close up to now, with its own date.
    others = last[last["asset_class"].isin(["crypto", "commodity"])].sort_values(
        ["asset_class", "symbol"]
    )

    stock_cols = ["symbol", "name", "sector", "date", "close", "prev_close", "change_pct"]
    return {
        "date": as_of,
        "benchmarks": _records(
            bench, ["symbol", "name", "date", "close", "prev_close", "change_pct"]
        ),
        "stocks": _records(stocks.sort_values("symbol"), [*stock_cols, "volume", "stale"]),
        "sectors": _records(
            sectors, ["sector", "avg_change_pct", "count", "advancers", "decliners"]
        ),
        "others": _records(
            others,
            [
                "symbol",
                "name",
                "asset_class",
                "date",
                "close",
                "prev_close",
                "change_pct",
                "close_native",
                "native_currency",
            ],
        ),
        "breadth": {
            "advancers": int((fresh["change_pct"] > 0).sum()),
            "decliners": int((fresh["change_pct"] < 0).sum()),
            "unchanged": int((fresh["change_pct"] == 0).sum()),
        },
    }
