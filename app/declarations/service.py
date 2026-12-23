"""Sworn-declaration business logic (public form + staff review). No Flask.

The data layer is app/declarations/repository.py; this module decides what a
submitted declaration does. Takes an open `conn` and never commits/rolls back
(same contract as app/shared/db.py).

**Model**: a declaration has ONE declarant (the person who signs, once, for
everything declared) and 1..MAX_CARDS ownership cards ("tarjetas de
propiedad"), each stored as a `declaration_cards` row with its own reason
(DETERIORO / PÉRDIDA), plate quantity, owner and review flags. If the declarant
acts as PROPIETARIO / POSEEDOR every card belongs to the declarant; if it acts
as GESTOR the declarant is the GESTOR customer (`declarations.gestor_id`) and
EACH card has its own owner (a CLIENTE). A declaration carries the signature,
the photos of the declarant's cédula (front and back), the photos of each
ownership card (front and back) and a photo of the used plates the client
hands in for each card, whatever its reason (DETERIORO or PÉRDIDA), unless the
client marks that card "Perdí mis placas" (`plates_lost`). A PÉRDIDA needs no
other file: its notarization happens offline (staff hand the client
the declaration as a PDF, the client gets it notarized and brings it back).

Decision rules for `submit_declaration` (all decided by the owner of the
project, see the declarations plan), applied PER CARD:

* EVERY submitted declaration is stored `pending_review`, with or without
  flags; submitting creates NOTHING (no customer, no gestor, no ownership
  card) and every link stays NULL. `submitted_data` is then the only complete
  copy of what was declared. `declarations.review_flags` is the union of the
  cards' flags (empty for a clean declaration); each card keeps its own flags.
  The flags only tell the reviewer what to look at.
* `approve_declaration` (point-of-sale review) is what creates the CLIENTE
  owners (and the GESTOR, if any) only if absent -- existing ones are linked
  and NEVER modified; the same owner repeated across cards is ONE customer
  (customers are identified by their canonical name) -- and each ownership
  card is created (`new`) or linked untouched (`same_card`), all in the same
  transaction. It re-checks every conflict at approval time, so one that
  appeared after submission raises ValueError and changes nothing.

Flags: PLATE_MADE_RECENTLY (made < 6 calendar months ago), CARD_OTHER_OWNER,
CARD_DATA_MISMATCH (licence/plate that do not match each other) and
CUSTOMER_TYPE_MISMATCH (an existing customer found by name is not of the
expected type; NULL counts as a mismatch; also raised when the same name is
declared both as gestor and as a card owner in the same submission) and
CUSTOMER_DOCUMENT_MISMATCH (an existing customer found by name already has a
document number and it differs from the declared one -- a homonym, not the
same person; also raised when the same name is declared with two different
document numbers in the same submission). Flags that concern the declarant
(the gestor customer) are recorded on every card.

**Canonical `submitted_data`** (what `_build_submitted_data` writes and the
0009 migration backfills):
`{"acting_as", "declarant": {PersonInput fields}, "cards": [{OwnershipCardInput
fields as typed, with "owner" = the effective owner's PersonInput fields and
"owner_relation" = DUEÑO / POSEEDOR}], "raw": <the form's own copy>}`.

**Privacy**: `SubmitResult.flags` is for staff/logging ONLY. The web layer
must never show the flags (or anything about the previous owner / fabrication
date) to the anonymous submitter -- only "Recibimos tu declaración".
"""

from __future__ import annotations

import io
import re
import unicodedata
import zipfile
from collections.abc import Callable, Collection
from dataclasses import asdict, dataclass, field, replace
from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

import psycopg
from dateutil.relativedelta import relativedelta
from psycopg.rows import DictRow

from app.customers import repository as customers_repository
from app.customers.service import group_company
from app.declarations import repository as declarations_repository
from app.declarations.repository import (
    FLAG_CARD_DATA_MISMATCH,
    FLAG_CARD_OTHER_OWNER,
    FLAG_CUSTOMER_DOCUMENT_MISMATCH,
    FLAG_CUSTOMER_TYPE_MISMATCH,
    FLAG_PLATE_MADE_RECENTLY,
    REASON_DETERIORATION,
    REASON_LOSS,
    STAGE_TO_REVIEW,
    STAGES,
    STATUS_APPROVED,
    STATUS_PENDING_REVIEW,
    STATUS_REJECTED,
    requires_notarization,
)
from app.orders import repository as orders_repository
from app.shared.cities import MSG_CITY_UNKNOWN, find_city, require_city
from app.shared.normalize import (
    ACTING_AS,
    DECLARATION_REASONS,
    DOCUMENT_RELATIONS,
    DOCUMENT_TYPES,
    PLATE_PATTERNS,
    PLATE_TYPES,
    clean_plate,
    max_plates_per_card,
    normalize_choice,
    normalize_requested_by,
    validate_plate,
)
from app.shared.normalize_fields import (
    document_search_key,
    normalize_document_number,
    normalize_email,
    normalize_phone,
    normalize_vehicle_code,
)
from app.shared.normalize_text import upper_text
from app.shared.storage import get_storage
from app.shared.timezones import utc_now
from app.shared.uploads import UploadError, stored_key

# Re-exported so callers of the logic layer need only this module.
PLATE_MADE_RECENTLY = FLAG_PLATE_MADE_RECENTLY
CARD_OTHER_OWNER = FLAG_CARD_OTHER_OWNER
CARD_DATA_MISMATCH = FLAG_CARD_DATA_MISMATCH
CUSTOMER_TYPE_MISMATCH = FLAG_CUSTOMER_TYPE_MISMATCH
CUSTOMER_DOCUMENT_MISMATCH = FLAG_CUSTOMER_DOCUMENT_MISMATCH

OWNER_TYPE = "CLIENTE"
GESTOR_TYPE = "GESTOR"
LOSS_REASON = "PÉRDIDA"
ACTING_AS_GESTOR = "GESTOR"
_RELATION_FOR_ACTING_AS = {"PROPIETARIO": "DUEÑO", "POSEEDOR": "POSEEDOR"}
MIN_MONTHS_BETWEEN_PLATES = 6
MAX_CARDS = 30   # ownership cards per declaration; bounds what the anonymous public form can submit
BOGOTA_TZ = ZoneInfo("America/Bogota")
MSG_REPEATED_DOCUMENT = "Este documento ya es de otro cliente. Usa ese cliente o confirma para crear uno nuevo."

