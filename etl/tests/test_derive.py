import pandas as pd
import pytest

from etl.derive import build_market_summary

INSTRUMENTS = pd.DataFrame(
    [
        ["AAA.JK", "Alpha", "asset", "stock", "Keuangan", "IDR"],
        ["BBB.JK", "Beta", "asset", "stock", "Keuangan", "IDR"],
        ["CCC.JK", "Gamma", "asset", "stock", "Energi", "IDR"],
        ["SUSP.JK", "Suspended", "asset", "stock", "Energi", "IDR"],
        ["BTC", "Bitcoin", "asset", "crypto", None, "USD"],
        ["JKSE", "IHSG", "benchmark", "index", None, "IDR"],
    ],
    columns=["symbol", "name", "kind", "asset_class", "sector", "currency"],
)


def rows(data: list[tuple]) -> pd.DataFrame:
    df = pd.DataFrame(data, columns=["symbol", "date", "close"])
    df["volume"] = 100
    df["close_native"] = df["close"]
    return df


DATA = rows(
    [
        ("AAA.JK", "2026-11-27", 100),
        ("AAA.JK", "2026-11-30", 110),  # +10%
        ("BBB.JK", "2026-11-27", 200),
        ("BBB.JK", "2026-11-30", 190),  # -5%
        ("CCC.JK", "2026-11-27", 50),
        ("CCC.JK", "2026-11-30", 51),  # +2%
        ("SUSP.JK", "2026-11-26", 10),
        ("SUSP.JK", "2026-11-27", 20),  # +100% but stale (no trade on 11-30)
        ("BTC", "2026-11-30", 1000),
        ("BTC", "2026-12-01", 1100),  # crypto has a later date
        ("JKSE", "2026-11-27", 7000),
        ("JKSE", "2026-11-30", 7070),  # +1%
    ]
)


def by_symbol(items: list[dict], symbol: str) -> dict:
    return next(i for i in items if i["symbol"] == symbol)


def test_summary_date_is_latest_stock_trading_date() -> None:
    s = build_market_summary(DATA, INSTRUMENTS)
    assert s is not None
    assert s["date"] == "2026-11-30"


def test_daily_change_uses_previous_close() -> None:
    s = build_market_summary(DATA, INSTRUMENTS)
    assert s is not None
    assert by_symbol(s["stocks"], "AAA.JK")["change_pct"] == pytest.approx(0.10)
    assert by_symbol(s["stocks"], "BBB.JK")["change_pct"] == pytest.approx(-0.05)
    assert by_symbol(s["benchmarks"], "JKSE")["change_pct"] == pytest.approx(0.01)


def test_stale_stock_is_marked_and_excluded_from_aggregates() -> None:
    s = build_market_summary(DATA, INSTRUMENTS)
    assert s is not None
    assert by_symbol(s["stocks"], "SUSP.JK")["stale"] is True
    energi = next(x for x in s["sectors"] if x["sector"] == "Energi")
    assert energi["count"] == 1  # only CCC
    assert energi["avg_change_pct"] == pytest.approx(0.02)
    assert s["breadth"] == {"advancers": 2, "decliners": 1, "unchanged": 0}


def test_sector_average_and_order() -> None:
    s = build_market_summary(DATA, INSTRUMENTS)
    assert s is not None
    keu = next(x for x in s["sectors"] if x["sector"] == "Keuangan")
    assert keu["avg_change_pct"] == pytest.approx(0.025)  # (10% - 5%) / 2
    assert keu["advancers"] == 1 and keu["decliners"] == 1
    assert [x["sector"] for x in s["sectors"]] == ["Keuangan", "Energi"]


def test_crypto_keeps_its_own_latest_date() -> None:
    s = build_market_summary(DATA, INSTRUMENTS)
    assert s is not None
    btc = by_symbol(s["others"], "BTC")
    assert btc["date"] == "2026-12-01"
    assert btc["change_pct"] == pytest.approx(0.10)


def test_no_stocks_returns_none() -> None:
    assert build_market_summary(DATA[DATA["symbol"] == "BTC"], INSTRUMENTS) is None
