"""Pipeline steps called by the Airflow DAGs. Each step is idempotent and can be re-run."""

import io
import logging
import time
from datetime import date, timedelta
from functools import lru_cache
from typing import Any

import pandas as pd
from pymongo import MongoClient

from etl import load, runs
from etl.config import get_settings
from etl.derive import build_market_summary
from etl.extract import Source, fetch, raw_key
from etl.instruments import load_seed
from etl.lake import Lake
from etl.transform import LOOKBACK_DAYS, transform
from streaming.events import row_to_event
from streaming.lag import consumer_lag
from streaming.producer import publish

log = logging.getLogger(__name__)

# Date the initial IDX30-based stock list was recorded (AGENTS.md section 2).
INITIAL_UNIVERSE_DATE = "2026-12-01"


@lru_cache
def _mongo() -> MongoClient[dict[str, Any]]:
    return MongoClient(get_settings().mongo_uri, tz_aware=True)


def db() -> Any:
    return _mongo()[get_settings().mongo_db]


def lake() -> Lake:
    return Lake(get_settings())


# ---------- windows ----------


def year_chunks(start: date, end: date) -> list[dict[str, str]]:
    """Split [start, end] into calendar-year chunks for backfill."""
    chunks = []
    cur = start
    while cur <= end:
        chunk_end = min(date(cur.year, 12, 31), end)
        chunks.append({"start": cur.isoformat(), "end": chunk_end.isoformat()})
        cur = chunk_end + timedelta(days=1)
    return chunks


def eod_window(today: date) -> dict[str, str]:
    """Daily window: from a few days before the last loaded date, so gaps self-heal."""
    last = load.latest_date(db())
    start = (last.date() - timedelta(days=3)) if last else today - timedelta(days=7)
    return {"start": min(start, today).isoformat(), "end": today.isoformat()}


# ---------- steps ----------


def begin(run_id: str, dag_id: str, **meta: Any) -> None:
    runs.start_run(db(), run_id, dag_id, **meta)
    load.upsert_instruments(db(), load_seed())


def extract(
    source: Source, start: str, end: str, logical_date: date, run_id: str, fallback: bool = True
) -> dict[str, Any]:
    seed = load_seed()
    tickers = list(seed["source_ticker"])
    s, e = date.fromisoformat(start), date.fromisoformat(end)
    fetch_start = s - timedelta(days=LOOKBACK_DAYS)

    # Task retry: the raw zone is immutable, so reuse what this run already downloaded.
    for candidate in {source, "sample"}:
        key = raw_key(candidate, logical_date, run_id, s, e)
        if lake().exists(key):
            log.info("raw object already exists, reusing %s", key)
            return {"raw_key": key, "start": start, "end": end, "source": candidate, "raw_rows": -1}

    used: Source = source
    try:
        raw = fetch(source, tickers, fetch_start, e)
        if raw.empty and source == "yahoo":
            raise RuntimeError("yahoo returned no rows")
    except Exception as exc:
        if not (fallback and source == "yahoo"):
            raise
        log.warning("yahoo failed (%s), falling back to sample-data", exc)
        runs.add_issues(
            db(),
            run_id,
            [{"rule": "source_fallback", "symbol": None, "date": None, "detail": str(exc)}],
        )
        used = "sample"
        raw = fetch("sample", tickers, fetch_start, e)

    key = raw_key(used, logical_date, run_id, s, e)
    buf = io.BytesIO()
    raw.to_csv(buf, index=False, compression="gzip")
    lake().put_immutable(key, buf.getvalue(), "application/gzip")
    log.info("extracted %d raw rows -> %s", len(raw), key)
    return {"raw_key": key, "start": start, "end": end, "source": used, "raw_rows": len(raw)}


