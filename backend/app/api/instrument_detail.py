from datetime import UTC, datetime
import re
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.db import get_db
from app.schemas import InstrumentDetail, Point, Series
from app.periods import Period, period_start

router = APIRouter(prefix="/detail", tags=["detail"])

COLLECTION_BY_KIND = {"asset": "prices_daily", "benchmark": "benchmarks_daily"}

@router.get("/{symbol}", response_model=InstrumentDetail)
async def instrument_detail(symbol: str, period: Period = "1Y") -> InstrumentDetail:
    db = get_db()
    inst = await db.instrument_details.find_one({"symbol": symbol})
    if inst is None:
        raise HTTPException(404, f"Instrumen tidak ditemukan: {symbol}")
    prices = db["prices_daily"]

    last = await prices.find_one(
        {"metadata.symbol": symbol}, {"timestamp": 1}, sort=[("timestamp", -1)]
    )
    flt: dict[str, Any] = {"metadata.symbol": symbol}
    if last is not None:
        start = period_start(period, last["timestamp"].date())
        if start is not None:
            flt["timestamp"] = {"$gte": datetime(start.year, start.month, start.day, tzinfo=UTC)}
    docs = (
        await prices.find(flt, {"_id": 0, "timestamp": 1, "close": 1}).sort("timestamp", 1).to_list()
    )

    price_series = Series(
        symbol=symbol,
        name=inst["name"],
        period=period,
        points=[Point(date=d["timestamp"].strftime("%Y-%m-%d"), close=d["close"]) for d in docs],
    )

    return InstrumentDetail(
        symbol=symbol,
        name=inst["name"],
        description=inst["description"],
        sector=inst["sector"],
        ipo_date=inst["ipo_date"],
        num_of_shares=inst["num_of_shares"],
        series=price_series
    )
    

    

    