# --- Personal-data authorization (Ley 1581 de 2012) -------------------------
# The ONE copy of the legal text: the public form (through
# GET /api/public/declaration-form) and the PDF (pdf.py) both read these
# constants, so they cannot drift. From "proteccion resuminda.docx", except the last sentence
# of paragraph 1 ("Los datos no serán compartidos con terceros."), which the
# owner replaced on purpose. Do not reword.
DATA_POLICY_EMAIL = "ovelez@ingse.co"
DATA_POLICY_URL = "https://placasvehiculares.ingse.co/#placas"
DATA_POLICY_TITLE = "AUTORIZACIÓN DE TRATAMIENTO DE DATOS PERSONALES"
DATA_POLICY_PARAGRAPH_1 = (
    "En cumplimiento de la Ley 1581 de 2012, quien suscribe, en nombre propio y/o en representación "
    "de EL CLIENTE, autoriza a INGENIERÍA DE SEÑALIZACIÓN S.A.S. (NIT 900.773.756-0, Calle 42 # 41-47, "
    "Palmira), como Responsable del Tratamiento, para recolectar, almacenar, usar y actualizar los datos "
    "personales aquí suministrados, con el fin de: gestionar cotizaciones, contratos y facturación; "
    "administrar pagos y cartera; coordinar la prestación de los servicios; y cumplir obligaciones "
    "legales, contables y tributarias. Los datos no serán compartidos con terceros."
)
# Paragraph 2 in pieces so the form can turn the e-mail (index 1) and the
# policy URL (index 3) into links; DATA_POLICY_PARAGRAPH_2 is the joined text.
DATA_POLICY_PARAGRAPH_2_PARTS = (
    "El titular puede conocer, actualizar, rectificar y solicitar la supresión de sus datos, revocar "
    "esta autorización (salvo deber legal de conservarlos) y presentar quejas ante la SIC, a través "
    "del correo ",
    DATA_POLICY_EMAIL,
    ". La Política de Tratamiento de Datos está disponible en ",
    DATA_POLICY_URL,
    ". Los datos se conservarán durante la relación comercial y el tiempo que exija la ley.",
)
DATA_POLICY_PARAGRAPH_2 = "".join(DATA_POLICY_PARAGRAPH_2_PARTS)
MARKETING_STATEMENT = "autorizo el envío de información comercial y ofertas."
MARKETING_LINE = f"SÍ / NO {MARKETING_STATEMENT}"
# Form values of the SÍ / NO choice, and what a declaration stores (TRUE / FALSE).
MARKETING_CHOICE_YES = "SI"
MARKETING_CHOICE_NO = "NO"


def parse_marketing_choice(value: str | None) -> bool | None:
    """The form's SÍ / NO choice as stored: True (SI), False (NO). Anything
    else, including a missing or tampered value, is None = not answered."""
    choice = (value or "").strip()
    if choice == MARKETING_CHOICE_YES:
        return True
    if choice == MARKETING_CHOICE_NO:
        return False
    return None


@dataclass
class PersonInput:
    name: str = ""
    document_type: str = ""
    document_number: str = ""
    address: str = ""
    neighborhood: str = ""
    municipality: str = ""
    phone: str = ""
    email: str = ""


@dataclass
class OwnershipCardInput:
    """One ownership card ("tarjeta de propiedad") of a declaration, with its
    own reason and plate quantity. A declaration carries 1..MAX_CARDS of these.

    `owner` / `owner_relation` are only read when the declarant acts as GESTOR
    (every card then has its own owner). When the declarant is the owner or
    possessor, every card belongs to the declarant and both are ignored."""

    plate_number: str = ""
    transit_license: str = ""
    engine_number: str = ""
    chassis_number: str = ""
    vehicle_type: str = ""
    registered_in: str = ""
    vehicle_brand: str = ""
    reason: str = ""                    # normalize.DECLARATION_REASONS, per card
    plate_quantity: int = 1             # 1..normalize.max_plates_per_card(vehicle_type)
    owner: PersonInput | None = None
    owner_relation: str = ""            # DUEÑO / POSEEDOR (GESTOR only)
    front_file: str | None = None       # stored file names of the card photos
    back_file: str | None = None
    used_plates_file: str | None = None  # stored file name of the used-plates photo
    plates_lost: bool = False           # "Perdí mis placas": no used-plates photo to send


@dataclass
class DeclarationInput:
    """What the public form submits. ONE declarant (the person who signs):
    the owner/possessor themself, or a gestor acting for several owners. Only
    the declarant signs, once -- the signature covers every ownership card listed."""

    acting_as: str = ""                 # PROPIETARIO / POSEEDOR / GESTOR
    declarant: PersonInput = field(default_factory=PersonInput)
    cards: list[OwnershipCardInput] = field(default_factory=list)
    signature_file: str | None = None   # stored file name of the declarant's signature PNG
    id_front_file: str | None = None    # stored file names of the declarant's cédula photos
    id_back_file: str | None = None
    submitter_ip: str | None = None
    user_agent: str | None = None
    accepted_terms: bool = False
    accepted_data_policy: bool = False   # ticked the personal-data authorization (required)
    accepts_marketing: bool | None = None   # SÍ / NO to commercial information; None = not answered (required)
    submitted_data: dict[str, Any] = field(default_factory=dict)   # raw form copy


@dataclass(frozen=True)
class CustomerChoice:
    name: str
    document_number: str
    customer_name: str | None
    parent_customer_id: int | None = None


@dataclass(frozen=True)
class SameDocumentCustomer:
    id: int | None
    name: str
    company: customers_repository.CustomerRef | None = None


class RepeatedDocumentError(Exception):
    def __init__(self, person: PersonInput, customers: list[SameDocumentCustomer]):
        super().__init__(MSG_REPEATED_DOCUMENT)
        self.message = MSG_REPEATED_DOCUMENT
        self.person = person
        self.customers = customers


@dataclass
class SubmitResult:
    """`flags` is for staff/logging only -- never render it to the public."""

    declaration_id: int
    status: str
    flags: list[str]


# --- validation -------------------------------------------------------------

def _blank(value: str | None) -> bool:
    return not (value and value.strip())


def _person_normalizers(person: PersonInput) -> dict[str, Callable[[str | None], str | None]]:
    document_type = normalize_choice(person.document_type, DOCUMENT_TYPES)
    return {
        "document_number": lambda value: normalize_document_number(document_type, value),
        "municipality": require_city,
        "phone": normalize_phone,
        "email": normalize_email,
    }


def _person_format_errors(person: PersonInput, prefix: str) -> list[tuple[str, str]]:
    errors: list[tuple[str, str]] = []
    for leaf, normalize in _person_normalizers(person).items():
        try:
            normalize(getattr(person, leaf))
        except ValueError as exc:
            errors.append((f"{prefix}_{leaf}", str(exc)))
    return errors


def _normalized_or_typed(normalize: Callable[[str | None], str | None], value: str) -> str:
    try:
        return normalize(value) or ""
    except ValueError:
        return value.strip()


def normalized_person(person: PersonInput) -> PersonInput:
    values = {
        leaf: _normalized_or_typed(normalize, getattr(person, leaf))
        for leaf, normalize in _person_normalizers(person).items()
    }
    return replace(
        person, name=normalize_requested_by(person.name), address=upper_text(person.address) or "",
        neighborhood=upper_text(person.neighborhood) or "", **values,
    )


def _normalized_card(card: OwnershipCardInput) -> OwnershipCardInput:
    return replace(
        card, plate_number=clean_plate(card.plate_number), transit_license=_license_key(card.transit_license),
        engine_number=normalize_vehicle_code(card.engine_number) or "",
        chassis_number=normalize_vehicle_code(card.chassis_number) or "",
        registered_in=find_city(card.registered_in) or upper_text(card.registered_in) or "",
        vehicle_brand=upper_text(card.vehicle_brand) or "",
        owner=normalized_person(card.owner) if card.owner else None,
    )


