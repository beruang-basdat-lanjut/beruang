"""Yahoo Finance extractor (yfinance)."""

import logging
from datetime import date, timedelta

import pandas as pd
import yfinance as yf

from etl.extract import RAW_COLUMNS

log = logging.getLogger(__name__)

_RENAME = {
    "Open": "open",
    "High": "high",
    "Low": "low",
    "Close": "close",
    "Adj Close": "adj_close",
    "Volume": "volume",
}


def fetch_yahoo(tickers: list[str], start: date, end: date) -> pd.DataFrame:
    # yfinance `end` is exclusive.
    data = yf.download(
        tickers,
        start=start.isoformat(),
        end=(end + timedelta(days=1)).isoformat(),
        auto_adjust=False,
        actions=False,
        group_by="ticker",
        progress=False,
        threads=True,
    )
    frames = []
    for ticker in tickers:
        if ticker not in data.columns.get_level_values(0):
            log.warning("no data returned for %s", ticker)
            continue
        part = data[ticker].rename(columns=_RENAME).dropna(how="all")
        if part.empty:
            continue
        part = part.reset_index().rename(columns={"Date": "date"})
        part["ticker"] = ticker
        frames.append(part)
    if not frames:
        return pd.DataFrame(columns=RAW_COLUMNS)
    out = pd.concat(frames, ignore_index=True)
    out["date"] = pd.to_datetime(out["date"]).dt.strftime("%Y-%m-%d")
    # Yahoo can append today's in-progress candle even when `end` is earlier.
    out = out[(out["date"] >= start.isoformat()) & (out["date"] <= end.isoformat())]
    for col in RAW_COLUMNS:
        if col not in out:
            out[col] = None
    return out[RAW_COLUMNS]
