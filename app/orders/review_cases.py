from __future__ import annotations

from collections import defaultdict
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any, Literal, get_args

import psycopg
from psycopg.rows import DictRow

from app.customers import repository as customers_repository
from app.customers import service as customers_service
from app.inventory import repository as inventory_repository
from app.inventory.service import MAX_QUANTITY
from app.orders.repository import review_cases as repository
from app.orders.repository.orders import find_orders_by_number
from app.orders.repository.review_cases import CaseCustomer, CaseOrder, CasePlate, Decision
from app.shared.change_log import log_change
from app.shared.cities import CITIES, require_city
from app.shared.normalize_fields import document_search_key, normalize_order_number, normalize_phone

Connection = psycopg.Connection[DictRow]

CaseKind = Literal[
    "invalid_order_number", "repeated_order_number", "unknown_city", "plate_quantity", "shared_document",
    "invalid_phone",
]
CaseDecision = Literal["accepted", "postponed"]
CASE_KINDS: tuple[CaseKind, ...] = get_args(CaseKind)
CUSTOMER_KINDS: frozenset[CaseKind] = frozenset({"shared_document", "invalid_phone"})
CORRECTABLE_FIELDS: dict[CaseKind, frozenset[str]] = {
    "invalid_order_number": frozenset({"order_number"}),
    "repeated_order_number": frozenset({"order_number"}),
    "unknown_city": frozenset({"city"}),
    "plate_quantity": frozenset({"quantity", "city"}),
    "shared_document": frozenset({"document_number"}),
    "invalid_phone": frozenset({"phone"}),
}

MSG_CASE_NOT_FOUND = "Este caso ya no está en la revisión."
MSG_CASE_CHANGED = "Los datos de este caso cambiaron mientras lo revisabas. Míralo de nuevo antes de decidir."
MSG_ORDER_NUMBER_SAME = "Este pedido ya tiene ese número. Escribe uno distinto."
MSG_CITY_REQUIRED = "Elige la ciudad de la lista."
MSG_QUANTITY = "Escribe un número entero de 1 a 100.000."


class CaseNotFoundError(LookupError):
    pass


class CaseChangedError(ValueError):
    pass


class InvalidCorrectionError(ValueError):
    pass


class CorrectionFieldsError(ValueError):
    def __init__(self, fields: dict[str, str]) -> None:
        super().__init__(", ".join(sorted(fields)))
        self.fields = fields


@dataclass
class DetectedCase:
    kind: CaseKind
    subject: str
    value: str
    fingerprint: str
    order_ids: list[int] = field(default_factory=list)
    customer_ids: list[int] = field(default_factory=list)
    plate_id: int | None = None

    @property
    def key(self) -> str:
        return f"{self.kind}:{self.subject}"

    @property
    def target_ids(self) -> list[int]:
        if self.plate_id is not None:
            return [self.plate_id]
        return self.customer_ids or self.order_ids


@dataclass
class ReviewCase:
    key: str
    kind: CaseKind
    value: str
    fingerprint: str
    hint: str | None
    is_postponed: bool
    plate_id: int | None
    orders: list[CaseOrder]
    customers: list[CaseCustomer]


def _joined(ids: list[int]) -> str:
    return ",".join(str(i) for i in ids)


def _order_number_cases(conn: Connection) -> list[DetectedCase]:
    cases = []
    for number in repository.doubtful_order_numbers(conn):
        value, ids = number.order_number, number.order_ids
        if number.is_valid:
            cases.append(DetectedCase("repeated_order_number", value, value, _joined(sorted(ids)), order_ids=ids))
        else:
            cases.extend(DetectedCase("invalid_order_number", str(i), value, value, order_ids=[i]) for i in ids)
    return cases


def _plate_case(kind: CaseKind, plate: CasePlate) -> DetectedCase:
    city = plate.city or ""
    is_city = kind == "unknown_city"
    return DetectedCase(
        kind, str(plate.id), city if is_city else str(plate.quantity), city if is_city else f"{plate.quantity}|{city}",
        order_ids=[plate.order_id], plate_id=plate.id,
    )


