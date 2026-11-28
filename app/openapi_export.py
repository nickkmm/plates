"""Writes the OpenAPI contract of the JSON API to openapi.json at the repo root.

The contract is generated from the Flask app (the flask-openapi3 APIBlueprints
and their Pydantic models, app/web/app.py) and committed, so the front end and
reviewers read it from the repo. Regenerate it after changing any /api
endpoint or model; tests/api/test_openapi.py fails while it is stale.

Usage:
    python -m app.openapi_export           # (re)write openapi.json
    python -m app.openapi_export --check   # exit 1 when openapi.json is stale

Needs no database and no real secrets: app.web.app refuses to import without
SECRET_KEY and JWT_SECRET, so this process alone sets throwaway placeholders
when they are unset. Nothing it builds is signed with them.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

CONTRACT_PATH = Path(__file__).resolve().parent.parent / "openapi.json"
REGENERATE_COMMAND = "python -m app.openapi_export"


def generate() -> str:
    """The contract as text: sorted keys, 2-space indent, one trailing newline."""
    os.environ.setdefault("SECRET_KEY", "openapi-export-placeholder")
    os.environ.setdefault("JWT_SECRET", "openapi-export-placeholder")
    from app.web.app import app

    return json.dumps(app.api_doc, sort_keys=True, indent=2, ensure_ascii=False) + "\n"


def write(path: Path = CONTRACT_PATH) -> None:
    # Bytes, so Windows never turns the LF endings into CRLF.
    path.write_bytes(generate().encode("utf-8"))


def check(path: Path = CONTRACT_PATH) -> int:
    """0 when the file at `path` is the generated contract, else 1 (and why on stderr)."""
    try:
        committed: str | None = path.read_bytes().decode("utf-8")
    except FileNotFoundError:
        committed = None
    if committed == generate():
        return 0
    state = "missing" if committed is None else "stale"
    print(f"{path.name} is {state}: regenerate it with `{REGENERATE_COMMAND}` and commit it.", file=sys.stderr)
    return 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog=REGENERATE_COMMAND, description="Write the OpenAPI contract.")
    parser.add_argument("--check", action="store_true", help="write nothing; exit 1 when openapi.json is stale")
    args = parser.parse_args(argv)
    if args.check:
        return check()
    write()
    return 0


if __name__ == "__main__":
    sys.exit(main())
