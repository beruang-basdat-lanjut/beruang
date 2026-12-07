from datetime import date

import pandas as pd
import pytest

from app.analytics.align import align_prices
from app.analytics.simulate import period_ends, simulate


def frame(rows: dict[str, list[float]], dates: list[str]) -> pd.DataFrame:
    return pd.DataFrame(rows, index=pd.DatetimeIndex(dates))


DATES = ["2026-01-29", "2026-01-30", "2026-02-02"]


def test_buy_and_hold_units_and_values() -> None:
    # units A = 500/100 = 5, units B = 500/50 = 10
    # day1: 5*110 + 10*50 = 1050 ; day2: 5*121 + 10*25 = 855
    prices = frame({"A": [100, 110, 121], "B": [50, 50, 25]}, DATES)
    sim = simulate(prices, {"A": 0.5, "B": 0.5}, 1000)
    assert list(sim.value) == pytest.approx([1000, 1050, 855])
    assert list(sim.holdings["A"]) == pytest.approx([500, 550, 605])
    assert list(sim.returns) == pytest.approx([0.05, 855 / 1050 - 1])
    assert sim.flows.sum() == 0


def test_monthly_rebalance_at_month_end_close() -> None:
    # 01-30 is January's last trading day: value 5*200 + 5*100 = 1500, reset to 750/750
    # -> units A = 3.75, B = 7.5 ; 02-02: 3.75*200 + 7.5*200 = 2250 (buy & hold: 2000)
    prices = frame({"A": [100, 200, 200], "B": [100, 100, 200]}, DATES)
    rebalanced = simulate(prices, {"A": 0.5, "B": 0.5}, 1000, rebalance="monthly")
    held = simulate(prices, {"A": 0.5, "B": 0.5}, 1000)
    assert rebalanced.value.iloc[-1] == pytest.approx(2250)
    assert held.value.iloc[-1] == pytest.approx(2000)
    assert rebalanced.holdings.loc["2026-01-30"].tolist() == pytest.approx([750, 750])


def test_contribution_is_excluded_from_returns() -> None:
    # 01-30: +100 bought 50/50 -> units A 5 + 50/200 = 5.25, B 5 + 50/100 = 5.5
    # value 01-30 = 5.25*200 + 5.5*100 = 1600 ; TWR = (1600 - 100) / 1000 - 1 = 0.5
    # 02-02: 5.25*200 + 5.5*200 = 2150 ; return = 2150/1600 - 1 = 0.34375
    prices = frame({"A": [100, 200, 200], "B": [100, 100, 200]}, DATES)
    sim = simulate(
        prices, {"A": 0.5, "B": 0.5}, 1000, contribution=100, contribution_freq="monthly"
    )
    assert list(sim.flows) == [0, 100, 0]  # never on the final day
    assert list(sim.value) == pytest.approx([1000, 1600, 2150])
    assert list(sim.returns) == pytest.approx([0.5, 0.34375])


def test_period_ends() -> None:
    idx = pd.DatetimeIndex(
        ["2026-03-30", "2026-03-31", "2026-04-01", "2026-04-02", "2026-06-30", "2026-07-01"]
    )
    assert period_ends(idx, "monthly").tolist() == [False, True, False, True, True, True]
    assert period_ends(idx, "quarterly").tolist() == [False, True, False, False, True, True]
    assert period_ends(idx, "annual").tolist() == [False] * 5 + [True]


def test_invalid_inputs() -> None:
    prices = frame({"A": [100, 110, 121]}, DATES)
    with pytest.raises(ValueError):
        simulate(prices, {"A": 0.9}, 1000)
    with pytest.raises(ValueError):
        simulate(prices, {"A": 1.0}, 0)


CAL = pd.DatetimeIndex(["2026-01-02", "2026-01-05", "2026-01-06"])


def s(points: dict[str, float]) -> pd.Series:
    return pd.Series(points.values(), index=pd.DatetimeIndex(list(points)))


def test_align_forward_fills_gaps_and_flags_them() -> None:
    a = align_prices(
        {"X": s({"2026-01-02": 10, "2026-01-06": 12})}, CAL, date(2026, 1, 1), date(2026, 1, 31)
    )
    assert a.prices["X"].tolist() == [10, 10, 12]
    assert a.filled["X"].tolist() == [False, True, False]
    assert a.effective_start == date(2026, 1, 2)
    assert a.late_symbols == []


def test_align_uses_data_before_start_and_ignores_weekend_rows() -> None:
    prices = {
        "Y": s({"2025-12-31": 3, "2026-01-05": 4, "2026-01-06": 4}),
        "BTC": s({"2026-01-02": 6, "2026-01-03": 7, "2026-01-05": 8, "2026-01-06": 9}),
    }
    a = align_prices(prices, CAL, date(2026, 1, 2), date(2026, 1, 6))
    assert a.prices["Y"].tolist() == [3, 4, 4]
    assert a.filled["Y"].tolist() == [True, False, False]
    assert a.prices["BTC"].tolist() == [6, 8, 9]  # Saturday's 7 is not a trading day


def test_align_truncates_to_common_start_and_reports_late_assets() -> None:
    prices = {
        "OLD": s({"2026-01-02": 1, "2026-01-05": 1, "2026-01-06": 1}),
        "NEW": s({"2026-01-05": 5, "2026-01-06": 6}),
    }
    a = align_prices(prices, CAL, date(2026, 1, 1), date(2026, 1, 6))
    assert a.effective_start == date(2026, 1, 5)
    assert a.late_symbols == ["NEW"]
    assert len(a.prices) == 2


def test_align_without_common_data() -> None:
    a = align_prices({"NEW": s({"2027-01-05": 5})}, CAL, date(2026, 1, 1), date(2026, 1, 6))
    assert a.effective_start is None
    assert a.prices.empty