def _plate_cases(conn: Connection, hints: Mapping[str, str]) -> list[DetectedCase]:
    prefix = "plate_quantity:"
    hinted = {int(key.removeprefix(prefix)) for key in hints if key.startswith(prefix)}
    plates = repository.doubtful_plates(conn, CITIES, hinted)
    return [
        *(_plate_case("unknown_city", plate) for plate in plates if plate.city and plate.city not in CITIES),
        *(_plate_case("plate_quantity", plate) for plate in plates if plate.id in hinted),
    ]


def _is_valid_phone(phone: str) -> bool:
    try:
        return normalize_phone(phone) == phone
    except ValueError:
        return False


def _customer_cases(conn: Connection) -> list[DetectedCase]:
    customers = customers_repository.list_customers(conn)
    by_document: dict[str, list[customers_repository.CustomerRecord]] = defaultdict(list)
    for customer in customers:
        if customer.document_number:
            by_document[document_search_key(customer.document_number)].append(customer)
    shared = []
    for document, holders in by_document.items():
        companies = {holder.parent_customer_id or holder.id for holder in holders}
        if len(companies) < 2:
            continue
        ids = sorted(holder.id for holder in holders)
        shared.append(DetectedCase(
            "shared_document", str(ids[0]), holders[0].document_number or "", f"{document}|{_joined(ids)}",
            customer_ids=ids,
        ))
    phones = [
        DetectedCase("invalid_phone", str(c.id), c.phone, c.phone, customer_ids=[c.id])
        for c in customers if c.phone and not _is_valid_phone(c.phone)
    ]
    return shared + phones


def _detect(conn: Connection, hints: Mapping[str, str]) -> list[DetectedCase]:
    return [*_order_number_cases(conn), *_plate_cases(conn, hints), *_customer_cases(conn)]


def _applies(decision: Decision | None, case: DetectedCase, wanted: CaseDecision) -> bool:
    return decision is not None and decision.decision == wanted and decision.fingerprint == case.fingerprint


def _open_cases(
    conn: Connection, hints: Mapping[str, str], decisions: Mapping[str, Decision],
) -> list[tuple[DetectedCase, bool]]:
    pending = [
        (case, _applies(decisions.get(case.key), case, "postponed"))
        for case in _detect(conn, hints)
        if not _applies(decisions.get(case.key), case, "accepted")
    ]
    return sorted(pending, key=lambda item: item[1])


def count_open_cases(conn: Connection) -> int:
    return len(_open_cases(conn, *repository.review_notes(conn)))


def list_cases(conn: Connection) -> list[ReviewCase]:
    hints, decisions = repository.review_notes(conn)
    pending = _open_cases(conn, hints, decisions)
    orders = repository.case_orders(conn, {i for case, _ in pending for i in case.order_ids})
    customers = repository.case_customers(conn, {i for case, _ in pending for i in case.customer_ids})
    return [
        ReviewCase(
            key=case.key, kind=case.kind, value=case.value, fingerprint=case.fingerprint, hint=hints.get(case.key),
            is_postponed=is_postponed, plate_id=case.plate_id,
            orders=[orders[i] for i in case.order_ids], customers=[customers[i] for i in case.customer_ids],
        )
        for case, is_postponed in pending
    ]


def _current_case(conn: Connection, key: str, fingerprint: str) -> DetectedCase:
    repository.lock_review(conn)
    hints, _ = repository.review_notes(conn)
    case = next((case for case in _detect(conn, hints) if case.key == key), None)
    if case is None:
        raise CaseNotFoundError(key)
    if case.fingerprint != fingerprint:
        raise CaseChangedError(key)
    return case


def decide(conn: Connection, key: str, fingerprint: str, decision: CaseDecision | None, *, user_id: int) -> None:
    case = _current_case(conn, key, fingerprint)
    if decision is None:
        repository.delete_decision(conn, case.key)
    else:
        repository.save_decision(conn, Decision(case.key, case.fingerprint, decision), decided_by=user_id)


