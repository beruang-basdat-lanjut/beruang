"""Return and risk metrics (AGENTS.md section 8). Pure functions over daily returns.

All metrics use time-weighted returns, so periodic contributions do not count as growth.
Without contributions, CAGR equals (V_end / V_start)^(1/years) - 1.
Risk metrics (volatility, Sharpe, Sortino) use monthly returns, annualised with sqrt(12),
as Portfolio Visualizer does.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date

import numpy as np
import pandas as pd


def _date(ts: object) -> date:
    return pd.Timestamp(str(ts)).date()


def growth_index(daily_returns: pd.Series[float], start: pd.Timestamp) -> pd.Series[float]:
    """Cumulative growth of 1 unit, starting at 1.0 on `start` (the day before the 1st return)."""
    g = (1 + daily_returns).cumprod()
    out: pd.Series[float] = pd.concat([pd.Series([1.0], index=[start]), g])
    return out


def monthly_returns(daily_returns: pd.Series[float]) -> pd.Series[float]:
    """Compounded calendar-month returns, indexed by month-end Timestamp (partial months kept)."""
    idx = pd.DatetimeIndex(daily_returns.index)
    grouped = (1 + daily_returns).groupby(idx.to_period("M")).prod() - 1
    grouped.index = pd.PeriodIndex(grouped.index).to_timestamp(how="end").normalize()
    return grouped


def annual_returns(daily_returns: pd.Series[float]) -> pd.Series[float]:
    """Compounded calendar-year returns, indexed by year (int)."""
    idx = pd.DatetimeIndex(daily_returns.index)
    return (1 + daily_returns).groupby(idx.year).prod() - 1


def cagr(growth_end: float, first: date, last: date) -> float | None:
    years = (last - first).days / 365.25
    if years <= 0 or growth_end <= 0:
        return None
    return float(growth_end ** (1 / years) - 1)


def volatility(monthly: pd.Series[float]) -> float | None:
    if len(monthly) < 2:
        return None
    return float(monthly.std(ddof=1) * math.sqrt(12))


def monthly_rf(annual_rf: float) -> float:
    return float((1 + annual_rf) ** (1 / 12) - 1)


def sharpe(monthly: pd.Series[float], annual_rf: float) -> float | None:
    if len(monthly) < 2:
        return None
    excess = monthly - monthly_rf(annual_rf)
    sd = float(excess.std(ddof=1))
    if sd == 0:
        return None
    return float(excess.mean() / sd * math.sqrt(12))


def sortino(monthly: pd.Series[float], annual_rf: float) -> float | None:
    if len(monthly) < 2:
        return None
    excess = monthly - monthly_rf(annual_rf)
    downside = math.sqrt(float((np.minimum(excess, 0) ** 2).mean()))
    if downside == 0:
        return None
    return float(excess.mean() / downside * math.sqrt(12))


def drawdown_series(growth: pd.Series[float]) -> pd.Series[float]:
    return growth / growth.cummax() - 1


@dataclass(frozen=True)
class Drawdown:
    max_drawdown: float  # negative fraction, e.g. -0.35
    peak: date | None
    trough: date | None
    recovery: date | None  # None if not recovered by the end


def max_drawdown(growth: pd.Series[float]) -> Drawdown:
    dd = drawdown_series(growth)
    values = growth.to_numpy(dtype=float)
    trough_i = int(np.argmin(dd.to_numpy(dtype=float)))
    mdd = float(dd.iloc[trough_i])
    if mdd == 0:
        return Drawdown(0.0, None, None, None)
    peak_i = int(np.argmax(values[: trough_i + 1]))
    later = np.nonzero(values[trough_i:] >= values[peak_i])[0]
    idx = growth.index
    rec = _date(idx[trough_i + int(later[0])]) if len(later) else None
    return Drawdown(mdd, _date(idx[peak_i]), _date(idx[trough_i]), rec)


def correlation(a: pd.Series[float], b: pd.Series[float]) -> float | None:
    joined = pd.concat([a, b], axis=1, join="inner").dropna()
    if len(joined) < 3:
        return None
    c = joined.iloc[:, 0].corr(joined.iloc[:, 1])
    return None if pd.isna(c) else float(c)