def normalized_declaration(inp: DeclarationInput) -> DeclarationInput:
    return replace(inp, declarant=normalized_person(inp.declarant), cards=[_normalized_card(card) for card in inp.cards])


def _validate_person(person: PersonInput, label: str, prefix: str) -> list[tuple[str, str]]:
    """(form field, message) of each error; the fields are `<prefix>_<person field>`."""
    errors: list[tuple[str, str]] = []
    required = (
        ("name", "el nombre"), ("document_number", "el número de documento"),
        ("address", "la dirección"), ("neighborhood", "el barrio"),
        ("municipality", "el municipio"), ("phone", "el teléfono"),
    )
    for leaf, what in required:
        if _blank(getattr(person, leaf)):
            errors.append((f"{prefix}_{leaf}", f"Falta {what} {label}."))
    # Same rule as the point of sale's customer name: a name with digits looks like a
    # plate and staff could not create the order for this customer afterwards.
    if any(ch.isdigit() for ch in person.name):
        errors.append((f"{prefix}_name", f"El nombre {label} no puede contener números."))
    if _blank(person.document_type):
        errors.append((f"{prefix}_document_type", f"Falta el tipo de documento {label}."))
    elif normalize_choice(person.document_type, DOCUMENT_TYPES) is None:
        errors.append((f"{prefix}_document_type", f"El tipo de documento {label} no es válido."))
    return errors + _person_format_errors(person, prefix)


def _license_key(value: str) -> str:
    """Same normalization ownership_cards applies to a transit licence."""
    return normalize_vehicle_code(value) or ""


def _validate_card(card: OwnershipCardInput, *, gestor: bool) -> list[tuple[str, str]]:
    """(form field without `card_<i>_`, message) of each error of one card,
    WITHOUT the "Tarjeta N: " prefix."""
    errors: list[tuple[str, str]] = []
    if normalize_choice(card.reason, DECLARATION_REASONS) is None:
        errors.append(("reason", "El motivo debe ser DETERIORO o PÉRDIDA."))
    if _blank(card.transit_license):
        errors.append(("transit_license", "Falta la licencia de tránsito."))
    vehicle_type = normalize_choice(card.vehicle_type, PLATE_TYPES)
    if _blank(card.vehicle_type):
        errors.append(("vehicle_type", "Falta el tipo de vehículo."))
    elif vehicle_type is None:
        errors.append(("vehicle_type", "El tipo de vehículo no es válido."))
    if _blank(card.registered_in):
        errors.append(("registered_in", "Falta dónde está matriculado el vehículo."))
    elif find_city(card.registered_in) is None:
        errors.append(("registered_in", MSG_CITY_UNKNOWN))
    if _blank(card.front_file):
        errors.append(("front", "Falta la foto de la tarjeta de propiedad (frente)."))
    if _blank(card.back_file):
        errors.append(("back", "Falta la foto de la tarjeta de propiedad (atrás)."))
    if not card.plates_lost and _blank(card.used_plates_file):
        errors.append(("used_plates", "Falta la foto de la(s) placa(s) usada(s)."))
    if _blank(card.plate_number):
        errors.append(("plate_number", "Falta la placa."))
    elif vehicle_type is not None and vehicle_type in PLATE_PATTERNS:
        try:
            validate_plate(card.plate_number, vehicle_type)
        except ValueError as exc:
            errors.append(("plate_number", str(exc)))

    quantity = card.plate_quantity
    if not isinstance(quantity, int) or isinstance(quantity, bool) or quantity < 1:
        errors.append(("plate_quantity", "La cantidad de placas debe ser al menos 1."))
    elif vehicle_type is not None and quantity > max_plates_per_card(vehicle_type):
        if max_plates_per_card(vehicle_type) == 2:
            errors.append(("plate_quantity", "La cantidad de placas debe ser 1 o 2."))
        else:
            errors.append(("plate_quantity", "La cantidad de placas para este tipo de vehículo debe ser 1."))

    if gestor:
        if card.owner is None:
            errors.append(("owner", "Faltan los datos del propietario/poseedor."))
        else:
            errors += _validate_person(card.owner, "del propietario/poseedor", "owner")
        if normalize_choice(card.owner_relation, DOCUMENT_RELATIONS) not in ("DUEÑO", "POSEEDOR"):
            errors.append(("owner_relation", "Indique si el cliente es dueño o poseedor de la tarjeta de propiedad."))
    return errors


@dataclass(frozen=True)
class DeclarationError:
    """One validation error. `field` is the form field it is about, without
    the `card_<i>_` prefix for a field of an ownership card; `card` is that
    card's 0-based position in `DeclarationInput.cards` (None when the error is
    not about one card). `message` is in Spanish and, for a card, starts with
    its 1-based number ("Tarjeta 2: ...")."""

    field: str
    message: str
    card: int | None = None


def validate_declaration(inp: DeclarationInput) -> list[str]:
    """The messages of `declaration_errors`, in order (empty list = valid)."""
    return [error.message for error in declaration_errors(inp)]


def declaration_errors(inp: DeclarationInput) -> list[DeclarationError]:
    """Every validation error of a declaration (empty list = valid)."""
    errors: list[DeclarationError] = []
    acting_as = normalize_choice(inp.acting_as, ACTING_AS)
    if acting_as is None:
        errors.append(DeclarationError("acting_as", "Debe indicar si actúa como propietario, poseedor o gestor."))
    errors += [
        DeclarationError(form_field, message)
        for form_field, message in _validate_person(inp.declarant, "del declarante", "declarant")
    ]

    if not inp.cards:
        errors.append(DeclarationError("cards", "Debe declarar al menos una tarjeta de propiedad."))
    elif len(inp.cards) > MAX_CARDS:
        errors.append(DeclarationError(
            "cards", f"Solo se pueden declarar hasta {MAX_CARDS} tarjetas de propiedad por declaración."))
    else:
        seen_plates: dict[str, int] = {}
        seen_licenses: dict[str, int] = {}
        for number, card in enumerate(inp.cards, start=1):
            card_errors = _validate_card(card, gestor=acting_as == ACTING_AS_GESTOR)
            if not _blank(card.plate_number):
                key = clean_plate(card.plate_number)
                if key in seen_plates:
                    card_errors.append((
                        "plate_number",
                        f"La placa {key} está repetida (ya aparece en la tarjeta {seen_plates[key]})."))
                else:
                    seen_plates[key] = number
            if not _blank(card.transit_license):
                key = _license_key(card.transit_license)
                if key in seen_licenses:
                    card_errors.append((
                        "transit_license",
                        f"La licencia de tránsito {key} está repetida "
                        f"(ya aparece en la tarjeta {seen_licenses[key]})."))
                else:
                    seen_licenses[key] = number
            errors += [
                DeclarationError(form_field, f"Tarjeta {number}: {message}", card=number - 1)
                for form_field, message in card_errors
            ]

    if _blank(inp.id_front_file):
        errors.append(DeclarationError("declarant_id_front", "Falta la foto de la cédula del declarante (frente)."))
    if _blank(inp.id_back_file):
        errors.append(DeclarationError("declarant_id_back", "Falta la foto de la cédula del declarante (atrás)."))
    if _blank(inp.signature_file):
        errors.append(DeclarationError("signature", "Falta la firma del declarante."))
    if not inp.accepted_terms:
        errors.append(DeclarationError("accept_terms", "Debe aceptar los términos de la declaración."))
    if not inp.accepted_data_policy:
        errors.append(DeclarationError("accept_data_policy", "Debe autorizar el tratamiento de datos personales."))
    if inp.accepts_marketing is None:
        errors.append(DeclarationError("marketing_consent", "Indique si autoriza el envío de información comercial."))
    return errors


