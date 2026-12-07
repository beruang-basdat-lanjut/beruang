"""Validation rules for clean price data. Rows are dropped or flagged, never silently fixed."""

from dataclasses import asdict, dataclass

import pandas as pd

# Daily |return| above this is flagged as an unusual spike (kept, marked is_outlier=True).
SPIKE_THRESHOLDS: dict[str, float] = {
    "stock": 0.35,  # above IDX auto-reject upper bound
    "crypto": 0.50,
    "commodity": 0.20,
    "index": 0.15,
    "fx": 0.10,
}

PRICE_COLUMNS = ["open", "high", "low", "close", "adj_close"]


@dataclass(frozen=True)
class Issue:
    rule: str
    symbol: str | None
    date: str | None
    detail: str

    def to_dict(self) -> dict[str, str | None]:
        return asdict(self)


def non_positive_mask(df: pd.DataFrame) -> pd.Series:
    """True for rows where any present price is <= 0."""
    prices = df[PRICE_COLUMNS]
    return (prices <= 0).any(axis=1)


def spike_mask(df: pd.DataFrame) -> pd.Series:
    """True where adj_close moved more than the asset-class threshold vs the previous row.

    `df` must be sorted by (symbol, date).
    """
    ret = df.groupby("symbol")["adj_close"].pct_change().abs()
    limit = df["asset_class"].map(SPIKE_THRESHOLDS).fillna(0.5)
    return (ret > limit).fillna(False)
