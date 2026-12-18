"""Builders and fixtures for the public declaration form's submission
(app/declarations/submission.py), shared by the tests/api modules that post to
/api/public/declarations.

Uploads go to a tmp dir, Turnstile is bypassed and the database rolls back
after each test (tests/conftest.py's transactional clean_db). The `stub` fixture
replaces `declaration_errors` and `submit_declaration` with recorders, for tests
about how the posted fields become a `DeclarationInput`.
"""

from __future__ import annotations

import base64
import io
import time
from dataclasses import dataclass, field
from pathlib import Path

import pytest

from app.declarations import antispam, submission
from app.declarations.service import DeclarationError, DeclarationInput, SubmitResult
from app.web.app import app as flask_app
from tests.api._helpers import api_post

FORM_URL = "/api/public/declaration-form"
SUBMIT_URL = "/api/public/declarations"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
PDF = b"%PDF-1.4\n" + b"x" * 200
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


def _photo(content: bytes = JPEG, name: str = "foto.jpg"):
    """A file-input value (what the test client turns into a multipart file)."""
    return (io.BytesIO(content), name)


def _data_url(raw: bytes = PNG) -> str:
    return "data:image/png;base64," + base64.b64encode(raw).decode()


def _token(age: float = 10) -> str:
    return antispam.issue_form_token(str(flask_app.secret_key), now=lambda: time.time() - age)


def _card(i: int = 0, **overrides) -> dict:
    """The form fields of ownership-card block `i`."""
    data = {
        "plate_number": "ABC123",
        "transit_license": "LIC-0001",
        "engine_number": "MOT1",
        "chassis_number": "CHA1",
        "vehicle_type": "CARRO PARTICULAR",
        "registered_in": "PALMIRA",
        "vehicle_brand": "MAZDA",
        "reason": "DETERIORO",
        "plate_quantity": "1",
        "front": _photo(),
        "back": _photo(),
        "used_plates": _photo(),
    }
    data.update(overrides)
    return {f"card_{i}_{k}": v for k, v in data.items() if v is not None}


def _form(*cards: dict, **overrides) -> dict:
    """An owner/possessor submission: one declarant and the given card blocks
    (default: one card, index 0)."""
    data = {
        "form_token": _token(),
        "acting_as": "PROPIETARIO",
        "declarant_name": "Maria Lopez",
        "declarant_document_type": "CÉDULA",
        "declarant_document_number": "1020304050",
        "declarant_address": "CRA 1 # 2-3",
        "declarant_neighborhood": "CENTRO",
        "declarant_municipality": "PALMIRA",
        "declarant_phone": "3001112233",
        "declarant_email": "maria@example.com",
        "signature": _data_url(),
        "declarant_id_front": _photo(),
        "declarant_id_back": _photo(),
        "accept_terms": "1",
        "accept_data_policy": "1",
        "marketing_consent": "SI",
        "website": "",
    }
    for card in cards or (_card(0),):
        data.update(card)
    data.update(overrides)
    return {k: v for k, v in data.items() if v is not None}


def _two_cards_form(**overrides) -> dict:
    """One person declaring two ownership cards of different types (a car and a
    motorcycle, indices 0 and 1) with a single signature."""
    return _form(
        _card(0, plate_number="ABC123", transit_license="L-1"),
        _card(1, plate_number="DEF45G", transit_license="L-2", vehicle_type="MOTO PARTICULAR"),
        **overrides,
    )


def _files(directory: Path) -> list[Path]:
    return sorted(directory.iterdir())


def _suffixes(directory: Path) -> list[str]:
    return sorted(p.suffix for p in _files(directory))


def _count(db_conn, table: str) -> int:
    with db_conn.cursor() as cur:
        cur.execute(f"SELECT count(*) AS n FROM {table}")
        return int(cur.fetchone()["n"])


@pytest.fixture
def uploads(tmp_path, monkeypatch) -> Path:
    monkeypatch.setenv("UPLOADS_DIR", str(tmp_path))
    return tmp_path


@pytest.fixture
def enabled(monkeypatch, uploads, clean_db) -> Path:
    # clean_db: every test that posts runs inside the rollback fixture, so a
    # submission never persists and the per-IP limit (counted in `declarations`)
    # can't be tripped by rows left over from earlier runs.
    monkeypatch.setenv("TURNSTILE_BYPASS", "1")
    return uploads


@dataclass
class Stub:
    """Recorders standing in for the service (validate/submit)."""

    validated: list[DeclarationInput] = field(default_factory=list)
    submitted: list[DeclarationInput] = field(default_factory=list)

    @property
    def inp(self) -> DeclarationInput:
        assert len(self.validated) == 1, "validate_declaration was not called exactly once"
        return self.validated[0]


@pytest.fixture
def stub(enabled, monkeypatch) -> Stub:
    st = Stub()

    def fake_validate(inp: DeclarationInput) -> list[DeclarationError]:
        st.validated.append(inp)
        return []

    def fake_submit(conn, inp: DeclarationInput) -> SubmitResult:
        st.submitted.append(inp)
        return SubmitResult(declaration_id=1, status="pending_review", flags=[])

    monkeypatch.setattr(submission, "declaration_errors", fake_validate)
    monkeypatch.setattr(submission, "submit_declaration", fake_submit)
    return st


def post(client, data: dict, *, ip: str | None = None):
    headers = {"X-Real-IP": ip} if ip else {}
    return api_post(client, SUBMIT_URL, data=data, headers=headers, content_type="multipart/form-data")


def _assert_security_headers(resp) -> None:
    assert resp.headers["Cache-Control"] == "no-store"
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["Referrer-Policy"] == "same-origin"
    assert resp.headers["X-Frame-Options"] == "DENY"