# --- helpers ----------------------------------------------------------------

def bogota_today() -> date:
    return datetime.now(BOGOTA_TZ).date()


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


def _person_dict(person: PersonInput) -> dict[str, Any]:
    return asdict(person)


def _person_from_data(data: dict[str, Any] | None) -> PersonInput:
    return PersonInput(**{k: str((data or {}).get(k) or "") for k in asdict(PersonInput())})


def _owner_and_relation(
    acting_as: str | None, declarant: PersonInput, card: OwnershipCardInput,
) -> tuple[PersonInput, str | None]:
    """The effective owner of a card and its DUEÑO/POSEEDOR relation: the
    declarant for PROPIETARIO/POSEEDOR, the card's own owner for GESTOR."""
    if acting_as == ACTING_AS_GESTOR:
        return card.owner or PersonInput(), normalize_choice(card.owner_relation, DOCUMENT_RELATIONS)
    return declarant, _RELATION_FOR_ACTING_AS.get(acting_as or "")


def _build_submitted_data(inp: DeclarationInput) -> dict[str, Any]:
    """Canonical JSON copy of what was declared (the legal evidence); the shape
    is documented in the module docstring. The raw form dict, if the caller
    supplied one, is kept under `raw`."""
    acting_as = normalize_choice(inp.acting_as, ACTING_AS)
    cards: list[dict[str, Any]] = []
    for card in inp.cards:
        owner, relation = _owner_and_relation(acting_as, inp.declarant, card)
        data = asdict(card)
        data["owner"] = _person_dict(owner)
        data["owner_relation"] = relation or ""
        cards.append(data)
    result: dict[str, Any] = {
        "acting_as": acting_as or inp.acting_as,
        "declarant": _person_dict(inp.declarant),
        "cards": cards,
    }
    if inp.submitted_data:
        result["raw"] = inp.submitted_data
    return result


def _create_customer(
    conn: psycopg.Connection[DictRow], person: PersonInput, customer_type: str,
    document_relation: str | None = None, parent_customer_id: int | None = None,
) -> int:
    person = normalized_person(person)
    has_own_document = parent_customer_id is None
    return customers_repository.resolve_or_create_customer(
        conn, person.name, type=customer_type, parent_customer_id=parent_customer_id,
        document_type=normalize_choice(person.document_type, DOCUMENT_TYPES) if has_own_document else None,
        document_number=_clean(person.document_number) if has_own_document else None,
        document_relation=document_relation,
        phone=_clean(person.phone), email=_clean(person.email), address=_clean(person.address),
        neighborhood=_clean(person.neighborhood), municipality=_clean(person.municipality),
    )


def _known_customer(
    conn: psycopg.Connection[DictRow], person: PersonInput,
) -> customers_repository.CustomerRecord | None:
    return customers_repository.find_customer(conn, person.name, person.document_number)


def _type_mismatch(customer: customers_repository.CustomerRecord | None, expected: str) -> bool:
    return customer is not None and customer.type != expected


def _document_key(value: str | None) -> str:
    """Comparison key for document numbers: only letters/digits, uppercase
    ('1.234.567-8' and '12345678' compare equal)."""
    return re.sub(r"[^0-9A-Z]", "", (value or "").upper())


def _document_mismatch(customer: customers_repository.CustomerRecord | None, declared: PersonInput | None) -> bool:
    """True when an existing customer already has a document number and the
    declared one is a DIFFERENT number. Names are the customer identity in this
    app, so two different people with the same name must not be merged
    silently. A blank on either side is not a mismatch."""
    if customer is None or declared is None:
        return False
    return customer.is_other_document(declared.document_number)


def _same_name_documents_differ(first: PersonInput, other: PersonInput) -> bool:
    first_key, other_key = _document_key(first.document_number), _document_key(other.document_number)
    return bool(first_key and other_key and first_key != other_key)


def _create_card(
    conn: psycopg.Connection[DictRow], owner_id: int,
    card: OwnershipCardInput | declarations_repository.DeclarationCardRecord,
) -> int:
    return customers_repository.create_ownership_card(
        conn, owner_id, transit_license=card.transit_license, plate_number=card.plate_number,
        engine_number=card.engine_number, chassis_number=card.chassis_number,
        vehicle_type=normalize_choice(card.vehicle_type, PLATE_TYPES),
        registered_in=card.registered_in, vehicle_brand=card.vehicle_brand,
    )


def _union(flag_lists: list[list[str]]) -> list[str]:
    """Flags of all cards, deduplicated, in first-seen order."""
    seen: dict[str, None] = {}
    for flags in flag_lists:
        for flag in flags:
            seen.setdefault(flag)
    return list(seen)


@dataclass
class _CardPlan:
    """What submit_declaration decided about one card (before any write)."""

    position: int
    card: OwnershipCardInput
    owner: PersonInput
    relation: str | None
    flags: list[str]
    existing_owner: customers_repository.CustomerRecord | None
    lookup: customers_repository.CardLookup


def _plan_cards(
    conn: psycopg.Connection[DictRow], inp: DeclarationInput, today: date,
) -> tuple[list[_CardPlan], customers_repository.CustomerRecord | None]:
    """Evaluate every card (read-only) and return the plans plus the existing
    gestor customer, if the declarant is a gestor that already exists."""
    acting_as = normalize_choice(inp.acting_as, ACTING_AS)
    is_gestor = acting_as == ACTING_AS_GESTOR
    existing_gestor = _known_customer(conn, inp.declarant) if is_gestor else None
    declarant_flags: list[str] = []
    if is_gestor:
        if _type_mismatch(existing_gestor, GESTOR_TYPE):
            declarant_flags.append(CUSTOMER_TYPE_MISMATCH)
        if _document_mismatch(existing_gestor, inp.declarant):
            declarant_flags.append(CUSTOMER_DOCUMENT_MISMATCH)

    # First declaration of each canonical name inside this submission, with the
    # customer type it needs: the same name cannot be a gestor AND an owner, and
    # one name cannot carry two different document numbers.
    first_seen: dict[str, tuple[str, PersonInput]] = {}
    if is_gestor:
        first_seen[normalize_requested_by(inp.declarant.name)] = (GESTOR_TYPE, inp.declarant)

    plans: list[_CardPlan] = []
    for position, card in enumerate(inp.cards):
        owner, relation = _owner_and_relation(acting_as, inp.declarant, card)
        flags: list[str] = []
        existing_owner = _known_customer(conn, owner)

        last_made = orders_repository.last_fabrication_date(conn, card.plate_number)
        if last_made is not None and last_made + relativedelta(months=MIN_MONTHS_BETWEEN_PLATES) > today:
            flags.append(PLATE_MADE_RECENTLY)

        lookup = customers_repository.find_card_conflicts(
            conn, customer_id=existing_owner.id if existing_owner else None,
            transit_license=card.transit_license, plate_number=card.plate_number,
        )
        if lookup.status == customers_repository.CARD_STATUS_OTHER_OWNER:
            flags.append(CARD_OTHER_OWNER)
        elif lookup.status == customers_repository.CARD_STATUS_DATA_MISMATCH:
            flags.append(CARD_DATA_MISMATCH)

        in_submission_type = in_submission_document = False
        if is_gestor:   # (a declarant that owns the cards is one single person)
            key = normalize_requested_by(owner.name)
            if key in first_seen:
                first_type, first_person = first_seen[key]
                in_submission_type = first_type != OWNER_TYPE
                in_submission_document = _same_name_documents_differ(first_person, owner)
            else:
                first_seen[key] = (OWNER_TYPE, owner)
        if _type_mismatch(existing_owner, OWNER_TYPE) or in_submission_type:
            flags.append(CUSTOMER_TYPE_MISMATCH)
        if _document_mismatch(existing_owner, owner) or in_submission_document:
            flags.append(CUSTOMER_DOCUMENT_MISMATCH)
        flags += [f for f in declarant_flags if f not in flags]
        plans.append(_CardPlan(position, card, owner, relation, flags, existing_owner, lookup))
    return plans, existing_gestor


