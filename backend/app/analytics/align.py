"""Align asset prices to the backtest calendar (AGENTS.md section 5)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import pandas as pd


@dataclass(frozen=True)
class Aligned:
    prices: pd.DataFrame  # index = calendar dates in range, columns = symbols, no NaN
    filled: pd.DataFrame  # True where a price was forward-filled for calendar alignment
    requested_start: date
    effective_start: date | None  # None when no common date exists in the range
    late_symbols: list[str]  # assets whose data starts after the requested start


def align_prices(
    prices: dict[str, pd.Series[float]],
    calendar: pd.DatetimeIndex,
    start: date,
    end: date,
) -> Aligned:
    """Reindex each price series onto `calendar` (trading days) within [start, end].

    Gaps inside a series are forward-filled (flagged in `filled`); nothing is interpolated
    and nothing is filled before an asset's first observation. If some asset starts later
    than `start`, the period is cut to the first date where every asset has a price.
    """
    cal = calendar[(calendar >= pd.Timestamp(start)) & (calendar <= pd.Timestamp(end))]
    cols: dict[str, pd.Series[float]] = {}
    filled: dict[str, pd.Series[bool]] = {}
    late: list[str] = []
    for symbol, s in prices.items():
        s = s.sort_index()
        union = s.index.union(cal)
        raw = s.reindex(union)
        ffilled = raw.ffill()
        cols[symbol] = ffilled.reindex(cal)
        filled[symbol] = raw.reindex(cal).isna() & ffilled.reindex(cal).notna()
        valid = s.dropna()
        if valid.empty or (len(cal) > 0 and pd.Timestamp(str(valid.index[0])) > cal[0]):
            late.append(symbol)

    frame = pd.DataFrame(cols, index=cal)
    fill_frame = pd.DataFrame(filled, index=cal)
    complete = frame.notna().all(axis=1)
    if not complete.any():
        return Aligned(frame.iloc[0:0], fill_frame.iloc[0:0], start, None, sorted(late))

    first_i = int(complete.to_numpy().argmax())
    frame = frame.iloc[first_i:]
    fill_frame = fill_frame.iloc[first_i:]
    first_ok = pd.Timestamp(str(frame.index[0])).date()
    return Aligned(frame, fill_frame, start, first_ok, sorted(late))
