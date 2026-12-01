"""Daily EOD pipeline (AGENTS.md section 4). Scaffold: task structure only."""

import pendulum
from airflow.providers.standard.operators.empty import EmptyOperator
from airflow.sdk import DAG

with DAG(
    dag_id="eod_pipeline",
    schedule="0 18 * * *",  # 18:00 WIB
    start_date=pendulum.datetime(2026, 12, 1, tz="Asia/Jakarta"),
    catchup=False,
    max_active_runs=1,
    tags=["beruang", "eod"],
) as dag:
    extract_yahoo = EmptyOperator(task_id="extract_yahoo")
    transform = EmptyOperator(task_id="transform")
    produce = EmptyOperator(task_id="produce")
    wait_consumed = EmptyOperator(task_id="wait_consumed")
    derive = EmptyOperator(task_id="derive")
    record = EmptyOperator(task_id="record", trigger_rule="all_done")

    extract_yahoo >> transform >> produce >> wait_consumed >> derive >> record