def _insert_card_row(
    conn: psycopg.Connection[DictRow], declaration_id: int, plan: _CardPlan, *,
    customer_id: int | None = None, ownership_card_id: int | None = None,
) -> int:
    card = plan.card
    return declarations_repository.insert_declaration_card(
        conn, declaration_id, position=plan.position,
        reason=normalize_choice(card.reason, DECLARATION_REASONS) or card.reason,
        plate_quantity=card.plate_quantity,
        plate_number=clean_plate(card.plate_number),
        transit_license=_license_key(card.transit_license),
        engine_number=_clean(card.engine_number), chassis_number=_clean(card.chassis_number),
        vehicle_type=normalize_choice(card.vehicle_type, PLATE_TYPES) or _clean(card.vehicle_type),
        registered_in=_clean(card.registered_in), vehicle_brand=_clean(card.vehicle_brand),
        owner_relation=plan.relation, owner_data=_person_dict(plan.owner),
        review_flags=plan.flags, customer_id=customer_id, ownership_card_id=ownership_card_id,
        card_front_path=card.front_file, card_back_path=card.back_file,
        used_plates_photo_path=card.used_plates_file,
    )


# --- submit -----------------------------------------------------------------

def submit_declaration(
    conn: psycopg.Connection[DictRow], inp: DeclarationInput, *, today: date | None = None,
) -> SubmitResult:
    """Store a declaration from the public form (see the module docstring for
    the rules). Assumes `validate_declaration(inp)` already passed.

    `today` defaults to the Bogotá calendar date; tests pass a fixed one.
    """
    inp = normalized_declaration(inp)
    today = today or bogota_today()
    acting_as = normalize_choice(inp.acting_as, ACTING_AS) or inp.acting_as
    plans, existing_gestor = _plan_cards(conn, inp, today)
    flags = _union([plan.flags for plan in plans])

    common: dict[str, Any] = {
        "acting_as": acting_as,
        "submitted_data": _build_submitted_data(inp),
        "declarant_signature_path": inp.signature_file,
        "declarant_id_front_path": inp.id_front_file,
        "declarant_id_back_path": inp.id_back_file,
        "submitter_ip": inp.submitter_ip,
        "user_agent": inp.user_agent,
        "accepted_terms_at": utc_now() if inp.accepted_terms else None,
        "accepted_data_policy_at": utc_now() if inp.accepted_data_policy else None,
        "accepts_marketing": inp.accepts_marketing,
    }

    # Every declaration waits for the point of sale to review and approve it
    # (approve_declaration creates/links the customers and ownership cards).
    # `flags` only tell the reviewer what to look at; submitting creates nothing.
    declaration_id = declarations_repository.insert_declaration(
        conn, status=STATUS_PENDING_REVIEW, review_flags=flags, **common,
    )
    for plan in plans:
        _insert_card_row(conn, declaration_id, plan)
    return SubmitResult(declaration_id, STATUS_PENDING_REVIEW, flags)


# --- staff review -----------------------------------------------------------

def _load_pending(conn: psycopg.Connection[DictRow], declaration_id: int) -> declarations_repository.DeclarationRecord:
    declaration = declarations_repository.get_declaration(conn, declaration_id)
    if declaration is None:
        raise ValueError("La declaración no existe.")
    if declaration.status != STATUS_PENDING_REVIEW:
        raise ValueError("Solo se puede revisar una declaración pendiente de revisión.")
    return declaration


@dataclass(frozen=True)
class _ApprovalCustomer:
    name: str
    existing: customers_repository.CustomerRecord | None
    parent_customer_id: int | None = None


_PersonKey = tuple[str, str]


def _person_key(name: str, document_number: str) -> _PersonKey:
    return normalize_requested_by(name), document_search_key(document_number)


def _same_document_customers(
    conn: psycopg.Connection[DictRow], person: PersonInput, declared: dict[_PersonKey, _ApprovalCustomer],
) -> dict[str, _ApprovalCustomer]:
    if _blank(person.document_number):
        return {}
    stored = customers_repository.customers_with_document(conn, person.document_number)
    customers = {customer.name: _ApprovalCustomer(customer.name, customer) for customer in stored}
    document_key = document_search_key(person.document_number)
    for (_name, declared_document), customer in declared.items():
        if declared_document == document_key:
            customers.setdefault(customer.name, customer)
    return customers


def _approval_customer(
    conn: psycopg.Connection[DictRow], person: PersonInput, declared: dict[_PersonKey, _ApprovalCustomer],
    choices: dict[_PersonKey, CustomerChoice],
) -> _ApprovalCustomer:
    known = _known_customer(conn, person)
    if known is not None:
        return _ApprovalCustomer(known.name, known)
    new_customer = _ApprovalCustomer(person.name, None)
    same_document = _same_document_customers(conn, person, declared)
    if not same_document:
        return new_customer
    companies = {
        name: group_company(conn, customer.existing) if customer.existing else None
        for name, customer in same_document.items()
    }
    choice = choices.get(_person_key(person.name, person.document_number))
    if choice is not None and choice.customer_name in same_document:
        return same_document[choice.customer_name]
    if choice is not None and choice.customer_name is None:
        if choice.parent_customer_id is None:
            return new_customer
        if choice.parent_customer_id in {company.id for company in companies.values() if company}:
            return _ApprovalCustomer(person.name, None, choice.parent_customer_id)
    raise RepeatedDocumentError(person, [
        SameDocumentCustomer(customer.existing.id if customer.existing else None, customer.name, companies[name])
        for name, customer in same_document.items()
    ])


