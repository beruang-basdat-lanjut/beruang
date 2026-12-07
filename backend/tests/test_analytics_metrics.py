import math
from datetime import date

import pandas as pd
import pytest

from app.analytics.metrics import (
    annual_returns,
    cagr,
    correlation,
    growth_index,
    max_drawdown,
    monthly_returns,
    monthly_rf,
    sharpe,
    sortino,
    volatility,
)

SQRT12 = math.sqrt(12)


def series(values: list[float], dates: list[str]) -> pd.Series:
    return pd.Series(values, index=pd.DatetimeIndex(dates))


def test_monthly_and_annual_compounding() -> None:
    r = series(
        [0.10, -0.10, 0.05, 0.02],
        ["2025-12-15", "2025-12-30", "2026-01-05", "2026-01-06"],
    )
    m = monthly_returns(r)
    # Dec: 1.1 * 0.9 - 1 = -0.01 ; Jan: 1.05 * 1.02 - 1 = 0.071
    assert m.tolist() == pytest.approx([-0.01, 0.071])
    assert m.index[0] == pd.Timestamp("2025-12-31")
    y = annual_returns(r)
    assert y.to_dict() == pytest.approx({2025: -0.01, 2026: 0.071})


def test_growth_index_starts_at_one() -> None:
    r = series([0.5, -0.5], ["2026-01-02", "2026-01-05"])
    g = growth_index(r, pd.Timestamp("2026-01-01"))
    assert g.tolist() == pytest.approx([1.0, 1.5, 0.75])


def test_cagr() -> None:
    # 731 days = 2.00137 years ; 1.21^(1/2.00137) - 1 = 0.099928
    assert cagr(1.21, date(2020, 1, 1), date(2022, 1, 1)) == pytest.approx(0.099928, abs=1e-6)
    assert cagr(2.0, date(2026, 1, 1), date(2026, 1, 1)) is None


MONTHLY = series(
    [0.01, 0.03, -0.01, 0.05], ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]
)


def test_volatility() -> None:
    # mean 0.02 ; squared deviations 1e-4, 1e-4, 9e-4, 9e-4 -> var = 20e-4 / 3
    # sd = 0.0258199 ; x sqrt(12) = 0.0894427
    assert volatility(MONTHLY) == pytest.approx(0.0894427, abs=1e-7)
    assert volatility(MONTHLY.iloc[:1]) is None


def test_sharpe_zero_and_positive_rf() -> None:
    # rf = 0: 0.02 / 0.0258199 * sqrt(12) = 2.683282
    assert sharpe(MONTHLY, 0.0) == pytest.approx(2.683282, abs=1e-6)
    # annual rf with monthly rf exactly 1%: excess = [0, 0.02, -0.02, 0.04], mean 0.01
    rf = 1.01**12 - 1
    assert monthly_rf(rf) == pytest.approx(0.01)
    assert sharpe(MONTHLY, rf) == pytest.approx(1.341641, abs=1e-6)


def test_sortino() -> None:
    # downside = sqrt((0 + 0 + 0.01^2 + 0) / 4) = 0.005 ; 0.02 / 0.005 * sqrt(12) = 13.856406
    assert sortino(MONTHLY, 0.0) == pytest.approx(13.856406, abs=1e-6)
    assert sortino(series([0.01, 0.02], ["2026-01-31", "2026-02-28"]), 0.0) is None


def test_max_drawdown_with_recovery() -> None:
    g = series(
        [1.0, 1.2, 0.9, 1.0, 1.3],
        ["2026-01-01", "2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07"],
    )
    dd = max_drawdown(g)
    assert dd.max_drawdown == pytest.approx(-0.25)  # 0.9 / 1.2 - 1
    assert (dd.peak, dd.trough, dd.recovery) == (
        date(2026, 1, 2),
        date(2026, 1, 5),
        date(2026, 1, 7),
    )


def test_max_drawdown_not_recovered_and_none() -> None:
    g = series([1.0, 2.0, 1.0], ["2026-01-01", "2026-01-02", "2026-01-05"])
    assert max_drawdown(g).recovery is None
    up = series([1.0, 1.1], ["2026-01-01", "2026-01-02"])
    assert max_drawdown(up).max_drawdown == 0


def test_correlation() -> None:
    idx = ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]
    assert correlation(series([1, 2, 3, 4], idx), series([2, 4, 6, 8], idx)) == pytest.approx(1.0)
    assert correlation(series([1, 2], idx[:2]), series([1, 2], idx[:2])) is None
