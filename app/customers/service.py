"""The customer rules: search, per-type fields and the edit.

The one home of these rules: the JSON API (app/customers/api.py), which the
Next.js /customers screen edits through, and the point of
sale's customer fields (app.orders.service.customer_fields, through
apply_type_rules) all use them. Nothing here commits; the caller does (see
app/shared/db.py).
"""

from __future__ import annotations

from collections.abc import Callable, Collection, Mapping
from dataclasses import dataclass
from types import EllipsisType

import psycopg
from psycopg.rows import DictRow

from app.customers import repository
from app.customers.repository import CustomerRecord, CustomerRef
from app.shared.cities import require_city
from app.shared.normalize import (
    CUSTOMER_TYPES,
    DOCUMENT_RELATIONS,
    DOCUMENT_TYPES,
    fold,
    normalize_choice,
    normalize_requested_by,
)
from app.shared.normalize_fields import (
    document_search_key,
    normalize_document_number,
    normalize_email,
    normalize_phone,
)
from app.shared.normalize_text import upper_text

MSG_NAME_REQUIRED = "El nombre no puede quedar vacío."
MSG_INVALID_TYPE = "El tipo de cliente no es válido. Elige uno de la lista."
MSG_INVALID_DOCUMENT_TYPE = "El tipo de documento no es válido. Elige uno de la lista."
MSG_INVALID_DOCUMENT_RELATION = "La relación con el documento no es válida. Elige una de la lista."
MSG_DOCUMENT_TYPE_REQUIRED = "Elige el tipo de documento para este número."
MSG_PORTAL_TYPE = (
    "Solo los clientes de tipo GESTOR, EMPRESA o TRÁNSITO pueden tener acceso al portal. "
    "Cambia el tipo del cliente si corresponde."
)
MSG_PORTAL_DOCUMENT = "Este cliente necesita tipo y número de documento antes de tener acceso al portal."
MSG_PARENT_SELF = "Un cliente no puede pertenecer a sí mismo."
MSG_PARENT_NOT_FOUND = "No encontramos esa empresa. Elígela de la lista."
MSG_PARENT_HAS_MEMBERS = "Este cliente ya tiene personas a su nombre: no puede pertenecer a otra empresa."

# The columns an edit may change (every customers column but id).
EDITABLE_FIELDS = (
    "name", "type", "document_type", "document_number", "document_relation",
    "phone", "email", "address", "neighborhood", "municipality",
)
# Closed vocabularies: column -> (allowed values, message for anything else).
_CHOICE_FIELDS: dict[str, tuple[tuple[str, ...], str]] = {
    "type": (CUSTOMER_TYPES, MSG_INVALID_TYPE),
    "document_type": (DOCUMENT_TYPES, MSG_INVALID_DOCUMENT_TYPE),
    "document_relation": (DOCUMENT_RELATIONS, MSG_INVALID_DOCUMENT_RELATION),
}
# Customer types whose staff may get portal users.
PORTAL_TYPES = ("GESTOR", "EMPRESA", "TRÁNSITO")
# Customer types that keep address/neighborhood/municipality.
PERSON_FIELD_TYPES = ("GESTOR", "CLIENTE")
PERSON_FIELDS = ("address", "neighborhood", "municipality")


class CustomerNotFoundError(LookupError):
    """No customer has that id."""


class InvalidFilterError(ValueError):
    """The `type` filter of search_customers is not a CUSTOMER_TYPES value."""


class CustomerValidationError(ValueError):
    """The edit has bad fields; `fields` maps each to its Spanish message."""

    def __init__(self, fields: dict[str, str]) -> None:
        super().__init__(", ".join(sorted(fields)))
        self.fields = fields


class CustomerNameExistsError(ValueError):
    """Another customer already has the canonical `name`."""

    def __init__(self, name: str) -> None:
        super().__init__(name)
        self.name = name

    @property
    def message(self) -> str:
        return f"Ya existe otro cliente con el nombre '{self.name}'."


def get_customer(conn: psycopg.Connection[DictRow], customer_id: int) -> CustomerRecord | None:
    """One customer by id, or None (the portal account's customer, for
    GET /api/auth/me)."""
    return repository.get_customer(conn, customer_id)


