"""Event format on the `prices.eod` topic, and its mapping to MongoDB documents.

One event = one daily row. Plain dicts only (no pandas) so the consumer image stays small.

Dates: `date` is the WIB calendar date (YYYY-MM-DD). In MongoDB it is stored as `timestamp`
= that date at 00:00 UTC, i.e. the timestamp encodes the calendar date, not an instant.
"""

import math
from datetime import UTC, datetime
from typing import Any

COLLECTION_BY_KIND = {
    "asset": "prices_daily",
    "benchmark": "benchmarks_daily",
    "fx": "fx_daily",
}

_PRICE_FIELDS = (
    "open",
    "high",
    "low",
    "close",
    "adj_close",
    "volume",
    "currency",
    "native_currency",
    "close_native",
    "adj_close_native",
    "is_filled",
    "is_outlier",
)


def _clean(value: Any) -> Any:
    """JSON-safe scalar: NaN -> None, numpy scalars -> Python."""
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, float) and math.isnan(value):
        return None
    return value


def row_to_event(row: dict[str, Any]) -> dict[str, Any]:
    kind = row["kind"]
    metadata = {
        "symbol": row["symbol"],
        "asset_class": row["asset_class"],
        "sector": _clean(row.get("sector")),
        "source": row["source"],
    }
    if kind == "fx":
        values = {
            "rate": _clean(row["close"]),
            "is_filled": bool(row["is_filled"]),
            "is_outlier": bool(row["is_outlier"]),
        }
    else:
        values = {f: _clean(row.get(f)) for f in _PRICE_FIELDS}
    return {
        "collection": COLLECTION_BY_KIND[kind],
        "date": row["date"],
        "metadata": metadata,
        "values": values,
    }


def date_to_timestamp(day: str) -> datetime:
    return datetime.fromisoformat(day).replace(tzinfo=UTC)


def event_to_document(event: dict[str, Any]) -> dict[str, Any]:
    return {
        "timestamp": date_to_timestamp(event["date"]),
        "metadata": event["metadata"],
        **event["values"],
    }
