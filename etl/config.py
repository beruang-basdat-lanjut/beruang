"""ETL settings, read from environment variables (documented in .env.example)."""

import os
from dataclasses import dataclass
from datetime import date
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Settings:
    mongo_uri: str
    mongo_db: str
    minio_endpoint: str
    minio_access_key: str
    minio_secret_key: str
    minio_bucket: str
    kafka_bootstrap: str
    kafka_topic: str
    kafka_group: str
    backfill_start: date
    sample_dir: Path


def get_settings() -> Settings:
    env = os.environ.get
    return Settings(
        mongo_uri=env("MONGO_URI", "mongodb://localhost:27017"),
        mongo_db=env("MONGO_DB", "beruang"),
        minio_endpoint=env("MINIO_ENDPOINT", "localhost:9000"),
        minio_access_key=env("MINIO_ACCESS_KEY", ""),
        minio_secret_key=env("MINIO_SECRET_KEY", ""),
        minio_bucket=env("MINIO_BUCKET", "beruang"),
        kafka_bootstrap=env("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092"),
        kafka_topic=env("KAFKA_TOPIC_PRICES", "prices.eod"),
        kafka_group=env("KAFKA_GROUP_ID", "prices-loader"),
        backfill_start=date.fromisoformat(env("BACKFILL_START_DATE", "2015-01-01")),
        sample_dir=Path(env("SAMPLE_DATA_DIR", str(REPO_ROOT / "sample-data"))),
    )