@dataclass
class CustomerDetail:
    customer: CustomerRecord
    members: list[CustomerRef]
    billing: CustomerRecord


def customer_detail(conn: psycopg.Connection[DictRow], customer_id: int) -> CustomerDetail | None:
    customer = repository.get_customer(conn, customer_id)
    if customer is None:
        return None
    return CustomerDetail(customer, repository.list_members(conn, customer_id), billing_customer(conn, customer))


def parent_of(customer: CustomerRecord) -> CustomerRef | None:
    if customer.parent_customer_id is None or customer.parent_name is None:
        return None
    return CustomerRef(customer.parent_customer_id, customer.parent_name)


def group_company(conn: psycopg.Connection[DictRow], customer: CustomerRecord) -> CustomerRef | None:
    parent = parent_of(customer)
    if parent is not None:
        return parent
    if customer.type == "EMPRESA" or repository.list_members(conn, customer.id):
        return CustomerRef(customer.id, customer.name)
    return None


def billing_customer(conn: psycopg.Connection[DictRow], customer: CustomerRecord) -> CustomerRecord:
    if customer.parent_customer_id is None or not customer.uses_parent_document:
        return customer
    return repository.get_customer(conn, customer.parent_customer_id) or customer


def parent_problem(
    conn: psycopg.Connection[DictRow], parent_customer_id: int, *, customer_id: int | None = None,
) -> str | None:
    if parent_customer_id == customer_id:
        return MSG_PARENT_SELF
    repository.lock_customers(conn, [i for i in (parent_customer_id, customer_id) if i is not None])
    parent = repository.get_customer(conn, parent_customer_id)
    if parent is None:
        return MSG_PARENT_NOT_FOUND
    if parent.parent_name is not None:
        return f"{parent.name} ya pertenece a {parent.parent_name}. Elige esa empresa."
    if customer_id is not None and repository.list_members(conn, customer_id):
        return MSG_PARENT_HAS_MEMBERS
    return None


def portal_ineligibility(customer: CustomerRecord) -> str | None:
    """None when the customer may get portal users (a PORTAL_TYPES type and
    both document type and number), else the Spanish reason, the type
    first."""
    if customer.type not in PORTAL_TYPES:
        return MSG_PORTAL_TYPE
    if not customer.document_type or not customer.document_number:
        return MSG_PORTAL_DOCUMENT
    return None


def search_customers(
    conn: psycopg.Connection[DictRow], q: str | None, type: str | None,
) -> list[CustomerRecord]:
    """Every customer, ordered by name, of `type` (any CUSTOMER_TYPES spelling,
    case- and accent-insensitive; blank means every type) whose name or
    document number contains `q`, also case- and accent-insensitively
    (blank means every customer). Filtered in Python over list_customers: a
    few hundred rows, and Postgres has no unaccent here. An unknown `type`
    raises InvalidFilterError."""
    customer_type = None
    if type and type.strip():
        customer_type = normalize_choice(type, CUSTOMER_TYPES)
        if customer_type is None:
            raise InvalidFilterError(type)
    needle = fold(q or "")
    document_needle = document_search_key(q) if any(ch.isdigit() for ch in needle) else ""
    rows = repository.list_customers(conn)
    aliases = repository.list_aliases(conn) if needle else {}
    return [
        c for c in rows
        if (customer_type is None or c.type == customer_type)
        and (not needle or needle in fold(c.name) or needle in fold(c.document_number or "")
             or any(needle in fold(alias) for alias in aliases.get(c.id, ()))
             or (document_needle and document_needle in document_search_key(c.document_number)))
    ]


def apply_type_rules(fields: Mapping[str, str | None]) -> dict[str, str | None]:
    """The per-type rule: TRÁNSITO, EMPRESA and an unclassified customer keep
    only name, document type/number, phone and email; document_relation
    (Propietario/Poseedor) is kept only for CLIENTE and
    address/neighborhood/municipality only for GESTOR or CLIENTE. Returns a
    copy of `fields` (which must hold `type`) with the others set to None."""
    customer_type = fields["type"]
    cleared = dict(fields)
    if customer_type != "CLIENTE" and "document_relation" in cleared:
        cleared["document_relation"] = None
    if customer_type not in PERSON_FIELD_TYPES:
        for key in PERSON_FIELDS:
            if key in cleared:
                cleared[key] = None
    return cleared


