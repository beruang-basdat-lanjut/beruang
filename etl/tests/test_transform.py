from datetime import date

import pandas as pd
import pytest

from etl.transform import CLEAN_COLUMNS, transform

INSTRUMENTS = pd.DataFrame(
    [
        ["BBCA.JK", "BBCA.JK", "BCA", "asset", "stock", "Keuangan", "IDR", "yahoo"],
        ["BTC", "BTC-USD", "Bitcoin", "asset", "crypto", None, "USD", "yahoo"],
        ["USDIDR", "IDR=X", "Kurs", "fx", "fx", None, "IDR", "yahoo"],
    ],
    columns=[
        "symbol",
        "source_ticker",
        "name",
        "kind",
        "asset_class",
        "sector",
        "currency",
        "source",
    ],
)


def raw(rows: list[tuple]) -> pd.DataFrame:
    cols = ["date", "ticker", "open", "high", "low", "close", "adj_close", "volume"]
    return pd.DataFrame(rows, columns=cols)


def row(df: pd.DataFrame, symbol: str, day: str) -> pd.Series:
    match = df[(df["symbol"] == symbol) & (df["date"] == day)]
    assert len(match) == 1
    return match.iloc[0]


def test_output_schema_and_idr_currency() -> None:
    df, issues = transform(
        raw([("2026-11-02", "BBCA.JK", 100, 110, 90, 105, 104, 1000)]), INSTRUMENTS
    )
    assert list(df.columns) == CLEAN_COLUMNS
    r = row(df, "BBCA.JK", "2026-11-02")
    assert r["currency"] == "IDR"
    assert r["close"] == 105 and r["close_native"] == 105
    assert not r["is_filled"] and not r["is_outlier"]
    assert issues == []


def test_usd_asset_converted_with_same_day_rate() -> None:
    df, _ = transform(
        raw(
            [
                ("2026-11-02", "IDR=X", 16000, 16000, 16000, 16000, 16000, 0),
                ("2026-11-02", "BTC-USD", 10, 12, 9, 11, 11, 5),
            ]
        ),
        INSTRUMENTS,
    )
    btc = row(df, "BTC", "2026-11-02")
    assert btc["close"] == pytest.approx(176_000)  # 11 * 16000
    assert btc["open"] == pytest.approx(160_000)
    assert btc["close_native"] == 11
    assert btc["native_currency"] == "USD"
    assert btc["volume"] == 5  # volume is not converted


def test_weekend_crypto_uses_last_available_rate() -> None:
    df, _ = transform(
        raw(
            [
                ("2026-11-06", "IDR=X", 16000, 16000, 16000, 16000, 16000, 0),  # Friday
                ("2026-11-07", "BTC-USD", 2, 2, 2, 2, 2, 1),  # Saturday, no FX quote
            ]
        ),
        INSTRUMENTS,
    )
    assert row(df, "BTC", "2026-11-07")["close"] == pytest.approx(32_000)


def test_usd_asset_without_any_prior_rate_is_dropped() -> None:
    df, issues = transform(
        raw(
            [
                ("2026-11-02", "BTC-USD", 2, 2, 2, 2, 2, 1),
                ("2026-11-03", "IDR=X", 16000, 16000, 16000, 16000, 16000, 0),
            ]
        ),
        INSTRUMENTS,
    )
    assert df[df["symbol"] == "BTC"].empty
    assert [i.rule for i in issues] == ["no_fx_rate"]


def test_duplicates_keep_last_and_are_reported() -> None:
    df, issues = transform(
        raw(
            [
                ("2026-11-02", "BBCA.JK", 1, 1, 1, 100, 100, 1),
                ("2026-11-02", "BBCA.JK", 1, 1, 1, 101, 101, 1),
            ]
        ),
        INSTRUMENTS,
    )
    assert row(df, "BBCA.JK", "2026-11-02")["close"] == 101
    assert [i.rule for i in issues] == ["duplicate"]


def test_non_positive_price_is_dropped() -> None:
    df, issues = transform(
        raw(
            [
                ("2026-11-02", "BBCA.JK", 1, 1, 1, 100, 100, 1),
                ("2026-11-03", "BBCA.JK", 0, 1, 1, 100, 100, 1),
            ]
        ),
        INSTRUMENTS,
    )
    assert list(df["date"]) == ["2026-11-02"]
    assert [i.rule for i in issues] == ["non_positive_price"]


def test_spike_is_flagged_not_dropped() -> None:
    # Stock threshold is 35%: +50% is flagged, +10% is not.
    df, issues = transform(
        raw(
            [
                ("2026-11-02", "BBCA.JK", 1, 1, 1, 100, 100, 1),
                ("2026-11-03", "BBCA.JK", 1, 1, 1, 110, 110, 1),
                ("2026-11-04", "BBCA.JK", 1, 1, 1, 165, 165, 1),
            ]
        ),
        INSTRUMENTS,
    )
    assert list(df["is_outlier"]) == [False, False, True]
    assert [i.rule for i in issues] == ["spike"]


def test_rows_without_close_and_unknown_tickers_are_removed() -> None:
    df, issues = transform(
        raw(
            [
                ("2026-11-02", "BBCA.JK", None, None, None, None, None, None),
                ("2026-11-02", "XXXX.JK", 1, 1, 1, 1, 1, 1),
            ]
        ),
        INSTRUMENTS,
    )
    assert df.empty
    assert [i.rule for i in issues] == ["unknown_ticker"]


def test_missing_adj_close_falls_back_to_close() -> None:
    df, _ = transform(raw([("2026-11-02", "BBCA.JK", 1, 1, 1, 100, None, 1)]), INSTRUMENTS)
    assert row(df, "BBCA.JK", "2026-11-02")["adj_close"] == 100


def test_issues_in_lookback_period_are_not_reported() -> None:
    # Dec 25: crypto row in the lookback with no FX yet. It is dropped with the lookback,
    # so it must not show up as an issue of this window.
    df, issues = transform(
        raw(
            [
                ("2025-12-25", "BTC-USD", 2, 2, 2, 2, 2, 1),
                ("2025-12-31", "IDR=X", 16000, 16000, 16000, 16000, 16000, 0),
                ("2026-01-01", "BTC-USD", 2, 2, 2, 2, 2, 1),
            ]
        ),
        INSTRUMENTS,
        start=date(2026, 1, 1),
    )
    assert list(df["date"]) == ["2026-01-01"]
    assert issues == []


def test_lookback_rows_before_start_are_dropped_after_use() -> None:
    df, _ = transform(
        raw(
            [
                ("2026-10-30", "IDR=X", 16000, 16000, 16000, 16000, 16000, 0),
                ("2026-11-01", "BTC-USD", 3, 3, 3, 3, 3, 1),  # Sunday: needs Friday's rate
            ]
        ),
        INSTRUMENTS,
        start=date(2026, 11, 1),
    )
    assert list(df["symbol"]) == ["BTC"]
    assert df.iloc[0]["close"] == pytest.approx(48_000)
