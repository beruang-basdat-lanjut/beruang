"""First-start data load: when MongoDB has no prices yet, trigger `backfill` once.

Runs automatically after `docker compose up` on a clean machine. Source comes from
BOOTSTRAP_SOURCE (default `sample`, so it works offline); `eod_pipeline` then catches up.
"""

import os

import pendulum
from _common import TZ
from airflow.providers.standard.operators.python import ShortCircuitOperator
from airflow.providers.standard.operators.trigger_dagrun import TriggerDagRunOperator
from airflow.sdk import DAG


def _is_empty() -> bool:
    from etl import load, pipeline

    return load.latest_date(pipeline.db()) is None


with DAG(
    dag_id="bootstrap",
    schedule="@once",
    start_date=pendulum.datetime(2026, 12, 1, tz=TZ),
    catchup=False,
    is_paused_upon_creation=False,
    tags=["beruang"],
) as dag:
    check = ShortCircuitOperator(task_id="db_is_empty", python_callable=_is_empty)
    trigger = TriggerDagRunOperator(
        task_id="trigger_backfill",
        trigger_dag_id="backfill",
        conf={"source": os.environ.get("BOOTSTRAP_SOURCE", "sample"), "start": "", "end": ""},
        wait_for_completion=False,
    )
    check >> trigger