def _clean(value: str | None) -> str | None:
    """Strip; None or blank -> None."""
    if value is None:
        return None
    return value.strip() or None


def _validate(fields: dict[str, str | None]) -> dict[str, str]:
    """One Spanish message per bad field of a merged customer: a missing name,
    a closed-vocabulary value that doesn't match its list, or a document
    number with no document type (a type with no number is fine). Rewrites every
    vocabulary value it accepts to its canonical spelling, in place."""
    errors: dict[str, str] = {}
    if not fields["name"]:
        errors["name"] = MSG_NAME_REQUIRED
    for key, (allowed, message) in _CHOICE_FIELDS.items():
        value = fields[key]
        if value is None:
            continue
        canonical = normalize_choice(value, allowed)
        if canonical is None:
            errors[key] = message
        else:
            fields[key] = canonical
    if fields["document_number"] and fields["document_type"] is None and "document_type" not in errors:
        errors["document_type"] = MSG_DOCUMENT_TYPE_REQUIRED
    return errors


_TEXT_NORMALIZERS: dict[str, Callable[[str | None], str | None]] = {
    "phone": normalize_phone,
    "email": normalize_email,
    "address": upper_text,
    "neighborhood": upper_text,
    "municipality": require_city,
}


def _normalize_changed(fields: dict[str, str | None], changed: Collection[str]) -> dict[str, str]:
    errors: dict[str, str] = {}
    normalizers = {name: normalize for name, normalize in _TEXT_NORMALIZERS.items() if name in changed}
    if {"document_type", "document_number"} & set(changed):
        document_type = fields["document_type"]
        normalizers["document_number"] = lambda value: normalize_document_number(document_type, value)
    for name, normalize in normalizers.items():
        try:
            fields[name] = normalize(fields[name])
        except ValueError as exc:
            errors[name] = str(exc)
    return errors


def update_customer(
    conn: psycopg.Connection[DictRow], customer_id: int, changes: Mapping[str, str | None], *,
    parent_customer_id: int | None | EllipsisType = ...,
) -> CustomerRecord:
    """Apply `changes` (EDITABLE_FIELDS keys) to a customer and return it as
    stored. An omitted key keeps the stored value; None or a blank string
    clears it; other strings are stripped. The merged customer is validated
    (CustomerValidationError with every bad field), the type rules are
    applied and the name is canonicalized with normalize_requested_by before
    repository.update_customer overwrites the row. Raises
    CustomerNotFoundError for an unknown id and CustomerNameExistsError when
    another customer has the canonical name (the connection is then in a
    failed transaction: leave the `with db.get_conn()` block). Never commits."""
    existing = repository.get_customer(conn, customer_id)
    if existing is None:
        raise CustomerNotFoundError(customer_id)
    merged: dict[str, str | None] = {key: getattr(existing, key) for key in EDITABLE_FIELDS}
    for key, value in changes.items():
        if key not in EDITABLE_FIELDS:
            raise ValueError(f"not an editable customer field: {key}")
        merged[key] = _clean(value)

    errors = _validate(merged)
    merged = apply_type_rules(merged)
    changed = {key for key in EDITABLE_FIELDS if merged[key] != getattr(existing, key)}
    errors = _normalize_changed(merged, changed) | errors
    if isinstance(parent_customer_id, int) and parent_customer_id != existing.parent_customer_id:
        problem = parent_problem(conn, parent_customer_id, customer_id=customer_id)
        if problem:
            errors["parent_customer_id"] = problem
    if errors:
        raise CustomerValidationError(errors)
    name = merged.pop("name")
    assert name is not None, "_validate rejects a missing name"
    canonical = normalize_requested_by(name)
    try:
        repository.update_customer(conn, customer_id, name=canonical, **merged)
    except psycopg.errors.UniqueViolation as exc:
        raise CustomerNameExistsError(canonical) from exc
    if not isinstance(parent_customer_id, EllipsisType):
        repository.set_parent(conn, customer_id, parent_customer_id)
    updated = repository.get_customer(conn, customer_id)
    assert updated is not None, "the row was just updated"
    return updated
