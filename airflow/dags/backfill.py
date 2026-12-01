"""Historical backfill (AGENTS.md section 4): same path as the daily DAG, in yearly chunks.

Trigger manually with params `start`, `end`, `source`. Safe to re-run: raw objects are new
per run, and the consumer's load is idempotent.
"""

from typing import Any

import pendulum
from _common import DEFAULT_ARGS, TZ, failure_callback, run_date
from airflow.sdk import DAG, Param, get_current_context, task

with DAG(
    dag_id="backfill",
    schedule=None,
    start_date=pendulum.datetime(2026, 12, 1, tz=TZ),
    catchup=False,
    max_active_runs=1,
    is_paused_upon_creation=False,
    default_args={**DEFAULT_ARGS, "on_failure_callback": failure_callback},
    params={
        "source": Param("yahoo", enum=["yahoo", "sample"]),
        "start": Param("", type="string", description="YYYY-MM-DD; empty = BACKFILL_START_DATE"),
        "end": Param("", type="string", description="YYYY-MM-DD; empty = today (WIB)"),
    },
    tags=["beruang", "backfill"],
) as dag:

    @task
    def plan() -> list[dict[str, str]]:
        from datetime import date

        from etl import pipeline
        from etl.config import get_settings

        ctx = get_current_context()
        p = ctx["params"]
        start = date.fromisoformat(p["start"]) if p["start"] else get_settings().backfill_start
        end = date.fromisoformat(p["end"]) if p["end"] else run_date(ctx)
        pipeline.begin(
            ctx["run_id"],
            ctx["dag"].dag_id,
            window={"start": start.isoformat(), "end": end.isoformat()},
        )
        return pipeline.year_chunks(start, end)

    @task(max_active_tis_per_dag=2)
    def extract(chunk: dict[str, str]) -> dict[str, Any]:
        from etl import pipeline

        ctx = get_current_context()
        return pipeline.extract(
            ctx["params"]["source"], chunk["start"], chunk["end"], run_date(ctx), ctx["run_id"]
        )

    @task
    def transform(extracted: dict[str, Any]) -> dict[str, Any]:
        from etl import pipeline

        return pipeline.transform_step(extracted, get_current_context()["run_id"])

    @task
    def produce(transformed: dict[str, Any]) -> dict[str, Any]:
        from etl import pipeline

        return pipeline.produce(transformed)

    @task
    def wait_consumed(results: list[dict[str, Any]]) -> list[dict[str, Any]]:
        from etl import pipeline

        pipeline.wait_consumed()
        return list(results)

    @task
    def finish(results: list[dict[str, Any]]) -> None:
        from etl import pipeline

        pipeline.finish(get_current_context()["run_id"], results)

    extracted = extract.expand(chunk=plan())
    transformed = transform.expand(extracted=extracted)
    produced = produce.expand(transformed=transformed)
    finish(wait_consumed(produced))