def _approval_customers(
    conn: psycopg.Connection[DictRow], people: list[PersonInput], choices: Collection[CustomerChoice],
) -> list[_ApprovalCustomer]:
    choice_by_person = {_person_key(choice.name, choice.document_number): choice for choice in choices}
    declared: dict[_PersonKey, _ApprovalCustomer] = {}
    customers: list[_ApprovalCustomer] = []
    for person in map(normalized_person, people):
        key = _person_key(person.name, person.document_number)
        if key not in declared:
            declared[key] = _approval_customer(conn, person, declared, choice_by_person)
        customers.append(declared[key])
    return customers


def _resolve_for_approval(
    conn: psycopg.Connection[DictRow], person: PersonInput, customer: _ApprovalCustomer, expected_type: str,
    document_relation: str | None,
) -> int:
    """Existing customer: NULL type is set to `expected_type` (the admin's
    explicit approval); a DIFFERENT type is an error. Absent: created."""
    existing = customer.existing or customers_repository.get_customer_by_name(conn, customer.name)
    if existing is None:
        return _create_customer(conn, person, expected_type, document_relation, customer.parent_customer_id)
    if existing.type is None:
        customers_repository.update_customer(
            conn, existing.id, name=existing.name, type=expected_type,
            document_type=existing.document_type, document_number=existing.document_number,
            document_relation=existing.document_relation, phone=existing.phone,
            email=existing.email, address=existing.address,
            neighborhood=existing.neighborhood, municipality=existing.municipality,
        )
    return existing.id


def _card_label(card: declarations_repository.DeclarationCardRecord) -> str:
    return f"tarjeta {card.position + 1} (placa {card.plate_number})"


def approve_declaration(
    conn: psycopg.Connection[DictRow], declaration_id: int, reviewer_user_id: int, *,
    reassign_card_ids: Collection[int] = (), note: str | None = None,
    customer_choices: Collection[CustomerChoice] = (),
) -> None:
    """Approve a `pending_review` declaration: create/link the customers and
    the ownership cards of EVERY card from the stored declaration (same
    creation rules for every declaration, plus the explicit-admin cases below) and
    mark it approved.

    `reassign_card_ids` are `declaration_cards.id` values (NOT
    ownership_cards.id) whose existing ownership card belongs to another
    customer and may be moved to the declared owner.

    Raises ValueError (clear Spanish message naming the card by number and
    plate) when:
      * the declaration is not `pending_review`;
      * `reassign_card_ids` holds an id that is not a card of this declaration;
      * an existing customer has a different non-NULL type (fix it first), or
        the same name is declared both as gestor and as a card owner;
      * a card exists on another owner and its id is not in `reassign_card_ids`;
      * a card's licence and plate point at different cards / only one exists.
    ALL checks happen before the first write, so a refused approval changes
    nothing (the caller owns the transaction anyway).
    """
    declaration = _load_pending(conn, declaration_id)
    cards = declarations_repository.list_declaration_cards(conn, declaration_id)
    if not cards:
        raise ValueError("La declaración no tiene tarjetas de propiedad.")
    unknown = set(reassign_card_ids) - {card.id for card in cards}
    if unknown:
        raise ValueError("Se pidió reasignar una tarjeta que no pertenece a esta declaración.")

    is_gestor = declaration.acting_as == ACTING_AS_GESTOR
    declarant = _person_from_data(declaration.submitted_data.get("declarant"))
    owners = [_person_from_data(card.owner_data) for card in cards]

    # --- checks (no writes) ---
    gestors = [declarant] if is_gestor else []
    people = [*gestors, *owners]
    customers = _approval_customers(conn, people, customer_choices)
    owner_customers = customers[len(gestors):]
    roles = [(GESTOR_TYPE, "el gestor") for _ in gestors] + [(OWNER_TYPE, _card_label(card)) for card in cards]
    expected_types: dict[str, str] = {}
    for person, customer, (expected, where) in zip(people, customers, roles, strict=True):
        if expected_types.setdefault(customer.name, expected) != expected:
            raise ValueError(
                f"'{person.name}' aparece como gestor y como propietario/poseedor en la misma "
                f"declaración ({where}); no se puede aprobar."
            )
        existing = customer.existing
        if existing is not None and existing.type not in (None, expected):
            raise ValueError(
                f"El cliente '{existing.name}' ya existe con tipo {existing.type}; "
                f"corrija su tipo a {expected} antes de aprobar ({where})."
            )
    lookups: list[customers_repository.CardLookup] = []
    for owner_customer, card in zip(owner_customers, cards, strict=True):
        lookup = customers_repository.find_card_conflicts(
            conn, customer_id=owner_customer.existing.id if owner_customer.existing else None,
            transit_license=card.transit_license, plate_number=card.plate_number,
        )
        if lookup.status == customers_repository.CARD_STATUS_DATA_MISMATCH:
            raise ValueError(
                f"En la {_card_label(card)}, la licencia de tránsito y la placa no coinciden "
                "con la misma tarjeta existente."
            )
        if lookup.status == customers_repository.CARD_STATUS_OTHER_OWNER and card.id not in reassign_card_ids:
            raise ValueError(
                f"La {_card_label(card)} ya existe a nombre de otro cliente; "
                "apruebe con reasignación para moverla."
            )
        lookups.append(lookup)

    # --- writes ---
    gestor_id = _resolve_for_approval(conn, declarant, customers[0], GESTOR_TYPE, None) if is_gestor else None
    for owner, owner_customer, card, lookup in zip(owners, owner_customers, cards, lookups, strict=True):
        owner_id = _resolve_for_approval(
            conn, owner, owner_customer, OWNER_TYPE, normalize_choice(card.owner_relation, DOCUMENT_RELATIONS),
        )
        if lookup.status == customers_repository.CARD_STATUS_NEW:
            card_id = _create_card(conn, owner_id, card)
        else:
            assert lookup.by_transit_license is not None
            card_id = lookup.by_transit_license.id
            if lookup.status == customers_repository.CARD_STATUS_OTHER_OWNER:
                customers_repository.reassign_ownership_card(conn, card_id, owner_id)
        declarations_repository.set_declaration_card_links(conn, card.id, customer_id=owner_id, ownership_card_id=card_id)
    declarations_repository.set_declaration_review(
        conn, declaration_id, status=STATUS_APPROVED, reviewed_by=reviewer_user_id, note=note,
        gestor_id=gestor_id,
    )


def reject_declaration(
    conn: psycopg.Connection[DictRow], declaration_id: int, reviewer_user_id: int, note: str,
) -> None:
    """Reject a `pending_review` declaration; creates nothing. A note is
    required (ValueError if blank)."""
    if _blank(note):
        raise ValueError("Escriba una nota explicando el rechazo.")
    _load_pending(conn, declaration_id)
    declarations_repository.set_declaration_review(
        conn, declaration_id, status=STATUS_REJECTED, reviewed_by=reviewer_user_id, note=note.strip(),
    )


# --- staff review screen -----------------------------------------------------
# Used by the review JSON API (api.py), which the Next.js /declarations
# screen reads.

# Stage filter values: a STAGES value, or "all" (no stage filter).
STAGE_ALL = "all"
STAGE_FILTERS = (*STAGES, STAGE_ALL)
# Reason filter: query value -> list_declarations(reason=...); None = any
# reason. A declaration matches when ANY of its cards has that reason.
REASON_ALL = "all"
REASON_FILTERS: dict[str, str | None] = {
    REASON_ALL: None, "loss": REASON_LOSS, "deterioration": REASON_DETERIORATION,
}
# The stored words (PÉRDIDA / DETERIORO) work as filter values too.
_REASON_ALIASES = {"perdida": "loss", "deterioro": "deterioration"}

