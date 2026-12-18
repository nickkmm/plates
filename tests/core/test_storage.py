"""app/shared/storage.py: the local and S3 backends, get_storage's selection
and send_stored_file over a storage that is not the local disk."""

from __future__ import annotations

import io

import pytest
from botocore.response import StreamingBody
from botocore.stub import Stubber
from flask import Flask
from werkzeug.exceptions import NotFound

from app.shared import storage, uploads

S3_ENV = {
    "S3_ENDPOINT_URL": "http://minio.test:9000",
    "S3_BUCKET": "plates-test",
    "S3_ACCESS_KEY_ID": "test-access",
    "S3_SECRET_ACCESS_KEY": "test-secret",
    "S3_REGION": "us-east-1",
}
KEY = "0123456789abcdef0123456789abcdef.png"


# --- LocalStorage ---

def test_local_round_trip_creates_root(tmp_path):
    root = tmp_path / "nested" / "uploads"
    local = storage.LocalStorage(root)
    assert not local.exists(KEY)
    local.save(KEY, b"data", "image/png")
    assert root.is_dir()
    assert local.exists(KEY)
    with local.open(KEY) as stream:
        assert stream.read() == b"data"
    local.delete(KEY)
    assert not local.exists(KEY)


def test_local_missing_key(tmp_path):
    local = storage.LocalStorage(tmp_path)
    local.delete(KEY)
    with pytest.raises(FileNotFoundError):
        local.open(KEY)


@pytest.mark.parametrize("key", ["../x", "a/b", "a\\b", "", ".", ".."])
def test_local_rejects_non_plain_keys(tmp_path, key):
    local = storage.LocalStorage(tmp_path)
    for call in (lambda: local.save(key, b"x", "image/png"), lambda: local.open(key),
                 lambda: local.delete(key), lambda: local.exists(key)):
        with pytest.raises(ValueError):
            call()


# --- S3Storage ---

@pytest.fixture
def s3():
    backend = storage.S3Storage(**{
        "endpoint_url": S3_ENV["S3_ENDPOINT_URL"], "bucket": S3_ENV["S3_BUCKET"],
        "access_key": S3_ENV["S3_ACCESS_KEY_ID"], "secret_key": S3_ENV["S3_SECRET_ACCESS_KEY"],
        "region": S3_ENV["S3_REGION"],
    })
    with Stubber(backend.client) as stubber:
        yield backend, stubber
        stubber.assert_no_pending_responses()


def test_s3_save(s3):
    backend, stubber = s3
    stubber.add_response("put_object", {}, {
        "Bucket": "plates-test", "Key": KEY, "Body": b"data", "ContentType": "image/png",
    })
    backend.save(KEY, b"data", "image/png")


def test_s3_open(s3):
    backend, stubber = s3
    body = StreamingBody(io.BytesIO(b"data"), 4)
    stubber.add_response("get_object", {"Body": body}, {"Bucket": "plates-test", "Key": KEY})
    stream = backend.open(KEY)
    assert stream.read() == b"data"
    stream.close()


def test_s3_open_missing(s3):
    backend, stubber = s3
    stubber.add_client_error("get_object", service_error_code="NoSuchKey", http_status_code=404,
                             expected_params={"Bucket": "plates-test", "Key": KEY})
    with pytest.raises(FileNotFoundError):
        backend.open(KEY)


def test_s3_delete(s3):
    backend, stubber = s3
    stubber.add_response("delete_object", {}, {"Bucket": "plates-test", "Key": KEY})
    backend.delete(KEY)


def test_s3_exists(s3):
    backend, stubber = s3
    stubber.add_response("head_object", {}, {"Bucket": "plates-test", "Key": KEY})
    stubber.add_client_error("head_object", service_error_code="404", http_status_code=404,
                             expected_params={"Bucket": "plates-test", "Key": KEY})
    assert backend.exists(KEY) is True
    assert backend.exists(KEY) is False


