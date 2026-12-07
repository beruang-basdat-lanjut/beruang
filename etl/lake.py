"""MinIO data lake: `raw/` (immutable, as downloaded) and `clean/` (Parquet) zones."""

import io

from minio import Minio
from minio.error import S3Error

from etl.config import Settings


class Lake:
    def __init__(self, settings: Settings) -> None:
        self.bucket = settings.minio_bucket
        self.client = Minio(
            settings.minio_endpoint,
            access_key=settings.minio_access_key,
            secret_key=settings.minio_secret_key,
            secure=False,
        )
        if not self.client.bucket_exists(self.bucket):
            self.client.make_bucket(self.bucket)

    def exists(self, key: str) -> bool:
        try:
            self.client.stat_object(self.bucket, key)
        except S3Error as exc:
            if exc.code == "NoSuchKey":
                return False
            raise
        return True

    def put(self, key: str, data: bytes, content_type: str) -> None:
        self.client.put_object(
            self.bucket, key, io.BytesIO(data), len(data), content_type=content_type
        )

    def put_immutable(self, key: str, data: bytes, content_type: str) -> None:
        """Raw zone: never overwrite an existing object."""
        if self.exists(key):
            raise FileExistsError(f"raw object already exists: {key}")
        self.put(key, data, content_type)

    def get(self, key: str) -> bytes:
        resp = self.client.get_object(self.bucket, key)
        try:
            return resp.read()
        finally:
            resp.close()
            resp.release_conn()
