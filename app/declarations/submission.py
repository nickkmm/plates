"""The submission pipeline of the PUBLIC (no login) declaration form, shared by
the HTML page (/declaracion, public_routes.py) and the JSON API
(/api/public, public_api.py), so their protections can't drift apart.

`submit_form` reads the current request and runs every step from the honeypot
to the database; it returns None when the submission was accepted, or a
`Refusal`. It renders neither HTML nor JSON. Before calling it each route
answers for itself when `form_enabled()` is False and raises
`request.max_content_length` to MAX_REQUEST_BYTES (the HTML one then also
checks its CSRF token).

* Cheapest check first: honeypot, signed form token (minimum and maximum
  age), Turnstile, per-IP rate limit (counted in Postgres), card count,
  GESTOR rejection, then parsing, file saving, validation and finally
  `submit_declaration`.
* The form is ONLY for individuals declaring for themselves (PROPIETARIO or
  POSEEDOR). The core still supports acting_as GESTOR (a separate public
  endpoint for gestores is planned), but a GESTOR posted here by hand is
  rejected as an ordinary validation error and never reaches the core.
* One declarant signs once for N ownership cards. The browser numbers the card
  blocks (`card_<i>_*`, stable and possibly sparse after a removal); the server
  reads whichever indices arrive, in numeric order, and rejects more than
  MAX_CARDS of them BEFORE building the input or storing any file.
* The only file inputs are the photos (the declarant's cédula and each
  ownership card, front and back, all required, plus the used plates of each
  card, required unless the card is marked "Perdí mis placas"). A PÉRDIDA
  document is notarized offline: staff hand the client the declaration as a
  PDF. The files (those photos and the signature PNG) are written before
  validation (the validator needs their names); any failure deletes them.
* Privacy: a caller can't tell an approved, a `pending_review` and a honeypot
  submission apart. Status, flags and any detail about a previous owner go to
  the log only, without PII.
"""

from __future__ import annotations

import os
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime, timedelta

import psycopg.errors
from flask import current_app, request

from app.declarations import antispam
from app.declarations import repository as declarations_repository
from app.declarations.service import (
    ACTING_AS_GESTOR,
    DATA_POLICY_PARAGRAPH_1,
    DATA_POLICY_PARAGRAPH_2_PARTS,
    DATA_POLICY_TITLE,
    MARKETING_CHOICE_NO,
    MARKETING_CHOICE_YES,
    MARKETING_STATEMENT,
    MAX_CARDS,
    DeclarationInput,
    OwnershipCardInput,
    PersonInput,
    SubmitResult,
    declaration_errors,
    parse_marketing_choice,
    submit_declaration,
)
from app.shared import db, normalize
from app.shared.api import MSG_INVALID_FIELDS
from app.shared.uploads import UploadError, resolve_upload_path, save_photo, save_signature_png

# Generous on purpose: customers scan the counter QR on the shop wifi and all
# share one public IP.
MAX_SUBMISSIONS_PER_IP_PER_HOUR = 20
# Whole POST body, on the two submission routes only: the cédula and card
# photos (each <= 5 MB, and the page shrinks them in the browser first) plus
# the text fields.
MAX_REQUEST_BYTES = 40 * 1024 * 1024

# Form keys never copied into `submitted_data`: the signature is a huge base64
# blob (stored as a file) and the rest is anti-spam plumbing.
_EXCLUDED_RAW_KEYS = frozenset(
    {"signature", "form_token", "csrf_token", "website", "cf-turnstile-response"}
)
_PERSON_FIELDS = (
    "name", "document_type", "document_number", "address", "neighborhood",
    "municipality", "phone", "email",
)
# Card blocks are numbered by the browser (stable, possibly sparse after a
# removal); only 1-6 digit indices are recognised, anything else is ignored.
_CARD_KEY_RE = re.compile(r"card_(\d{1,6})_")