# --- get_storage ---

def test_get_storage_defaults_to_local(tmp_path, monkeypatch):
    monkeypatch.delenv("STORAGE_BACKEND", raising=False)
    monkeypatch.setenv("UPLOADS_DIR", str(tmp_path / "a"))
    first = storage.get_storage()
    assert isinstance(first, storage.LocalStorage) and first.root == tmp_path / "a"
    monkeypatch.setenv("UPLOADS_DIR", str(tmp_path / "b"))
    second = storage.get_storage()
    assert isinstance(second, storage.LocalStorage) and second.root == tmp_path / "b"
    assert not (tmp_path / "a").exists()


def test_get_storage_s3(monkeypatch):
    monkeypatch.setenv("STORAGE_BACKEND", "s3")
    for name, value in S3_ENV.items():
        monkeypatch.setenv(name, value)
    backend = storage.get_storage()
    assert isinstance(backend, storage.S3Storage)
    assert backend.bucket == "plates-test"


def test_get_storage_s3_names_missing_settings(monkeypatch):
    monkeypatch.setenv("STORAGE_BACKEND", "s3")
    for name, value in S3_ENV.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delenv("S3_BUCKET")
    monkeypatch.setenv("S3_SECRET_ACCESS_KEY", " ")
    with pytest.raises(RuntimeError) as excinfo:
        storage.get_storage()
    message = str(excinfo.value)
    assert "S3_BUCKET" in message and "S3_SECRET_ACCESS_KEY" in message
    assert "S3_ENDPOINT_URL" not in message and "test-access" not in message


def test_s3_storage_from_env_names_missing_settings(monkeypatch):
    monkeypatch.delenv("STORAGE_BACKEND", raising=False)
    for name, value in S3_ENV.items():
        monkeypatch.setenv(name, value)
    monkeypatch.delenv("S3_REGION")
    monkeypatch.setenv("S3_ENDPOINT_URL", "")
    with pytest.raises(RuntimeError) as excinfo:
        storage.s3_storage_from_env()
    message = str(excinfo.value)
    assert "S3_REGION" in message and "S3_ENDPOINT_URL" in message and "S3_BUCKET" not in message


def test_get_storage_unknown_backend(monkeypatch):
    monkeypatch.setenv("STORAGE_BACKEND", "ftp")
    with pytest.raises(RuntimeError):
        storage.get_storage()


# --- send_stored_file over a stub storage ---

class _StubStorage:
    def __init__(self, files: dict[str, bytes]) -> None:
        self.files = files

    def save(self, key: str, data: bytes, content_type: str) -> None:
        self.files[key] = data

    def open(self, key: str) -> io.BytesIO:
        if key not in self.files:
            raise FileNotFoundError(key)
        return io.BytesIO(self.files[key])

    def delete(self, key: str) -> None:
        self.files.pop(key, None)

    def exists(self, key: str) -> bool:
        return key in self.files


def test_send_stored_file_streams_from_storage(monkeypatch, tmp_path):
    monkeypatch.setenv("UPLOADS_DIR", str(tmp_path / "unused"))
    monkeypatch.setattr(uploads, "get_storage", lambda: _StubStorage({KEY: b"stub-bytes"}))
    with Flask(__name__).test_request_context():
        response = uploads.send_stored_file(KEY, None)
        response.direct_passthrough = False
        assert response.get_data() == b"stub-bytes"
        assert response.mimetype == "image/png"
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        assert response.headers["Cache-Control"] == "no-store"
        assert "attachment" not in response.headers.get("Content-Disposition", "")
        response.close()
    assert not (tmp_path / "unused").exists()


def test_send_stored_file_missing_in_storage(monkeypatch):
    monkeypatch.setattr(uploads, "get_storage", lambda: _StubStorage({}))
    with Flask(__name__).test_request_context(), pytest.raises(NotFound):
        uploads.send_stored_file(KEY, None)
