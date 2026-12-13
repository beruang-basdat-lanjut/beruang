from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.db import get_db
from app.periods import Period, period_start
from app.schemas import MarketSummary, Point, Series

router = APIRouter(prefix="/market", tags=["market"])

COLLECTION_BY_KIND = {"asset": "prices_daily", "benchmark": "benchmarks_daily"}
TOP_N = 5


@router.get("/summary", response_model=MarketSummary)
async def summary(
    date: str | None = Query(None, description="YYYY-MM-DD; default = latest"),
) -> dict[str, Any]:
    coll = get_db().market_summary
    doc = (
        await coll.find_one({"date": date}, {"_id": 0})
        if date
        else await coll.find_one({}, {"_id": 0}, sort=[("date", -1)])
    )
    if doc is None:
        raise HTTPException(404, "Ringkasan pasar belum tersedia")
    movers = [s for s in doc["stocks"] if not s.get("stale") and s.get("change_pct") is not None]
    movers.sort(key=lambda s: s["change_pct"], reverse=True)
    doc["gainers"] = [s for s in movers if s["change_pct"] > 0][:TOP_N]
    doc["losers"] = [s for s in reversed(movers) if s["change_pct"] < 0][:TOP_N]
    return doc


@router.get("/series/{symbol}", response_model=Series)
async def series(symbol: str, period: Period = "1Y") -> Series:
    db = get_db()
    inst = await db.instruments.find_one({"symbol": symbol})
    if inst is None or inst["kind"] not in COLLECTION_BY_KIND:
        raise HTTPException(404, f"Instrumen tidak ditemukan: {symbol}")
    coll = db[COLLECTION_BY_KIND[inst["kind"]]]

    last = await coll.find_one(
        {"metadata.symbol": symbol}, {"timestamp": 1}, sort=[("timestamp", -1)]
    )
    flt: dict[str, Any] = {"metadata.symbol": symbol}
    if last is not None:
        start = period_start(period, last["timestamp"].date())
        if start is not None:
            flt["timestamp"] = {"$gte": datetime(start.year, start.month, start.day, tzinfo=UTC)}
    docs = (
        await coll.find(
            flt,
            {"_id": 0, "timestamp": 1, "close": 1, "adj_close": 1, "volume": 1, "close_native": 1},
        )
        .sort("timestamp", 1)
        .to_list()
    )
    return Series(
        symbol=symbol,
        name=inst["name"],
        period=period,
        points=[
            Point(
                date=d["timestamp"].strftime("%Y-%m-%d"),
                close=d["close"],
                adj_close=d.get("adj_close"),
                volume=d.get("volume"),
                close_native=d.get("close_native"),
            )
            for d in docs
        ],
    )