ERR_TOKEN = "El formulario expiró o no es válido, inténtalo de nuevo."
ERR_TURNSTILE = "No pudimos verificar que eres una persona. Inténtalo de nuevo."
ERR_GENERIC = "No pudimos guardar tu declaración por un problema temporal. Inténtalo de nuevo en unos minutos."
ERR_TOO_LARGE = (
    "Los datos enviados son demasiado grandes. Revisa que las fotos no pesen más de 5 MB cada una."
)
ERR_RATE_LIMIT = (
    "Recibimos varias declaraciones desde tu conexión. "
    "Inténtalo de nuevo más tarde o acércate al mostrador de INGSE."
)
ERR_TOO_MANY_CARDS = f"Solo puedes declarar hasta {MAX_CARDS} tarjetas de propiedad en una misma declaración."
ERR_NO_CARDS = "Agrega al menos una tarjeta de propiedad."
ERR_NOT_FOR_GESTOR = (
    "Este formulario es solo para personas que declaran por sí mismas. "
    "Elige Propietario o Poseedor, o acércate al mostrador de INGSE."
)
# The wording of declaration_unavailable.html.
ERR_UNAVAILABLE = "El formulario no está disponible por ahora. Acércate al mostrador de INGSE."

# On every answer of both routes, errors included.
RESPONSE_HEADERS = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
}


@dataclass(frozen=True)
class FormOptions:
    """What the form needs to be drawn. The names are the variables of
    declaration.html."""

    token: str
    turnstile_site_key: str | None   # None when not set: draw no widget
    document_types: tuple[str, ...]
    reasons: tuple[str, ...]
    vehicle_types: tuple[str, ...]
    max_plates_by_type: dict[str, int]
    max_cards: int
    data_policy_title: str
    data_policy_paragraph_1: str
    data_policy_paragraph_2_parts: tuple[str, ...]
    marketing_statement: str
    marketing_choice_yes: str
    marketing_choice_no: str


@dataclass(frozen=True)
class Refusal:
    """Why a submission was not accepted. `field_errors` is (form field,
    message) per error, in the order the HTML page lists them; empty when the
    refusal is not about the fields."""

    status: int
    code: str
    message: str
    field_errors: list[tuple[str, str]] = field(default_factory=list)

    @property
    def messages(self) -> list[str]:
        return [message for _, message in self.field_errors] or [self.message]

    @property
    def fields(self) -> dict[str, str]:
        """The first message of each bad field."""
        fields: dict[str, str] = {}
        for name, message in self.field_errors:
            fields.setdefault(name, message)
        return fields


def _invalid_fields(field_errors: list[tuple[str, str]]) -> Refusal:
    return Refusal(400, "invalid_fields", MSG_INVALID_FIELDS, field_errors)


def form_enabled() -> bool:
    """Whether the public form works: with both Turnstile keys, or bypassed."""
    if os.environ.get("TURNSTILE_BYPASS", "").strip().lower() in ("1", "true", "yes"):
        return True
    return bool(
        os.environ.get("TURNSTILE_SITE_KEY", "").strip()
        and os.environ.get("TURNSTILE_SECRET_KEY", "").strip()
    )


def form_options() -> FormOptions:
    vehicle_types = tuple(t for t in normalize.PLATE_TYPES if t != "ORNAMENTAL")
    return FormOptions(
        token=antispam.issue_form_token(str(current_app.secret_key)),
        turnstile_site_key=os.environ.get("TURNSTILE_SITE_KEY", "").strip() or None,
        document_types=normalize.DOCUMENT_TYPES,
        reasons=normalize.DECLARATION_REASONS,
        vehicle_types=vehicle_types,
        max_plates_by_type={t: normalize.max_plates_per_card(t) for t in vehicle_types},
        max_cards=MAX_CARDS,
        data_policy_title=DATA_POLICY_TITLE,
        data_policy_paragraph_1=DATA_POLICY_PARAGRAPH_1,
        data_policy_paragraph_2_parts=DATA_POLICY_PARAGRAPH_2_PARTS,
        marketing_statement=MARKETING_STATEMENT,
        marketing_choice_yes=MARKETING_CHOICE_YES,
        marketing_choice_no=MARKETING_CHOICE_NO,
    )


def card_indices(form: Mapping[str, str]) -> list[int]:
    """Distinct card-block indices present in the submitted keys, ascending."""
    found: set[int] = set()
    for key in form:
        match = _CARD_KEY_RE.match(key)
        if match:
            found.add(int(match.group(1)))
    return sorted(found)


