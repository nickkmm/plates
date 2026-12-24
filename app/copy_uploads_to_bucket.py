"""One-off copy of the uploads folder to the S3 bucket, then a check that
every file the database references is in the bucket.

Usage (in production, inside the web container):
    docker compose exec -T web python -m app.copy_uploads_to_bucket [--dry-run]

The source is the local backend's folder (UPLOADS_DIR); the destination is the
bucket of the five S3_* settings, whatever STORAGE_BACKEND says, so it runs
while the app is still on `local` (docs/ARCHITECTURE.md, "Switching uploads
to SeaweedFS (runbook)"). Safe to re-run: a key already in the bucket with the
same bytes is skipped, a key with different bytes is a conflict that is
reported and never overwritten, and nothing is ever deleted.

Exit code: 0 when there are no conflicts, errors or missing keys; 1 otherwise;
2 when an S3_* setting is missing.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from pathlib import Path

import psycopg
from psycopg.rows import DictRow

from app.shared import db
from app.shared.storage import Storage, local_root, s3_storage_from_env
from app.shared.uploads import PHOTO_MIMETYPES

# (table, column) of every stored file name; all but signature_key are
# nullable. Voided order_deliveries rows keep their file, so they count too.
REFERENCED_COLUMNS = (
    ("declarations", "declarant_signature_path"),
    ("declarations", "declarant_id_front_path"),
    ("declarations", "declarant_id_back_path"),
    ("declarations", "notarized_pdf_path"),
    ("declaration_cards", "card_front_path"),
    ("declaration_cards", "card_back_path"),
    ("declaration_cards", "used_plates_photo_path"),
    ("order_deliveries", "signature_key"),
    ("customer_pedido_line_photos", "file_name"),
)


@dataclass
class CopyResult:
    copied: int = 0
    skipped: int = 0
    ignored: list[str] = field(default_factory=list)
    conflicts: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    referenced: int = 0
    missing: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not (self.conflicts or self.errors or self.missing)


def referenced_keys(conn: psycopg.Connection[DictRow]) -> set[str]:
    """Every distinct non-null file name the database references."""
    return set(referenced_key_columns(conn))


def referenced_key_columns(conn: psycopg.Connection[DictRow]) -> dict[str, list[str]]:
    """Each referenced key with the `table.column` entries that reference it."""
    found: dict[str, list[str]] = {}
    with conn.cursor() as cur:
        for table, column in REFERENCED_COLUMNS:
            # Identifiers come from the constant above, never from input.
            cur.execute(f"SELECT DISTINCT {column} AS key FROM {table} WHERE {column} IS NOT NULL")
            for row in cur.fetchall():
                found.setdefault(row["key"], []).append(f"{table}.{column}")
    return found


def _content_type(name: str) -> str:
    extension = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if extension == "pdf":
        return "application/pdf"
    return PHOTO_MIMETYPES.get(extension, "application/octet-stream")


def _same_content(destination: Storage, key: str, data: bytes) -> bool:
    with destination.open(key) as stream:
        return stream.read() == data


def copy_uploads(
    source: Path, destination: Storage, referenced: Mapping[str, Iterable[str]] | Iterable[str],
    *, dry_run: bool = False,
) -> CopyResult:
    """Copy every regular file directly under `source` to `destination` under
    its own name, then check that every referenced key is in `destination`.
    `referenced` maps each key to the `table.column` entries that reference
    it, or is a plain collection of keys. Never overwrites or deletes."""
    result = CopyResult()
    would_copy: set[str] = set()
    for path in sorted(source.iterdir()) if source.is_dir() else []:
        name = path.name
        if not path.is_file():
            result.ignored.append(name)
            continue
        data = path.read_bytes()
        try:
            if destination.exists(name):
                if _same_content(destination, name, data):
                    result.skipped += 1
                else:
                    result.conflicts.append(name)
                continue
            if not dry_run:
                destination.save(name, data, _content_type(name))
        except ValueError as exc:
            result.errors.append(f"{name}: {exc}")
            continue
        would_copy.add(name)
        result.copied += 1

    columns = referenced if isinstance(referenced, Mapping) else {key: [] for key in referenced}
    result.referenced = len(columns)
    for key in sorted(columns):
        if dry_run and key in would_copy:
            continue
        try:
            present = destination.exists(key)
        except ValueError:
            present = False
        if not present:
            where = ", ".join(columns[key])
            result.missing.append(f"{key} ({where})" if where else key)
    return result


def report(result: CopyResult, *, dry_run: bool) -> str:
    lines = [f"conflict (not overwritten): {name}" for name in result.conflicts]
    lines += [f"error: {message}" for message in result.errors]
    lines += [f"missing in the bucket: {entry}" for entry in result.missing]
    lines += [f"ignored (not a file): {name}" for name in result.ignored]
    lines.append(
        f"{'would copy' if dry_run else 'copied'}: {result.copied}, skipped: {result.skipped}, "
        f"ignored: {len(result.ignored)}, conflicts: {len(result.conflicts)}, errors: {len(result.errors)}, "
        f"referenced: {result.referenced}, missing: {len(result.missing)}"
    )
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Copy UPLOADS_DIR to the S3 bucket and verify it.")
    parser.add_argument("--dry-run", action="store_true", help="write nothing, only report")
    args = parser.parse_args(argv)
    try:
        destination = s3_storage_from_env()
    except RuntimeError as exc:
        print(exc, file=sys.stderr)
        return 2
    with db.get_conn() as conn:
        referenced = referenced_key_columns(conn)
    result = copy_uploads(local_root(), destination, referenced, dry_run=args.dry_run)
    print(report(result, dry_run=args.dry_run))
    return 0 if result.ok else 1


if __name__ == "__main__":
    sys.exit(main())