def is_customer_case(key: str) -> bool:
    return any(key.startswith(f"{kind}:") for kind in CUSTOMER_KINDS)


def _correct_order_number(conn: Connection, case: DetectedCase, order_id: int, value: str | None, user_id: int) -> None:
    try:
        number = normalize_order_number(value)
    except ValueError as exc:
        raise CorrectionFieldsError({"order_number": str(exc)}) from exc
    if number == case.value:
        raise CorrectionFieldsError({"order_number": MSG_ORDER_NUMBER_SAME})
    taken = find_orders_by_number(conn, number)
    if taken:
        raise CorrectionFieldsError({
            "order_number": f"El N.º {number} ya es de otro pedido, de {taken[0].requested_by}. Escribe uno libre.",
        })
    repository.set_order_number(conn, order_id, number)
    log_change(conn, "production_orders", order_id, "order_number", case.value, number, changed_by=user_id)


def _checked_plate_changes(changes: Mapping[str, Any]) -> dict[str, Any]:
    checked: dict[str, Any] = {}
    errors: dict[str, str] = {}
    if "quantity" in changes:
        quantity = changes["quantity"]
        if isinstance(quantity, bool) or not isinstance(quantity, int) or not 1 <= quantity <= MAX_QUANTITY:
            errors["quantity"] = MSG_QUANTITY
        checked["quantity"] = quantity
    if "city" in changes:
        try:
            checked["city"] = require_city(changes["city"])
        except ValueError as exc:
            errors["city"] = str(exc)
        if checked.get("city") is None and "city" not in errors:
            errors["city"] = MSG_CITY_REQUIRED
    if errors:
        raise CorrectionFieldsError(errors)
    return checked


def _correct_plate(conn: Connection, case: DetectedCase, changes: Mapping[str, Any], user_id: int) -> None:
    checked = _checked_plate_changes(changes)
    [plate] = repository.plates_by_id(conn, case.target_ids)
    if "city" in checked and checked["city"] != plate.city:
        repository.set_plate_city(conn, plate.id, checked["city"])
        log_change(conn, "plates", plate.id, "city", plate.city, checked["city"], changed_by=user_id)
    if "quantity" in checked and checked["quantity"] != plate.quantity:
        repository.set_plate_quantity(conn, plate.id, checked["quantity"])
        log_change(conn, "plates", plate.id, "quantity", plate.quantity, checked["quantity"], changed_by=user_id)
        inventory_repository.recalc_inventory(conn)
    if case.kind == "plate_quantity":
        [corrected] = repository.plates_by_id(conn, case.target_ids)
        fingerprint = _plate_case(case.kind, corrected).fingerprint
        repository.save_decision(conn, Decision(case.key, fingerprint, "accepted"), decided_by=user_id)


def _correct_customer(conn: Connection, customer_id: int, column: str, value: str | None, user_id: int) -> None:
    before = customers_repository.get_customer(conn, customer_id)
    try:
        after = customers_service.update_customer(conn, customer_id, {column: value})
    except customers_service.CustomerValidationError as exc:
        raise CorrectionFieldsError(exc.fields) from exc
    log_change(
        conn, "customers", customer_id, column, getattr(before, column), getattr(after, column), changed_by=user_id,
    )


def correct(
    conn: Connection, key: str, fingerprint: str, target_id: int, changes: Mapping[str, Any], *, user_id: int,
) -> None:
    case = _current_case(conn, key, fingerprint)
    if not changes or not set(changes) <= CORRECTABLE_FIELDS[case.kind] or target_id not in case.target_ids:
        raise InvalidCorrectionError(key)
    if "order_number" in changes:
        _correct_order_number(conn, case, target_id, changes["order_number"], user_id)
    elif case.kind in CUSTOMER_KINDS:
        [(column, value)] = changes.items()
        _correct_customer(conn, target_id, column, value, user_id)
    else:
        _correct_plate(conn, case, changes, user_id)