def parse_quantity(raw: str) -> int:
    try:
        return int(raw.strip())
    except ValueError:
        return 0  # fails validation ("al menos 1")


def raw_form(form: Mapping[str, str]) -> dict[str, str]:
    """The posted text fields without the signature and the plumbing."""
    return {k: v for k, v in form.items() if k not in _EXCLUDED_RAW_KEYS}


def _person(form: Mapping[str, str], prefix: str) -> PersonInput:
    return PersonInput(**{f: form.get(f"{prefix}_{f}", "").strip() for f in _PERSON_FIELDS})


def _build_card(form: Mapping[str, str], i: int) -> OwnershipCardInput:
    def text(leaf: str) -> str:
        return form.get(f"card_{i}_{leaf}", "").strip()

    return OwnershipCardInput(
        plate_number=text("plate_number"), transit_license=text("transit_license"),
        engine_number=text("engine_number"), chassis_number=text("chassis_number"),
        vehicle_type=text("vehicle_type"), registered_in=text("registered_in"),
        vehicle_brand=text("vehicle_brand"), reason=text("reason"),
        plate_quantity=parse_quantity(form.get(f"card_{i}_plate_quantity", "")),
        plates_lost=bool(text("plates_lost")),
    )


def _build_input(form: Mapping[str, str], indices: list[int]) -> DeclarationInput:
    """`indices` come from `card_indices` and were already checked <= MAX_CARDS."""
    return DeclarationInput(
        acting_as=form.get("acting_as", "").strip(),
        declarant=_person(form, "declarant"),
        cards=[_build_card(form, i) for i in indices],
        submitter_ip=antispam.client_ip(request),
        user_agent=(request.headers.get("User-Agent") or "")[:500] or None,
        accepted_terms=bool(form.get("accept_terms", "").strip()),
        accepted_data_policy=bool(form.get("accept_data_policy", "").strip()),
        accepts_marketing=parse_marketing_choice(form.get("marketing_consent")),
    )


def _delete_files(names: list[str]) -> None:
    for name in names:
        try:
            resolve_upload_path(name).unlink(missing_ok=True)
        except (UploadError, OSError):
            current_app.logger.warning("could not delete orphan upload %s", name)


def _save_photo(name: str, label: str, saved: list[str], errors: list[tuple[str, str]]) -> str | None:
    """Store the photo posted as `name` and return its stored name (also
    appended to `saved` for cleanup). A missing photo returns None -- the
    validator reports it; only a present-but-bad one adds an error here."""
    file_storage = request.files.get(name)
    if file_storage is None or not file_storage.filename:
        return None
    try:
        stored = save_photo(file_storage, label)
    except UploadError as exc:
        errors.append((name, str(exc)))
        return None
    saved.append(stored)
    return stored


def _save_files(inp: DeclarationInput, saved: list[str], indices: list[int]) -> list[tuple[str, str]]:
    """Store the signature (a canvas data URL in a plain form field) and the
    photos (file inputs: the declarant's cédula, each ownership card, front and
    back, and the used plates of each card not marked "Perdí mis placas"; on a
    marked card that upload is never read), setting their names on `inp`;
    every stored name is appended to `saved` so the caller can clean up. A
    missing file is left as None (the validator reports it); only a
    present-but-bad one errors here, as (form field, message)."""
    errors: list[tuple[str, str]] = []
    inp.id_front_file = _save_photo("declarant_id_front", "Cédula (frente)", saved, errors)
    inp.id_back_file = _save_photo("declarant_id_back", "Cédula (atrás)", saved, errors)
    for number, (i, card) in enumerate(zip(indices, inp.cards, strict=True), start=1):
        card.front_file = _save_photo(
            f"card_{i}_front", f"Tarjeta {number} (frente)", saved, errors)
        card.back_file = _save_photo(
            f"card_{i}_back", f"Tarjeta {number} (atrás)", saved, errors)
        if not card.plates_lost:
            card.used_plates_file = _save_photo(
                f"card_{i}_used_plates", f"Tarjeta {number} (placas usadas)", saved, errors)
    signature = request.form.get("signature", "").strip()
    if signature:
        try:
            name = save_signature_png(signature)
        except UploadError as exc:
            errors.append(("signature", f"Firma del declarante: {exc}"))
        else:
            saved.append(name)
            inp.signature_file = name
    return errors


