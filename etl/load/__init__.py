"""Direct MongoDB writes for master/derived data (prices go through Kafka, see streaming/)."""

from datetime import UTC, datetime
from typing import Any

import pandas as pd
from pymongo import UpdateOne
from pymongo.database import Database

from streaming.events import COLLECTION_BY_KIND

Db = Database[dict[str, Any]]


def upsert_instruments(db: Db, instruments: pd.DataFrame) -> int:
    """Upsert the seed into `instruments`. `first_date` is filled by `refresh_first_dates`."""
    now = datetime.now(UTC)
    ops = []
    for row in instruments.to_dict("records"):
        doc = {
            "source_ticker": row["source_ticker"],
            "name": row["name"],
            "kind": row["kind"],
            "asset_class": row["asset_class"],
            "sector": row["sector"],
            "currency": row["currency"],
            "source": row["source"],
            "active": True,
            "updated_at": now,
        }
        ops.append(UpdateOne({"symbol": row["symbol"]}, {"$set": doc}, upsert=True))
    seed_symbols = list(instruments["symbol"])
    db.instruments.update_many(
        {"symbol": {"$nin": seed_symbols}}, {"$set": {"active": False, "updated_at": now}}
    )
    if ops:
        db.instruments.bulk_write(ops)
    return len(ops)


def upsert_initial_universe(db: Db, instruments: pd.DataFrame, effective_from: str) -> None:
    """Record the IDX30 members used as the initial stock universe (AGENTS.md section 2)."""
    symbols = sorted(instruments.loc[instruments["asset_class"] == "stock", "symbol"])
    db.index_constituents.update_one(
        {"index": "IDX30", "effective_from": effective_from},
        {
            "$set": {
                "effective_to": None,
                "symbols": symbols,
                "note": "Daftar saham awal pengembangan (bukan benchmark)",
            }
        },
        upsert=True,
    )


def refresh_first_dates(db: Db) -> None:
    """Set `first_date` / `last_date` on each instrument from the loaded time series."""
    for collection in set(COLLECTION_BY_KIND.values()):
        pipeline = [
            {
                "$group": {
                    "_id": "$metadata.symbol",
                    "first": {"$min": "$timestamp"},
                    "last": {"$max": "$timestamp"},
                }
            }
        ]
        ops = [
            UpdateOne(
                {"symbol": r["_id"]},
                {"$set": {"first_date": r["first"], "last_date": r["last"]}},
            )
            for r in db[collection].aggregate(pipeline)
        ]
        if ops:
            db.instruments.bulk_write(ops)


def upsert_market_summary(db: Db, summary: dict[str, Any]) -> None:
    db.market_summary.replace_one(
        {"date": summary["date"]},
        {**summary, "generated_at": datetime.now(UTC)},
        upsert=True,
    )


def latest_date(db: Db) -> datetime | None:
    """Most recent stock trading date loaded (None when empty)."""
    doc = db.prices_daily.find_one(
        {"metadata.asset_class": "stock"}, sort=[("timestamp", -1)], projection={"timestamp": 1}
    )
    return doc["timestamp"] if doc else None
