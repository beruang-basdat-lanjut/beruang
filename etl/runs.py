"""Audit trail of pipeline runs in `pipeline_runs` (AGENTS.md section 4, step 'record')."""

from datetime import UTC, datetime
from typing import Any

from pymongo.database import Database

Db = Database[dict[str, Any]]

MAX_ISSUES = 200


def start_run(db: Db, run_id: str, dag_id: str, **meta: Any) -> None:
    db.pipeline_runs.update_one(
        {"run_id": run_id},
        {
            "$set": {"dag_id": dag_id, "status": "running", **meta},
            "$setOnInsert": {"started_at": datetime.now(UTC)},
        },
        upsert=True,
    )


def update_run(db: Db, run_id: str, **fields: Any) -> None:
    db.pipeline_runs.update_one({"run_id": run_id}, {"$set": fields}, upsert=True)


def add_issues(db: Db, run_id: str, issues: list[dict[str, Any]]) -> None:
    if issues:
        db.pipeline_runs.update_one(
            {"run_id": run_id},
            {
                "$push": {"issues": {"$each": issues, "$slice": MAX_ISSUES}},
                "$inc": {"issue_count": len(issues)},
            },
            upsert=True,
        )


def finish_run(db: Db, run_id: str, status: str, error: str | None = None) -> None:
    db.pipeline_runs.update_one(
        {"run_id": run_id},
        {"$set": {"status": status, "error": error, "finished_at": datetime.now(UTC)}},
        upsert=True,
    )
