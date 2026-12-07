"""Offline extractor: reads the static snapshot in sample-data/ (same raw format as Yahoo)."""

from datetime import date

import pandas as pd

from etl.config import get_settings
from etl.extract import RAW_COLUMNS

SAMPLE_FILE = "prices.csv.gz"


def fetch_sample(tickers: list[str], start: date, end: date) -> pd.DataFrame:
    path = get_settings().sample_dir / SAMPLE_FILE
    df = pd.read_csv(path, dtype={"date": str, "ticker": str})
    mask = (
        df["ticker"].isin(tickers)
        & (df["date"] >= start.isoformat())
        & (df["date"] <= end.isoformat())
    )
    return df.loc[mask, RAW_COLUMNS].reset_index(drop=True)
