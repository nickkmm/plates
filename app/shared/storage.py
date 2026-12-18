"""Where uploaded files live: a `Storage` backend chosen by STORAGE_BACKEND.

`local` (the default) keeps them in a folder on disk (a Docker volume);
`s3` keeps them in a private S3-compatible bucket (MinIO), addressed path-style.
Keys are the stored names app/shared/uploads.py generates; downloads always
stream through the API after its permission check, never by a bucket URL.
"""

from __future__ import annotations

import functools
import os
from pathlib import Path
from typing import BinaryIO, Protocol

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

_S3_SETTINGS = ("S3_ENDPOINT_URL", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_REGION")
_MISSING_CODES = {"404", "NoSuchKey", "NotFound"}


class Storage(Protocol):
    def save(self, key: str, data: bytes, content_type: str) -> None: ...

    def open(self, key: str) -> BinaryIO:
        """A readable binary stream the caller closes; FileNotFoundError when
        the key is missing."""
        ...

    def delete(self, key: str) -> None:
        """Nothing happens when the key is missing."""
        ...

    def exists(self, key: str) -> bool: ...


class LocalStorage:
    """Files directly under `root`, one plain file name per key."""

    def __init__(self, root: Path) -> None:
        self.root = root

    def _path(self, key: str) -> Path:
        # Defence in depth under the stored-name regex of uploads.py.
        if not key or "/" in key or "\\" in key or key in (".", ".."):
            raise ValueError(f"invalid storage key: {key!r}")
        return self.root / key

    def save(self, key: str, data: bytes, content_type: str) -> None:
        path = self._path(key)
        self.root.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def open(self, key: str) -> BinaryIO:
        return self._path(key).open("rb")

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()


class S3Storage:
    """Objects in one private bucket of an S3-compatible server."""

    def __init__(self, endpoint_url: str, bucket: str, access_key: str, secret_key: str, region: str) -> None:
        self.bucket = bucket
        self.client = boto3.client(
            "s3", endpoint_url=endpoint_url, aws_access_key_id=access_key, aws_secret_access_key=secret_key,
            region_name=region, config=Config(s3={"addressing_style": "path"}),
        )

    def save(self, key: str, data: bytes, content_type: str) -> None:
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)

    def open(self, key: str) -> BinaryIO:
        try:
            response = self.client.get_object(Bucket=self.bucket, Key=key)
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") in _MISSING_CODES:
                raise FileNotFoundError(key) from exc
            raise
        body: BinaryIO = response["Body"]
        return body

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def exists(self, key: str) -> bool:
        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") in _MISSING_CODES:
                return False
            raise
        return True


def local_root() -> Path:
    """The folder of the `local` backend (UPLOADS_DIR), read on every call."""
    return Path(os.environ.get("UPLOADS_DIR", "/srv/uploads"))


@functools.lru_cache(maxsize=8)
def _s3_storage(endpoint_url: str, bucket: str, access_key: str, secret_key: str, region: str) -> S3Storage:
    return S3Storage(endpoint_url, bucket, access_key, secret_key, region)


def get_storage() -> Storage:
    """The configured backend, read from the environment on every call (the
    S3 client is cached per setting values). RuntimeError when STORAGE_BACKEND
    is unknown or an S3_* setting is missing."""
    backend = (os.environ.get("STORAGE_BACKEND") or "").strip() or "local"
    if backend == "local":
        return LocalStorage(local_root())
    if backend != "s3":
        raise RuntimeError(f"STORAGE_BACKEND must be 'local' or 's3', not {backend!r}.")
    return s3_storage_from_env()


def s3_storage_from_env() -> S3Storage:
    """The bucket of the five S3_* settings, whatever STORAGE_BACKEND says.
    RuntimeError naming the missing ones."""
    values = [(os.environ.get(name) or "").strip() for name in _S3_SETTINGS]
    missing = [name for name, value in zip(_S3_SETTINGS, values, strict=True) if not value]
    if missing:
        raise RuntimeError(f"STORAGE_BACKEND=s3 requires these env vars: {', '.join(missing)}.")
    return _s3_storage(*values)