def transform_step(extracted: dict[str, Any], run_id: str) -> dict[str, Any]:
    raw_bytes = lake().get(extracted["raw_key"])
    raw = pd.read_csv(io.BytesIO(raw_bytes), compression="gzip", dtype={"date": str})
    clean, issues = transform(raw, load_seed(), start=date.fromisoformat(extracted["start"]))

    key = extracted["raw_key"].replace("raw/", "clean/", 1).replace(".csv.gz", ".parquet")
    buf = io.BytesIO()
    clean.to_parquet(buf, index=False)
    lake().put(key, buf.getvalue(), "application/vnd.apache.parquet")
    runs.add_issues(db(), run_id, [i.to_dict() for i in issues])
    log.info("transformed %d clean rows (%d issues) -> %s", len(clean), len(issues), key)
    return {**extracted, "clean_key": key, "clean_rows": len(clean), "issues": len(issues)}


def produce(transformed: dict[str, Any]) -> dict[str, Any]:
    s = get_settings()
    clean = pd.read_parquet(io.BytesIO(lake().get(transformed["clean_key"])))
    events = (row_to_event(r) for r in clean.to_dict("records"))
    count = publish(events, s.kafka_bootstrap, s.kafka_topic)
    log.info("published %d events to %s", count, s.kafka_topic)
    return {**transformed, "events": count}


def wait_consumed(timeout_s: int = 1800, poll_s: float = 2.0) -> int:
    """Block until the loader consumer group has caught up with the topic."""
    s = get_settings()
    deadline = time.monotonic() + timeout_s
    while True:
        lag = sum(consumer_lag(s.kafka_bootstrap, s.kafka_topic, s.kafka_group).values())
        if lag == 0:
            return 0
        if time.monotonic() > deadline:
            raise TimeoutError(f"consumer still lagging by {lag} messages")
        log.info("waiting for consumer, lag=%d", lag)
        time.sleep(poll_s)


def derive_market_summary(lookback_days: int = 14) -> str | None:
    """Rebuild `market_summary` for the latest stock trading date. Returns that date."""
    d = db()
    last = load.latest_date(d)
    if last is None:
        return None
    since = last - timedelta(days=lookback_days)
    frames = []
    for coll in ("prices_daily", "benchmarks_daily"):
        docs = d[coll].find(
            {"timestamp": {"$gte": since}},
            {
                "_id": 0,
                "timestamp": 1,
                "metadata.symbol": 1,
                "close": 1,
                "volume": 1,
                "close_native": 1,
            },
        )
        frames.append(pd.json_normalize(list(docs)))
    rows = pd.concat(frames, ignore_index=True).rename(columns={"metadata.symbol": "symbol"})
    rows["date"] = pd.to_datetime(rows["timestamp"]).dt.strftime("%Y-%m-%d")
    summary = build_market_summary(rows, load_seed())
    if summary is None:
        return None
    load.upsert_market_summary(d, summary)
    log.info("market_summary rebuilt for %s", summary["date"])
    return str(summary["date"])


def finish(run_id: str, results: list[dict[str, Any]]) -> None:
    d = db()
    seed = load_seed()
    load.upsert_instruments(d, seed)
    load.upsert_initial_universe(d, seed, INITIAL_UNIVERSE_DATE)
    load.refresh_first_dates(d)
    summary_date = derive_market_summary()
    runs.update_run(d, run_id, market_summary_date=summary_date)
    totals = {
        k: sum(int(r.get(k, 0)) for r in results)
        for k in ("raw_rows", "clean_rows", "events", "issues")
    }
    sources = sorted({r["source"] for r in results})
    runs.update_run(d, run_id, rows=totals, sources=sources, chunks=len(results))
    runs.finish_run(d, run_id, "success")


def on_failure(context: dict[str, Any]) -> None:
    """Airflow task failure callback: mark the run as failed in pipeline_runs."""
    try:
        runs.finish_run(db(), context["run_id"], "failed", repr(context.get("exception")))
    except Exception:
        log.exception("could not record failure")
