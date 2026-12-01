"""Shared helpers for Beruang DAGs (files starting with _ are not parsed as DAGs)."""

from datetime import date
from typing import Any

import pendulum

TZ = "Asia/Jakarta"

DEFAULT_ARGS: dict[str, Any] = {"retries": 1, "retry_delay": pendulum.duration(minutes=2)}


def run_date(context: dict[str, Any]) -> date:
    """WIB calendar date of the run (manual runs in Airflow 3 may have no logical_date)."""
    ts = context.get("logical_date") or context["dag_run"].run_after
    return pendulum.instance(ts).in_timezone(TZ).date()


def failure_callback(context: dict[str, Any]) -> None:
    from etl.pipeline import on_failure

    on_failure(context)