MSG_NOT_NOTARIZABLE = "Solo las declaraciones aprobadas con tarjetas por pérdida requieren autenticación notarial."
MSG_UNDO_ATTENDED = "No se puede deshacer: esta declaración ya fue atendida por un pedido."


def _ascii_lower(value: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", value.strip().lower()) if not unicodedata.combining(c)
    )


def parse_reason_filter(raw: str | None) -> str | None:
    """The `reason` query value -> a REASON_FILTERS key: REASON_ALL when
    missing or blank, None when unknown (the caller decides: the Jinja list
    falls back to REASON_ALL, the API answers 400)."""
    key = _ascii_lower(raw or "") or REASON_ALL
    key = _REASON_ALIASES.get(key, key)
    return key if key in REASON_FILTERS else None


def declarant_data(declaration: declarations_repository.DeclarationRecord) -> dict[str, Any]:
    """The declarant as declared (`submitted_data["declarant"]`, PersonInput fields)."""
    return declaration.submitted_data.get("declarant") or {}


@dataclass
class ReasonCount:
    reason: str
    count: int


@dataclass
class CardSummary:
    """What a list row shows of a declaration's cards: `plates` every plate
    number in card order, `plate_types` each card's vehicle type ("" when
    none) in the same order, `reasons` the cards per reason with PÉRDIDA first
    (it is the one that needs the notary), `flagged_numbers` the 1-based
    numbers of the cards with review flags."""

    card_count: int
    plate_total: int
    plates: list[str]
    plate_types: list[str]
    reasons: list[ReasonCount]
    has_loss: bool
    flagged_numbers: list[int]


def summarize_cards(cards: list[declarations_repository.DeclarationCardRecord]) -> CardSummary:
    counts: dict[str, int] = {}
    for card in cards:
        counts[card.reason] = counts.get(card.reason, 0) + 1
    ordered = sorted(counts.items(), key=lambda item: (item[0] != REASON_LOSS, item[0]))
    return CardSummary(
        card_count=len(cards),
        plate_total=sum(card.plate_quantity for card in cards),
        plates=[card.plate_number for card in cards],
        plate_types=[card.vehicle_type or "" for card in cards],
        reasons=[ReasonCount(reason=reason, count=count) for reason, count in ordered],
        has_loss=requires_notarization(cards),
        flagged_numbers=[card.position + 1 for card in cards if card.review_flags],
    )


def _fmt_date(value: date) -> str:
    return value.strftime("%d/%m/%Y")


def _card_line(conn: psycopg.Connection[DictRow], card: customers_repository.OwnershipCardRecord) -> str:
    owner = customers_repository.get_customer(conn, card.customer_id)
    owner_name = owner.name if owner else f"cliente #{card.customer_id}"
    return (
        f"licencia {card.transit_license}, placa {card.plate_number}, "
        f"a nombre de {owner_name}."
    )


def _name_key(person: dict[str, Any]) -> str:
    return normalize_requested_by(str(person.get("name") or ""))


def flag_details(
    conn: psycopg.Connection[DictRow], declaration: declarations_repository.DeclarationRecord,
    card: declarations_repository.DeclarationCardRecord, cards: list[declarations_repository.DeclarationCardRecord],
) -> list[dict[str, Any]]:
    """One explanation per flag of ONE card, with the real context staff need:
    `[{"flag", "title", "lines"}]`.

    Flags raised by the declarant (a GESTOR's type/document) are copied onto
    every card by the core, so those lines name who they are about
    ("Gestor ...")."""
    owner: dict[str, Any] = card.owner_data or {}
    is_gestor = declaration.acting_as == ACTING_AS_GESTOR
    gestor: dict[str, Any] = declarant_data(declaration) if is_gestor else {}
    plate = clean_plate(card.plate_number)
    license_ = card.transit_license
    details: list[dict[str, Any]] = []

    for flag in card.review_flags:
        lines: list[str] = []
        if flag == FLAG_PLATE_MADE_RECENTLY:
            title = "La placa se fabricó hace menos de 6 meses"
            last = orders_repository.last_fabrication_date(conn, plate)
            if last is not None:
                again = last + relativedelta(months=MIN_MONTHS_BETWEEN_PLATES)
                lines.append(f"Placa {plate}: última fabricación el {_fmt_date(last)}.")
                lines.append(f"Podría fabricarse de nuevo a partir del {_fmt_date(again)}.")
            else:
                lines.append(f"Placa {plate}: ya no hay una fabricación vigente registrada.")
            for order in orders_repository.find_orders_for_plate(conn, plate):
                lines.append(
                    f"Orden {order['order_number']} del {_fmt_date(order['order_date'])} "
                    f"({order['requested_by']})."
                )
        elif flag in (FLAG_CARD_OTHER_OWNER, FLAG_CARD_DATA_MISMATCH):
            if flag == FLAG_CARD_OTHER_OWNER:
                title = "La tarjeta de propiedad ya existe a nombre de otro cliente"
            else:
                title = "La licencia de tránsito y la placa no cuadran entre sí"
            by_license = customers_repository.get_ownership_card_by_transit_license(conn, license_) if license_ else None
            by_plate = customers_repository.get_ownership_card_by_plate_number(conn, plate) if plate else None
            if by_license is not None:
                lines.append(f"Tarjeta existente por licencia: {_card_line(conn, by_license)}")
            else:
                lines.append(f"No existe una tarjeta con la licencia {license_}.")
            if by_plate is not None:
                lines.append(f"Tarjeta existente por placa: {_card_line(conn, by_plate)}")
            else:
                lines.append(f"No existe una tarjeta con la placa {plate}.")
            lines.append(f"Declarado: licencia {license_}, placa {plate}.")
        elif flag == FLAG_CUSTOMER_TYPE_MISMATCH:
            title = "Un cliente existente tiene un tipo distinto al esperado"
            for person, expected, label in ((owner, "CLIENTE", "Propietario/poseedor"),
                                            (gestor, "GESTOR", "Gestor")):
                existing = _known_customer(conn, _person_from_data(person)) if person else None
                if existing is not None and existing.type != expected:
                    lines.append(
                        f"{label} '{existing.name}' ya existe con tipo "
                        f"{existing.type or 'sin definir'}; se esperaba {expected}."
                    )
            if gestor and owner and _name_key(owner) == _name_key(gestor):
                lines.append(
                    f"'{owner.get('name')}' figura como gestor y como propietario/poseedor "
                    "en esta misma declaración."
                )
        elif flag == FLAG_CUSTOMER_DOCUMENT_MISMATCH:
            title = "Un cliente existente con el mismo nombre tiene otro documento"
            for person, label in ((owner, "Propietario/poseedor"), (gestor, "Gestor")):
                existing = _known_customer(conn, _person_from_data(person)) if person else None
                if existing is not None and existing.document_number:
                    lines.append(
                        f"{label} '{existing.name}': documento guardado {existing.document_number}, "
                        f"documento declarado {person.get('document_number') or '—'}."
                    )
            for other in cards:
                other_owner = other.owner_data or {}
                if (
                    other.position < card.position and _name_key(other_owner) == _name_key(owner)
                    and (other_owner.get("document_number") or "") != (owner.get("document_number") or "")
                ):
                    lines.append(
                        f"En la tarjeta {other.position + 1} el mismo nombre '{owner.get('name')}' "
                        f"aparece con el documento {other_owner.get('document_number') or '—'}."
                    )
        else:
            title = flag
        details.append({"flag": flag, "title": title, "lines": lines})
    return details


