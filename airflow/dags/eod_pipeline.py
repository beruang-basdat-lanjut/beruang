"""Daily EOD pipeline (AGENTS.md section 4): Yahoo -> MinIO raw -> clean -> Kafka -> MongoDB.

The window starts a few days before the last loaded date, so missed days are filled in
automatically. Falls back to sample-data/ when Yahoo fails.
"""

from typing import Any

import pendulum
from _common import DEFAULT_ARGS, TZ, failure_callback, run_date
from airflow.sdk import DAG, Param, get_current_context, task

with DAG(
    dag_id="eod_pipeline",
    schedule="0 18 * * *",  # 18:00 WIB, every day (crypto trades on weekends)
    start_date=pendulum.datetime(2026, 12, 1, tz=TZ),
    catchup=False,
    max_active_runs=1,
    is_paused_upon_creation=False,
    default_args={**DEFAULT_ARGS, "on_failure_callback": failure_callback},
    params={"source": Param("yahoo", enum=["yahoo", "sample"])},
    tags=["beruang", "eod"],
) as dag:

    @task
    def begin() -> dict[str, str]:
        from etl import pipeline

        ctx = get_current_context()
        window = pipeline.eod_window(run_date(ctx))
        pipeline.begin(ctx["run_id"], ctx["dag"].dag_id, window=window)
        return window

    @task
    def extract(window: dict[str, str]) -> dict[str, Any]:
        from etl import pipeline

        ctx = get_current_context()
        return pipeline.extract(
            ctx["params"]["source"], window["start"], window["end"], run_date(ctx), ctx["run_id"]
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
    def wait_consumed(produced: dict[str, Any]) -> dict[str, Any]:
        from etl import pipeline

        pipeline.wait_consumed()
        return produced

    @task
    def finish(result: dict[str, Any]) -> None:
        from etl import pipeline

        pipeline.finish(get_current_context()["run_id"], [result])

    finish(wait_consumed(produce(transform(extract(begin())))))
