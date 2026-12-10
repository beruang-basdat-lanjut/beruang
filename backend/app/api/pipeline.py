from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool

from app.config import get_settings
from app.db import get_db
from app.db.convert import ts_to_date
from app.schemas import (
    Freshness,
    KafkaStatus,
    PipelineRun,
    PipelineRunDetail,
    PipelineStatus,
)
from app.services.kafka_lag import consumer_lag

router = APIRouter(prefix="/pipeline", tags=["pipeline"])

COLLECTIONS = [
    "instruments",
    "instrument_details",
    "prices_daily",
    "benchmarks_daily",
    "fx_daily",
    "index_constituents",
    "market_summary",
    "pipeline_runs",
]
TIME_SERIES = ["prices_daily", "benchmarks_daily", "fx_daily"]


def _run(doc: dict[str, Any]) -> dict[str, Any]:
    start, end = doc.get("started_at"), doc.get("finished_at")
    doc["duration_s"] = (end - start).total_seconds() if start and end else None
    return doc


@router.get("/runs", response_model=list[PipelineRun])
async def runs(limit: int = 30, dag_id: str | None = None) -> list[dict[str, Any]]:
    flt = {"dag_id": dag_id} if dag_id else {}
    docs = (
        await get_db()
        .pipeline_runs.find(flt, {"_id": 0, "issues": 0})
        .sort("started_at", -1)
        .limit(min(limit, 200))
        .to_list()
    )
    return [_run(d) for d in docs]


@router.get("/runs/{run_id}", response_model=PipelineRunDetail)
async def run_detail(run_id: str) -> dict[str, Any]:
    doc = await get_db().pipeline_runs.find_one({"run_id": run_id}, {"_id": 0})
    if doc is None:
        raise HTTPException(404, "Run tidak ditemukan")
    return _run(doc)


@router.get("/status", response_model=PipelineStatus)
async def status() -> PipelineStatus:
    db = get_db()
    counts = {c: await db[c].count_documents({}) for c in COLLECTIONS}

    freshness: list[Freshness] = []
    for coll in TIME_SERIES:
        pipeline: list[dict[str, Any]] = [
            {
                "$group": {
                    "_id": "$metadata.asset_class",
                    "last": {"$max": "$timestamp"},
                    "symbols": {"$addToSet": "$metadata.symbol"},
                }
            },
            {"$sort": {"_id": 1}},
        ]
        async for r in await db[coll].aggregate(pipeline):
            freshness.append(
                Freshness(
                    collection=coll,
                    asset_class=r["_id"],
                    last_date=ts_to_date(r["last"]) or "",
                    symbols=len(r["symbols"]),
                )
            )

    s = get_settings()
    kafka = KafkaStatus(topic=s.kafka_topic_prices, group=s.kafka_group_id)
    try:
        lag = await run_in_threadpool(
            consumer_lag, s.kafka_bootstrap_servers, s.kafka_topic_prices, s.kafka_group_id
        )
        kafka.lag = sum(lag.values())
        kafka.partitions = {str(p): v for p, v in sorted(lag.items())}
    except Exception as exc:  # noqa: BLE001 - monitor must still render when Kafka is down
        kafka.error = f"{type(exc).__name__}: {exc}"

    return PipelineStatus(collections=counts, freshness=freshness, kafka=kafka)
