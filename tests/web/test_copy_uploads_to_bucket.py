"""app/copy_uploads_to_bucket.py: the copy and verify core over two local
folders (no S3, no database) and main()'s missing-settings exit."""

from __future__ import annotations

import pytest

from app import copy_uploads_to_bucket as copier
from app.shared.storage import LocalStorage

PDF_KEY = "0123456789abcdef0123456789abcdef.pdf"
PNG_KEY = "fedcba9876543210fedcba9876543210.png"
JPG_KEY = "00112233445566778899aabbccddeeff.jpg"
FILES = {PDF_KEY: b"%PDF-1.4 a", PNG_KEY: b"\x89PNG b", JPG_KEY: b"\xff\xd8 c"}


@pytest.fixture
def source(tmp_path):
    folder = tmp_path / "uploads"
    folder.mkdir()
    for name, data in FILES.items():
        (folder / name).write_bytes(data)
    return folder


@pytest.fixture
def bucket(tmp_path):
    return LocalStorage(tmp_path / "bucket")


def test_first_run_copies_every_file(source, bucket):
    result = copier.copy_uploads(source, bucket, set(FILES))
    assert result.copied == 3 and result.skipped == 0
    assert sorted(p.name for p in bucket.root.iterdir()) == sorted(FILES)
    for name, data in FILES.items():
        assert (bucket.root / name).read_bytes() == data
    assert result.referenced == 3 and result.missing == []
    assert result.ok


def test_second_run_skips_everything(source, bucket):
    copier.copy_uploads(source, bucket, set(FILES))
    result = copier.copy_uploads(source, bucket, set(FILES))
    assert result.copied == 0 and result.skipped == 3
    assert result.ok
    assert "copied: 0, skipped: 3" in copier.report(result, dry_run=False)


def test_missing_referenced_key_is_reported(source, bucket):
    lost = "ffffffffffffffffffffffffffffffff.png"
    referenced = {PDF_KEY: ["declarations.notarized_pdf_path"], lost: ["order_deliveries.signature_key"]}
    result = copier.copy_uploads(source, bucket, referenced)
    assert result.missing == [f"{lost} (order_deliveries.signature_key)"]
    assert not result.ok
    text = copier.report(result, dry_run=False)
    assert f"missing in the bucket: {lost} (order_deliveries.signature_key)" in text
    assert "missing: 1" in text


def test_dry_run_writes_nothing_and_counts_would_copy_as_present(source, bucket):
    result = copier.copy_uploads(source, bucket, set(FILES), dry_run=True)
    assert not bucket.root.exists()
    assert result.copied == 3 and result.missing == []
    assert result.ok
    assert copier.report(result, dry_run=True).endswith(
        "would copy: 3, skipped: 0, ignored: 0, conflicts: 0, errors: 0, referenced: 3, missing: 0"
    )


def test_conflict_is_reported_and_not_overwritten(source, bucket):
    bucket.save(PNG_KEY, b"other bytes", "image/png")
    result = copier.copy_uploads(source, bucket, set(FILES))
    assert result.conflicts == [PNG_KEY]
    assert (bucket.root / PNG_KEY).read_bytes() == b"other bytes"
    assert result.copied == 2
    assert not result.ok
    assert f"conflict (not overwritten): {PNG_KEY}" in copier.report(result, dry_run=False)


def test_subdirectory_is_ignored(source, bucket):
    (source / "old").mkdir()
    (source / "old" / PDF_KEY).write_bytes(b"nested")
    result = copier.copy_uploads(source, bucket, [])
    assert result.ignored == ["old"]
    assert not (bucket.root / "old").exists()
    assert result.copied == 3 and result.ok


def test_invalid_key_is_an_error_and_the_run_continues(source, bucket, monkeypatch):
    real_save = bucket.save

    def picky_save(key, data, content_type):
        if key == PNG_KEY:
            raise ValueError("invalid storage key")
        real_save(key, data, content_type)

    monkeypatch.setattr(bucket, "save", picky_save)
    result = copier.copy_uploads(source, bucket, [])
    assert len(result.errors) == 1 and result.errors[0].startswith(PNG_KEY)
    assert result.copied == 2 and not result.ok


def test_main_without_s3_settings_exits_2(monkeypatch, capsys):
    for name in ("S3_ENDPOINT_URL", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_REGION"):
        monkeypatch.setenv(name, "x")
    monkeypatch.delenv("S3_BUCKET", raising=False)
    assert copier.main([]) == 2
    assert "S3_BUCKET" in capsys.readouterr().err
