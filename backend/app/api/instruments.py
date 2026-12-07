import re
from typing import Any

from fastapi import APIRouter, Query

from app.db import get_db
from app.db.convert import ts_to_date
from app.schemas import Instrument

router = APIRouter(prefix="/instruments", tags=["instruments"])


@router.get("", response_model=list[Instrument])
async def list_instruments(
    asset_class: str | None = None,
    sector: str | None = None,
    kind: str | None = None,
    q: str | None = Query(None, description="Search symbol or name"),
) -> list[Instrument]:
    flt: dict[str, Any] = {"active": True}
    if asset_class:
        flt["asset_class"] = asset_class
    if sector:
        flt["sector"] = sector
    if kind:
        flt["kind"] = kind
    if q:
        pattern = re.escape(q)
        flt["$or"] = [
            {"symbol": {"$regex": pattern, "$options": "i"}},
            {"name": {"$regex": pattern, "$options": "i"}},
        ]
    docs = await get_db().instruments.find(flt, {"_id": 0}).sort("symbol", 1).to_list()
    return [
        Instrument(
            **{
                **d,
                "first_date": ts_to_date(d.get("first_date")),
                "last_date": ts_to_date(d.get("last_date")),
            }
        )
        for d in docs
    ]