def set_notarized(
    conn: psycopg.Connection[DictRow], declaration_id: int, user_id: int | None, *, received: bool,
) -> bool:
    """Mark (received=True) or undo (received=False) that the notarized copy
    of an approved PÉRDIDA declaration came back. Returns whether it wrote:
    marking twice keeps the first stamp (who/when it really arrived), and an
    undo of an unmarked declaration changes nothing.

    Raises ValueError (Spanish message, nothing written) when the declaration
    does not exist, is not approved, has no PÉRDIDA card, or -- for the undo --
    was already attended by an order."""
    declaration = declarations_repository.get_declaration(conn, declaration_id)
    if declaration is None:
        raise ValueError("La declaración no existe.")
    cards = declarations_repository.list_declaration_cards(conn, declaration_id)
    if declaration.status != STATUS_APPROVED or not requires_notarization(cards):
        raise ValueError(MSG_NOT_NOTARIZABLE)
    if not received and declaration.production_order_id is not None:
        raise ValueError(MSG_UNDO_ATTENDED)
    if received == (declaration.notarized_received_at is not None):
        return False
    declarations_repository.set_declaration_notarized_received(
        conn, declaration_id, received_by=user_id, received=received,
    )
    return True


# --- file downloads ---------------------------------------------------------
# Used by the JSON API (api.py), which also serves the photos the production order panel shows.

REVIEW_PERMISSION = "declarations.review"
PRODUCTION_VIEW_PERMISSION = "production.view"
# kind -> (DeclarationRecord attribute holding the stored name, mimetype)
# A None mimetype means "a photo": taken from the stored file's extension.
FILE_KINDS = {
    "signature": ("declarant_signature_path", "image/png"),
    "notarized_pdf": ("notarized_pdf_path", "application/pdf"),
    "id_front": ("declarant_id_front_path", None),
    "id_back": ("declarant_id_back_path", None),
}
# side -> DeclarationCardRecord attribute holding the stored name of the card photo
CARD_PHOTO_SIDES = {
    "front": "card_front_path", "back": "card_back_path", "used_plates": "used_plates_photo_path",
}
# The FILE_KINDS production staff may open: only the cédula photos, never the
# signature or the notarized PDF.
ID_PHOTO_KINDS = ("id_front", "id_back")
# The downloads that are not a FILE_KINDS key (see may_download).
DOWNLOAD_CARD_PHOTO = "card_photo"
DOWNLOAD_PDF = "pdf"
DOWNLOAD_PHOTOS_ZIP = "photos_zip"


def order_declarations(
    conn: psycopg.Connection[DictRow], order_id: int,
) -> list[declarations_repository.DeclarationRecord]:
    """The declarations attended by this production order, by id ([] for none)."""
    return declarations_repository.list_declarations_by_production_order(conn, order_id)


def count_to_review(conn: psycopg.Connection[DictRow]) -> int:
    """How many declarations wait for a review (stage to_review)."""
    return declarations_repository.count_declarations_by_stage(conn)[STAGE_TO_REVIEW]


def latest_received(
    conn: psycopg.Connection[DictRow], limit: int,
) -> list[declarations_repository.ReceivedDeclaration]:
    """The latest declarations submitted, newest first."""
    return declarations_repository.latest_received_declarations(conn, limit)


def may_download(*, can_review: bool, can_view_production: bool, linked: bool, download: str) -> bool:
    """Whether a user may open one download of a declaration. `download` is a
    FILE_KINDS key, DOWNLOAD_CARD_PHOTO, DOWNLOAD_PDF or DOWNLOAD_PHOTOS_ZIP;
    `linked` is whether the declaration has a production order.
    declarations.review opens everything; production.view alone opens only
    the cédula and card photos of a linked declaration."""
    if can_review:
        return True
    if not can_view_production or not linked:
        return False
    return download in ID_PHOTO_KINDS or download == DOWNLOAD_CARD_PHOTO


def _photo_entries(
    declaration: declarations_repository.DeclarationRecord, cards: list[declarations_repository.DeclarationCardRecord],
) -> list[tuple[str, str]]:
    """(file name inside the ZIP, stored name) of every photo of a declaration,
    in reading order: the cédula, then each card (front, back, used plates)."""
    entries: list[tuple[str, str]] = []
    for label, stored in (("cedula-frente", declaration.declarant_id_front_path),
                          ("cedula-atras", declaration.declarant_id_back_path)):
        if stored:
            entries.append((label, stored))
    for card in cards:
        plate = clean_plate(card.plate_number) or "sin-placa"
        for label, stored in (("frente", card.card_front_path), ("atras", card.card_back_path),
                              ("placas-usadas", card.used_plates_photo_path)):
            if stored:
                entries.append((f"tarjeta-{card.position + 1}-{plate}-{label}", stored))
    return entries


def build_photos_zip(
    declaration: declarations_repository.DeclarationRecord, cards: list[declarations_repository.DeclarationCardRecord],
) -> bytes | None:
    """Every photo of the declaration (cédula and ownership cards) in one ZIP.
    Stored names are checked with stored_key and read through the storage; a
    photo whose file is gone is skipped; None when there is nothing to download."""
    buffer = io.BytesIO()
    added = 0
    storage = get_storage()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_STORED) as archive:   # JPEG/PNG: no gain from deflate
        for entry_name, stored in _photo_entries(declaration, cards):
            try:
                key = stored_key(stored)
                with storage.open(key) as stream:
                    data = stream.read()
            except (UploadError, FileNotFoundError):
                continue
            extension = key.rsplit(".", 1)[1]
            archive.writestr(f"{entry_name}.{extension}", data)
            added += 1
    return buffer.getvalue() if added else None


def _read_signature(declaration: declarations_repository.DeclarationRecord) -> bytes | None:
    """The declarant's signature PNG, read the same safe way as the file
    download (stored name -> stored_key -> the storage); None when there is
    none or the file is missing/unreadable."""
    if not declaration.declarant_signature_path:
        return None
    try:
        with get_storage().open(stored_key(declaration.declarant_signature_path)) as stream:
            return stream.read()
    except (UploadError, OSError):
        return None


def build_pdf(
    declaration: declarations_repository.DeclarationRecord, cards: list[declarations_repository.DeclarationCardRecord],
    build_declaration_pdf: Callable[..., bytes],
) -> bytes:
    """The sworn declaration as a PDF, with the declarant's signature and
    issued now. The caller hands in pdf.build_declaration_pdf: pdf.py reads
    this module's legal text, so this module can't import it."""
    return build_declaration_pdf(
        declaration=declaration, cards=cards, signature_png=_read_signature(declaration), issued_at=utc_now(),
    )
