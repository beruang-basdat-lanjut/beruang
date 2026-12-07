#!/usr/bin/env bash
# Single-container Airflow ("standalone") to keep RAM low. Admin password comes from env.
set -euo pipefail

mkdir -p /opt/airflow/state
python - <<'PY'
import json, os
user = os.environ.get("AIRFLOW_ADMIN_USER", "admin")
pw = os.environ.get("AIRFLOW_ADMIN_PASSWORD", "change-me-airflow")
with open("/opt/airflow/state/passwords.json", "w") as f:
    json.dump({user: pw}, f)
PY

exec airflow standalone
