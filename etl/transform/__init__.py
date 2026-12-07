"""Transform raw EOD rows into clean, validated rows priced in IDR (AGENTS.md section 5).

Pure functions only: no I/O, so everything here is unit-tested.
"""

from datetime import date

import pandas as pd

from etl.validate import PRICE_COLUMNS, Issue, non_positive_mask, spike_mask

CLEAN_COLUMNS = [
    "kind",
    "symbol",
    "date",
    "asset_class",
    "sector",
    "source",
    "open",
    "high",
    "low",
    "close",
    "adj_close",
    "volume",
    "currency",
    "native_currency",
    "close_native",
    "adj_close_native",
    "is_filled",
    "is_outlier",
]

# How many calendar days before `start` the extract step should also fetch, so USD assets on
# the first days of a window still find a USD/IDR rate and spike detection has a previous price.
LOOKBACK_DAYS = 7


def transform(
    raw: pd.DataFrame,
    instruments: pd.DataFrame,
    start: date | None = None,
) -> tuple[pd.DataFrame, list[Issue]]:
    """Clean `raw` rows. Rows before `start` are used as lookback only and then dropped."""
    issues: list[Issue] = []
    df = raw.copy()

    # 1. Map source tickers to internal symbols.
    meta = instruments.rename(columns={"source_ticker": "ticker", "currency": "native_currency"})
    known = set(meta["ticker"])
    for ticker in sorted(set(df["ticker"]) - known):
        issues.append(Issue("unknown_ticker", None, None, f"dropped rows for {ticker}"))
    df = df[df["ticker"].isin(known)]
    df = df.merge(
        meta[["ticker", "symbol", "kind", "asset_class", "sector", "native_currency", "source"]],
        on="ticker",
    )

    # 2. Types; rows without a close are not trading days (Yahoo pads multi-ticker frames).
    for col in [*PRICE_COLUMNS, "volume"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    df = df.dropna(subset=["close"])
    df["adj_close"] = df["adj_close"].fillna(df["close"])
    df["date"] = pd.to_datetime(df["date"]).dt.strftime("%Y-%m-%d")

    # 3. Duplicates: keep the last occurrence.
    dup = df.duplicated(subset=["symbol", "date"], keep="last")
    for row in df[dup].itertuples():
        issues.append(Issue("duplicate", row.symbol, row.date, "kept last occurrence"))
    df = df[~dup]

    # 4. Non-positive prices are dropped.
    bad = non_positive_mask(df)
    for row in df[bad].itertuples():
        issues.append(Issue("non_positive_price", row.symbol, row.date, "row dropped"))
    df = df[~bad]

    df = df.sort_values(["symbol", "date"]).reset_index(drop=True)

    # 5. Spikes are flagged, not dropped.
    df["is_outlier"] = spike_mask(df)
    for row in df[df["is_outlier"]].itertuples():
        issues.append(Issue("spike", row.symbol, row.date, "unusual daily move, flagged"))

    # 6. Convert USD assets to IDR with the latest USD/IDR rate on or before that date.
    df["close_native"] = df["close"]
    df["adj_close_native"] = df["adj_close"]
    df, fx_issues = _convert_to_idr(df)
    issues.extend(fx_issues)

    df["currency"] = "IDR"
    df["is_filled"] = False

    if start is not None:
        # Lookback rows only feed FX/spike checks; they and their issues belong to another window.
        df = df[df["date"] >= start.isoformat()]
        issues = [i for i in issues if i.date is None or i.date >= start.isoformat()]

    df = df.sort_values(["kind", "symbol", "date"]).reset_index(drop=True)
    return df[CLEAN_COLUMNS], issues


def _convert_to_idr(df: pd.DataFrame) -> tuple[pd.DataFrame, list[Issue]]:
    issues: list[Issue] = []
    is_usd = (df["native_currency"] == "USD") & (df["kind"] != "fx")
    if not is_usd.any():
        return df, issues

    rates = (
        df.loc[df["kind"] == "fx", ["date", "close"]]
        .rename(columns={"close": "rate"})
        .assign(_d=lambda x: pd.to_datetime(x["date"]))
        .sort_values("_d")[["_d", "rate"]]
    )
    usd = df[is_usd].assign(_d=lambda x: pd.to_datetime(x["date"])).sort_values("_d")
    usd = pd.merge_asof(usd, rates, on="_d", direction="backward")

    missing = usd["rate"].isna()
    for row in usd[missing].itertuples():
        issues.append(Issue("no_fx_rate", row.symbol, row.date, "row dropped"))
    usd = usd[~missing]
    for col in PRICE_COLUMNS:
        usd[col] = usd[col] * usd["rate"]
    usd = usd.drop(columns=["_d", "rate"])

    return pd.concat([df[~is_usd], usd], ignore_index=True), issues
