import json
import math
from datetime import UTC, datetime

from streaming.events import event_to_document, row_to_event

PRICE_ROW = {
    "kind": "asset",
    "symbol": "BTC",
    "date": "2026-11-07",
    "asset_class": "crypto",
    "sector": None,
    "source": "yahoo",
    "open": 1.0,
    "high": 2.0,
    "low": 0.5,
    "close": 1.5,
    "adj_close": 1.5,
    "volume": math.nan,
    "currency": "IDR",
    "native_currency": "USD",
    "close_native": 0.0001,
    "adj_close_native": 0.0001,
    "is_filled": False,
    "is_outlier": False,
}


def test_price_event_routes_to_prices_daily_and_is_json_safe() -> None:
    ev = row_to_event(PRICE_ROW)
    assert ev["collection"] == "prices_daily"
    assert ev["values"]["volume"] is None  # NaN -> null
    json.dumps(ev)  # must not raise


def test_document_timestamp_is_calendar_date_at_utc_midnight() -> None:
    doc = event_to_document(row_to_event(PRICE_ROW))
    assert doc["timestamp"] == datetime(2026, 11, 7, tzinfo=UTC)
    assert doc["metadata"] == {
        "symbol": "BTC",
        "asset_class": "crypto",
        "sector": None,
        "source": "yahoo",
    }
    assert doc["close"] == 1.5


def test_benchmark_and_fx_routing() -> None:
    bench = row_to_event({**PRICE_ROW, "kind": "benchmark", "symbol": "JKSE"})
    assert bench["collection"] == "benchmarks_daily"
    fx = row_to_event({**PRICE_ROW, "kind": "fx", "symbol": "USDIDR", "close": 16000.0})
    assert fx["collection"] == "fx_daily"
    assert fx["values"] == {"rate": 16000.0, "is_filled": False, "is_outlier": False}