def _submit(inp: DeclarationInput) -> SubmitResult:
    """Run submit_declaration; on a UniqueViolation (two people declaring the
    same plate at once) roll back and retry once -- the second pass sees the
    other row and stores a `pending_review` conflict instead."""
    with db.get_conn() as conn:
        try:
            result = submit_declaration(conn, inp)
        except psycopg.errors.UniqueViolation:
            conn.rollback()
            result = submit_declaration(conn, inp)
        conn.commit()
        return result


def _validation_errors(inp: DeclarationInput, indices: list[int]) -> list[tuple[str, str]]:
    """The service's errors by the name of the posted field: a card's one
    takes the index the browser sent, not the card's position."""
    return [
        (error.field if error.card is None else f"card_{indices[error.card]}_{error.field}", error.message)
        for error in declaration_errors(inp)
    ]


def submit_form() -> Refusal | None:
    """Run the current request's submission; None when it was accepted."""
    form = request.form
    ip = antispam.client_ip(request)

    # a. honeypot: pretend success, store nothing.
    if antispam.honeypot_triggered(form):
        current_app.logger.info("declaration honeypot triggered ip=%s", ip)
        return None

    # b. signed form token (minimum and maximum age).
    check = antispam.verify_form_token(form.get("form_token"), str(current_app.secret_key))
    if check is not antispam.TokenCheck.OK:
        current_app.logger.info("declaration token rejected (%s) ip=%s", check.value, ip)
        return Refusal(400, "invalid_form_token", ERR_TOKEN)

    # c. Turnstile.
    if not antispam.verify_turnstile(form.get("cf-turnstile-response"), ip):
        current_app.logger.info("declaration turnstile failed ip=%s", ip)
        return Refusal(400, "turnstile_failed", ERR_TURNSTILE)

    # d. per-IP rate limit, counted in Postgres (2 gunicorn workers).
    with db.get_conn() as conn:
        recent = declarations_repository.count_recent_by_ip(conn, ip, since=datetime.now() - timedelta(hours=1))
    if antispam.is_rate_limited(recent, MAX_SUBMISSIONS_PER_IP_PER_HOUR):
        current_app.logger.info("declaration rate limited ip=%s", ip)
        return Refusal(429, "rate_limited", ERR_RATE_LIMIT)

    # e. bound the number of card blocks BEFORE building anything.
    indices = card_indices(form)
    if len(indices) > MAX_CARDS:
        current_app.logger.info("declaration with too many cards (%d) ip=%s", len(indices), ip)
        return _invalid_fields([("cards", ERR_TOO_MANY_CARDS)])
    if not indices:
        return _invalid_fields([("cards", ERR_NO_CARDS)])

    # f. the public form is for individuals only: a hand-posted GESTOR is an
    #    ordinary validation error (nothing is built or stored).
    if normalize.normalize_choice(form.get("acting_as"), normalize.ACTING_AS) == ACTING_AS_GESTOR:
        current_app.logger.info("declaration posted as gestor on the public form ip=%s", ip)
        return _invalid_fields([("acting_as", ERR_NOT_FOR_GESTOR)])

    # g. build the input and store the files.
    inp = _build_input(form, indices)
    inp.submitted_data = raw_form(form)
    saved: list[str] = []
    errors = _save_files(inp, saved, indices)

    # h. validate; on any error leave no files behind.
    errors += _validation_errors(inp, indices)
    if errors:
        _delete_files(saved)
        return _invalid_fields(errors)

    # i. persist (one retry on a plate/licence UniqueViolation race).
    try:
        result = _submit(inp)
    except Exception:
        _delete_files(saved)
        current_app.logger.exception("declaration submit failed ip=%s", ip)
        return Refusal(500, "internal_error", ERR_GENERIC)

    # j. accepted, approved or pending_review alike; log without PII.
    current_app.logger.info(
        "declaration stored id=%s status=%s flags=%s ip=%s",
        result.declaration_id, result.status, ",".join(result.flags) or "-", ip,
    )
    return None
