"""Extract step: download EOD data and store it untouched in the raw zone.

Raw format (shared by every source): CSV with columns
`date, ticker, open, high, low, close, adj_close, volume`.
"""

from datetime import date
from typing import Literal

import pandas as pd

RAW_COLUMNS = ["date", "ticker", "open", "high", "low", "close", "adj_close", "volume"]

Source = Literal["yahoo", "sample"]


def fetch(source: Source, tickers: list[str], start: date, end: date) -> pd.DataFrame:
    """Return raw rows for `tickers` in [start, end] (inclusive)."""
    if source == "yahoo":
        from etl.extract.yahoo import fetch_yahoo

        return fetch_yahoo(tickers, start, end)
    if source == "sample":
        from etl.extract.sample import fetch_sample

        return fetch_sample(tickers, start, end)
    raise ValueError(f"unknown source: {source}")


def raw_key(source: str, logical_date: date, run_id: str, start: date, end: date) -> str:
    safe_run = "".join(c if c.isalnum() or c in "-_." else "_" for c in run_id)
    return f"raw/{source}/{logical_date.isoformat()}/{safe_run}_{start}_{end}.csv.gz"
