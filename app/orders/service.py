"""The single ingestion backend: process_rows().

Every door (paste-JSON, image->API, Excel migration) converges here. Given a
list of ExtractedRow, this normalizes them, detects duplicates, groups by
order_number, inserts production_orders + plates, recomputes
inventory_categories, and returns a Summary.

process_rows/replace_order/find_duplicate_plate_numbers all take `conn` as
their first parameter (Fase 1d) -- they read/write through an already-open
connection the CALLER owns, exactly like every repository function, and
never commit/rollback it themselves. Before Fase 1d each of the three opened
its OWN `db.get_conn()` internally, which meant a single logical operation
(e.g. saving an order: check duplicates, then insert) actually ran across
multiple separate transactions -- not atomic, and the kind of bug that gets
more expensive to keep doing wrong once real money (unit_price) is on the
line. See tests/core/test_ingestion.py's atomicity test for the specific
failure mode this closes.

create_order() is the one save flow of a point-of-sale order, run by POST
/api/orders: the declaration check, the customer document rule, the header and line rules, the order-number collision and
plate duplicate checks, the customer, then process_rows/replace_order and the
declaration link, all on the caller's connection. Each refusal is its own
exception (OrderValidationError, OrderNumberExistsError, DuplicatePlatesError,
DeclarationUnusableError, OrderDeliveredError) the API maps to its own
answer.

update_order() and delete_order() are likewise the only ways to edit or
delete a saved order, for PUT/DELETE /api/orders/<id>: both raise OrderNotFoundError for an unknown order,
update_order raises OrderValidationError before its first write, and
delete_order raises OrderDeliveredError for an order delivered with a
signature.

update_plate() and delete_plate() are the only edit and delete of a single
plate, and mark_plate() sets or clears its review flag: PATCH/DELETE
/api/plates/<id> run them (the PATCH edit through edit_plate(), which checks
the changes first), and each raises PlateNotFoundError for an unknown plate. review_plates() and review_plate()
are the reads of /api/plates.

The orders JSON API's reads live here too (app/orders/api.py): search_orders
parses its list filters (InvalidFilterError on a bad one), get_order_detail
gathers one order with its production and declarations data through those
domains' services, and export_orders builds the list's Excel workbook. Money
is given as whole pesos (pesos). order_progress is the customer portal's
read of how far its pedidos' orders are.
"""

from __future__ import annotations

import io
import logging
import re
from collections import Counter, defaultdict
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, TypeVar

import psycopg
from openpyxl import Workbook
from psycopg.rows import DictRow
from pydantic import BaseModel

from app.customers import repository as customers_repository
from app.customers.service import apply_type_rules, billing_customer, group_company, parent_of, parent_problem
from app.declarations import repository as declarations_repository
from app.declarations import service as declarations_service
from app.declarations.repository import (
    STATUS_APPROVED,
    STATUS_PENDING_REVIEW,
    DeclarationCardRecord,
    DeclarationRecord,
    requires_notarization,
)
from app.inventory import repository as inventory_repository
from app.inventory.service import MAX_QUANTITY
from app.orders import repository as orders_repository
from app.orders.customer_pedidos import (
    MSG_CUSTOMER_PEDIDO_WITH_OTHER_SOURCE,
    attend_customer_pedido,
    usable_customer_pedido,
)
from app.orders.repository import review_cases as review_cases_repository
from app.pricing import repository as pricing_repository
from app.production import service as production_service
from app.production.repository import PRODUCTION_STATUSES, STATUS_DELIVERED
from app.shared.change_log import log_change
from app.shared.cities import cities_by_use, require_city
from app.shared.models import ExtractedRow
from app.shared.normalize import (
    CUSTOMER_TYPES,
    DOCUMENT_RELATIONS,
    DOCUMENT_TYPES,
    PAYMENT_METHODS,
    PLATE_TYPES,
    REASONS,
    RECEIPT_TYPES,
    clean_plate,
    inventory_category,
    is_real_plate,
    normalize_choice,
    normalize_requested_by,
    normalize_row,
    validate_plate,
)
from app.shared.normalize_fields import (
    document_search_key,
    normalize_client_order_number,
    normalize_document_number,
    normalize_email,
    normalize_order_number,
    normalize_phone,
    normalize_receipt_number,
)
from app.shared.normalize_text import upper_text
from app.shared.timezones import BOGOTA_TZ
from app.siigo import config as siigo_config

T = TypeVar("T")


class OrderDeliveredError(ValueError):
    """replace_order or delete_order would delete an order delivered with a
    signature; the message is the Spanish one for the staff."""


class OrderNotFoundError(Exception):
    """update_order or delete_order got the id of no order."""


class PlateNotFoundError(Exception):
    """update_plate, edit_plate, mark_plate or delete_plate got the id of no plate."""


class Summary(BaseModel):
    orders_inserted: int = 0
    plates_inserted: int = 0
    blank_preparations: int = 0
    possible_duplicates: int = 0
    voided: int = 0
    plate_annulled: int = 0
    batch_replacements: int = 0
    review_notes: list[str] = []
    # Only set by replace_order() (process_rows never deletes anything):
    # how many pre-existing production_orders rows sharing the submitted
    # order_number got fused away, and how many of their plates went with them.
    orders_replaced: int = 0
    plates_deleted: int = 0
    # The production_orders ids this call inserted, in insert order
    # (create_order links a declaration to the one it created).
    order_ids: list[int] = []


def is_alistado(row: ExtractedRow) -> bool:
    """ALISTAMIENTO rows record blanks prepared, not plates produced.

    In the data the marker is in SOLICITADO POR (requested_by); a few rows also
    carry it in ALISTADO POR (prepared_by). We check both so it's never missed.
    """
    return _names_alistamiento(row.requested_by) or _names_alistamiento(row.prepared_by)


def _names_alistamiento(value: str | None) -> bool:
    return "ALISTAM" in (value or "").upper()


def _dedup_candidates(rows: list[ExtractedRow]) -> tuple[set[str], Counter[str]]:
    """Real (non-voided) plate_numbers among `rows`, as both a set (candidates
    to check against the DB via orders_repository.existing_plate_numbers) and a Counter (to
    catch a number repeated more than once within the same batch, which is
    suspicious even if it's never been seen before).

    "Real" means is_real_plate(r.plate_number) and not r.is_voided --
    samples/serials/INGSE placeholders repeat legitimately and are never
    duplicates, and a voided line was never actually produced. This exact
    filter used to be copied across 6 separate comprehensions in this module
    (find_duplicate_plate_numbers/process_rows/replace_order each computed
    both a live_candidates set AND a batch_counts Counter from it
    separately); the two remaining copies are each function's own per-row
    `is_dup` check just below, which needs the same filter combined with
    already_present/batch_counts and so isn't naturally expressed here.
    """
    real_numbers = [r.plate_number for r in rows if is_real_plate(r.plate_number) and not r.is_voided]
    return set(real_numbers), Counter(real_numbers)


def _count_row(summary: Summary, row: ExtractedRow, is_dup: bool) -> None:
    """Update summary's per-inserted-row counters -- this whole block used to
    be duplicated between process_rows and replace_order."""
    summary.plates_inserted += 1
    if is_dup:
        summary.possible_duplicates += 1
    if row.is_voided:
        summary.voided += 1
    if row.is_plate_annulled:
        summary.plate_annulled += 1
    if row.is_batch_replacement:
        summary.batch_replacements += 1


# Fase 2 (POS): fields meant to carry ONE real value per order/pedido, even
# though every row in the group repeats them (same as requested_by always
# has). If a group's rows disagree on one of these it's a data smell worth a
# human's second look -- generalizes the review-note check that used to
# exist for requested_by alone. `requested_by` doubles as the "resolved to
# the same customer" check: customer_id comes from
# customers_repository.resolve_or_create_customer(head.requested_by), keyed off this exact
# field, so rows agreeing here also resolve to one customer.
# reason/vehicle_brand/unit_price are deliberately EXCLUDED -- those are
# genuinely per-line (a vehicle brand belongs to one plate/vehicle, not the
# whole order), so per-row differences there are normal, not a smell.
_ORDER_LEVEL_FIELDS: tuple[str, ...] = (
    "requested_by",
    "receipt_type",
    "receipt_number",
    "payment_method",
    "tracking_number",
    "client_order_number",
    "delivery_date",
    "payment_date",
    "dispatched_by",
    "received_by",
    "notes",
)


def _order_level_mismatches(order_number: str, group: list[ExtractedRow]) -> list[str]:
    """One review_notes message per field in _ORDER_LEVEL_FIELDS that
    disagrees across `group`."""
    return [
        f"Order {order_number}: multiple {field} values in the same order."
        for field in _ORDER_LEVEL_FIELDS
        if len({getattr(r, field) for r in group}) > 1
    ]


def _snapshot_unit_price(row: ExtractedRow, prices: dict[str, Decimal]) -> ExtractedRow:
    """New plate, insert-time unit_price fallback (the first case of the
    re-snapshot rule -- see docs/DATABASE.md / app/orders/repository/plates.py's
    _resnapshot_unit_price for the other two, which apply on EDIT instead).

    If `row` already carries a unit_price (the point of sale always sends one,
    pre-filled from the current tariff and left editable -- real
    prices vary by negotiated discount), it's kept verbatim. Only a row with
    no unit_price at all (e.g. the historical Excel migration door, which
    never sets one) falls back to the CURRENT suggested tariff for its
    plate_type, taken from `prices` (a single pricing_repository.current_prices(conn)
    snapshot shared by the whole batch, not re-queried per row). Stays None
    if that type has no configured tariff yet -- never a silent 0.
    """
    if row.unit_price is not None:
        return row
    return row.model_copy(update={"unit_price": prices.get(row.plate_type)})


def find_duplicate_plate_numbers(
    conn: psycopg.Connection[DictRow], rows: list[ExtractedRow]
) -> set[str]:
    """Read-only: which plate_numbers in this batch would be flagged
    is_possible_duplicate if inserted right now (already in the DB, or
    repeated within the batch itself). Mirrors process_rows' own detection
    logic without writing anything — used by create_order to warn
    before saving, not just after.
    """
    normalized = [normalize_row(r) for r in rows]
    plate_rows = [r for r in normalized if not is_alistado(r)]
    live_candidates, batch_counts = _dedup_candidates(plate_rows)
    already_present = orders_repository.existing_plate_numbers(conn, live_candidates)
    return {pn for pn in live_candidates if pn in already_present or batch_counts[pn] > 1}


def process_rows(
    conn: psycopg.Connection[DictRow], rows: list[ExtractedRow], created_by: int | None = None
) -> Summary:
    """Normalize, dedup, insert, and recalc inventory for a batch of rows.

    Runs entirely through `conn`, which the caller owns: it neither commits
    nor rolls back, so `with db.get_conn() as conn: process_rows(conn, rows)`
    lands the whole batch atomically -- either everything below commits
    together on a clean exit, or nothing does.

    created_by (Fase 2) is the id of the logged-in user who triggered this
    save (the access token's user id) -> production_orders.created_by. Defaults to
    None so the historical Excel migration (app/migrate.py, which has no
    notion of a logged-in user) and any other caller not yet updated keep
    working unchanged.
    """
    normalized = [normalize_row(r) for r in rows]

    # Split ALISTAMIENTO (blanks prepared) from plate rows.
    alistado_rows = [r for r in normalized if is_alistado(r)]
    plate_rows = [r for r in normalized if not is_alistado(r)]

    # Plate numbers appearing more than once within this same batch are also
    # suspicious, not just ones already in the DB. Only real plate identifiers
    # count — samples/serials/INGSE repeat legitimately and are not duplicates.
    live_candidates, batch_counts = _dedup_candidates(plate_rows)

    summary = Summary()

    # ALISTAMIENTO -> blank_preparations (feed inventory.prepared). category
    # is the inventory MATERIAL (3 values), NOT the granular plate TYPE (7
    # values) this row's plate_type actually holds -- must go through
    # normalize.inventory_category() to map between the two namespaces (see
    # docs/DATABASE.md); passing plate_type straight through was a bug (dead
    # code in practice, since real ALISTAMIENTO rows never reach here with a
    # mismatched value, but fixed while this block was already being
    # touched). ORNAMENTAL has no material (inventory_category ->None) and
    # genuinely can't be prepared as a blank -- raise instead of writing a
    # NULL into a NOT NULL column.
    for r in alistado_rows:
        category = inventory_category(r.plate_type)
        if category is None:
            raise ValueError(
                f"No se puede registrar alistamiento para el tipo '{r.plate_type}' "
                "(no tiene material de inventario asociado)."
            )
        inventory_repository.insert_blank_preparation(
            conn,
            prep_date=r.order_date,
            category=category,
            quantity=r.quantity,
            prepared_by=r.prepared_by,
        )
        summary.blank_preparations += 1

    already_present = orders_repository.existing_plate_numbers(conn, live_candidates)

    # One current-tariff snapshot for the whole batch (Fase 2) -- applied
    # per row below as a fallback only for rows with no unit_price of their
    # own (see _snapshot_unit_price).
    prices = pricing_repository.current_prices(conn)

    # Group plate rows by order_number, preserving order.
    groups: dict[str, list[ExtractedRow]] = defaultdict(list)
    for r in plate_rows:
        groups[r.order_number].append(r)

    for order_number, group in groups.items():
        head = group[0]
        customer_id = customers_repository.resolve_or_create_customer(conn, head.requested_by)
        order_id = orders_repository.insert_order(conn, row=head, customer_id=customer_id, created_by=created_by)
        summary.orders_inserted += 1
        summary.order_ids.append(order_id)

        summary.review_notes.extend(_order_level_mismatches(order_number, group))

        for r in group:
            is_dup = bool(
                is_real_plate(r.plate_number)
                and not r.is_voided
                and (r.plate_number in already_present or batch_counts[r.plate_number] > 1)
            )
            priced = _snapshot_unit_price(r, prices)
            orders_repository.insert_plate(conn, order_id=order_id, row=priced, is_possible_duplicate=is_dup)
            _count_row(summary, priced, is_dup)

    inventory_repository.recalc_inventory(conn)

    return summary


def replace_order(
    conn: psycopg.Connection[DictRow], order_number: str, rows: list[ExtractedRow],
    created_by: int | None = None,
) -> Summary:
    """Fuse-replace every existing order under `order_number` with one fresh
    order built from `rows`.

    An explicit, opt-in action (see the point of sale's "Reemplazar" button) for the
    case where a big historical reposición batch (one placeholder plates row,
    no plate identities -- see is_batch_replacement) gets its real plate
    numbers recovered later, e.g. by re-uploading the original pedido PDF.
    Simply re-running process_rows() on that PDF would silently create a
    SECOND production_orders row with the same order_number (there's no
    unique constraint on it, and the only duplicate check process_rows makes
    is on plate_number, which a reposición row never has) -- this is exactly
    what happened for real with WCY449 / pedido 1030 (see
    data/duplicados_revision_2026-08-15.md), fixed by hand at the time.

    Unlike process_rows (which groups an arbitrary batch by order_number and
    can insert several orders at once), this is deliberately scoped to ONE
    order_number: every row in `rows` must share it, or this raises --
    replacing doesn't make sense spread across multiple orders in one call.

    "Fuse" means every production_orders row that currently exists under
    order_number gets deleted (there can be more than one already -- that's
    the bug this exists to clean up), along with all of their plates, and
    exactly one new order is inserted in their place. There is no picking
    which existing row to keep: after this runs, order_number exists exactly
    once, full stop.

    Fase 2: the new order's plates take the tariff (plate_type_prices)
    VIGENTE AT THE MOMENT OF THE REPLACE, not whatever was in effect on the
    order's original date -- same insert-time snapshot rule as any other new
    plate (see _snapshot_unit_price). If prices changed since the original
    order, the replacement's prices will differ; this is documented
    behavior, not a bug. created_by likewise records who triggered THIS
    replace, not the original order's creator.

    Runs entirely through `conn`, which the caller owns: it neither commits
    nor rolls back, so `with db.get_conn() as conn: replace_order(conn, ...)`
    lands the whole replace atomically -- either everything below commits
    together on a clean exit, or nothing does.
    """
    if not rows:
        raise ValueError("replace_order needs at least one row.")
    if any(r.order_number != order_number for r in rows):
        raise ValueError(
            f"replace_order got rows for a different order_number than {order_number!r} -- "
            "replacing must stay within a single order."
        )

    normalized = [normalize_row(r) for r in rows]

    # Same within-batch duplicate check process_rows makes (only real plate
    # identifiers count -- samples/serials/INGSE repeat legitimately).
    live_candidates, batch_counts = _dedup_candidates(normalized)

    summary = Summary()

    # Fuse: delete every existing order under this order_number (and its
    # plates) before inserting the replacement -- regardless of whether
    # that's 0, 1, or 2+ rows (WCY449/pedido 1030 shows 2+ really happens).
    existing = orders_repository.find_orders_by_number(conn, order_number)
    # An order with an order_deliveries row (active or voided) keeps its
    # signed delivery: refuse before deleting anything.
    if any(production_service.has_delivery(conn, match.id) for match in existing):
        raise OrderDeliveredError(production_service.MSG_DELIVERED_WITH_SIGNATURE)
    for match in existing:
        orders_repository.delete_order(conn, match.id)
        summary.plates_deleted += match.n_plates
    summary.orders_replaced = len(existing)

    already_present = orders_repository.existing_plate_numbers(conn, live_candidates)
    prices = pricing_repository.current_prices(conn)

    head = normalized[0]
    customer_id = customers_repository.resolve_or_create_customer(conn, head.requested_by)
    order_id = orders_repository.insert_order(conn, row=head, customer_id=customer_id, created_by=created_by)
    summary.orders_inserted = 1
    summary.order_ids = [order_id]

    summary.review_notes.extend(_order_level_mismatches(order_number, normalized))

    for r in normalized:
        is_dup = bool(
            is_real_plate(r.plate_number)
            and not r.is_voided
            and (r.plate_number in already_present or batch_counts[r.plate_number] > 1)
        )
        priced = _snapshot_unit_price(r, prices)
        orders_repository.insert_plate(conn, order_id=order_id, row=priced, is_possible_duplicate=is_dup)
        _count_row(summary, priced, is_dup)

    inventory_repository.recalc_inventory(conn)

    return summary


# --- Order creation (POST /api/orders) -------------------------------------

MSG_DECLARATION_NOT_FOUND = "La declaración indicada no existe."
MSG_DOCUMENT_MISSING = "Completa el tipo y el número de documento del cliente antes de guardar."
MSG_DOCUMENT_TYPE_REQUIRED = "Elige el tipo de documento del cliente."
MSG_DOCUMENT_NUMBER_REQUIRED = "Escribe el número de documento del cliente."
MSG_PAYMENT_METHOD_REQUIRED = "Elige una forma de pago."
MSG_NO_LINES = "Agrega al menos una placa."
MSG_RANGE_REQUIRED = "En 'Rango' tienes que indicar desde y hasta."
MSG_ORDER_NUMBER_EXISTS = (
    "Ya existe una orden con este número. Confirma para guardarla como orden nueva o reemplázala."
)
MSG_CUSTOMER_DOCUMENT_EXISTS = "Este documento ya es de otro cliente. Usa ese cliente o confirma para crear uno nuevo."
MSG_ORDER_NUMBER_NOT_CONFIGURED = (
    "Falta configurar el último número de NT. Pide al administrador que lo configure y guarda de nuevo."
)
MSG_REPLACE_WITH_ASSIGNED_NUMBER = (
    "No se puede reemplazar un pedido porque el número se asigna al guardar. Edita el pedido que ya existe."
)
MSG_ALISTAMIENTO_IS_NO_ORDER = "El alistamiento no se guarda como pedido. Regístralo en Inventario."
MSG_DUPLICATE_PLATES = "Estas placas ya existen. Corrígelas o confirma para guardarlas igual."

# Highest value a Postgres INTEGER id can hold; a larger declaration id can
# never exist and must not reach the database.
MAX_DECLARATION_ID = 2_147_483_647

UNASSIGNED_ORDER_NUMBER = ""

# The point-of-sale header fields of an OrderHeader, and an OrderDraft's customer fields.
DRAFT_HEADER_FIELDS: tuple[str, ...] = (
    "order_date", "order_number", "requested_by", "receipt_type", "receipt_number", "payment_method",
    "tracking_number", "client_order_number", "delivery_date", "payment_date", "dispatched_by",
    "received_by", "notes",
)
DRAFT_CUSTOMER_FIELDS: tuple[str, ...] = (
    "type", "document_type", "document_number", "document_relation", "phone", "email", "address",
    "neighborhood", "municipality",
)

class OrderValidationError(ValueError):
    """The order can't be saved as typed: `message` is the banner (Spanish),
    `fields` maps each bad field to its message (line fields as
    `lines.<i>.<field>`, i the 0-based index in the submitted lines)."""

    def __init__(self, message: str, fields: dict[str, str]):
        super().__init__(message)
        self.message = message
        self.fields = fields


class OrderNumberNotConfiguredError(Exception):
    def __init__(self) -> None:
        super().__init__(MSG_ORDER_NUMBER_NOT_CONFIGURED)
        self.message = MSG_ORDER_NUMBER_NOT_CONFIGURED


class OrderNumberExistsError(Exception):
    """Other orders already carry this order number (`orders`) and the save
    wasn't confirmed."""

    def __init__(self, orders: list[orders_repository.OrderSummary]):
        super().__init__(MSG_ORDER_NUMBER_EXISTS)
        self.message = MSG_ORDER_NUMBER_EXISTS
        self.orders = orders


@dataclass
class SameDocumentCustomer:
    id: int
    name: str
    company: customers_repository.CustomerRef | None


class CustomerDocumentExistsError(Exception):
    def __init__(self, customers: list[SameDocumentCustomer]):
        super().__init__(MSG_CUSTOMER_DOCUMENT_EXISTS)
        self.message = MSG_CUSTOMER_DOCUMENT_EXISTS
        self.customers = customers


class DuplicatePlatesError(Exception):
    """Plates of the order already exist or repeat in it, and the save wasn't
    confirmed: `plates` maps each one to the orders holding it
    (orders_repository.find_orders_for_plate; empty when it only repeats in
    this submission)."""

    def __init__(self, plates: dict[str, list[dict]]):
        super().__init__(MSG_DUPLICATE_PLATES)
        self.message = MSG_DUPLICATE_PLATES
        self.plates = plates


class DeclarationUnusableError(Exception):
    """The declaration can't be turned into this order (Spanish `message`);
    when it was attended, `attended_order` is {id, order_number} of that
    order."""

    def __init__(self, message: str, attended_order: dict | None = None):
        super().__init__(message)
        self.message = message
        self.attended_order = attended_order


class DeclarationNotFoundError(DeclarationUnusableError):
    """The declaration id doesn't exist."""

    def __init__(self) -> None:
        super().__init__(MSG_DECLARATION_NOT_FOUND)


@dataclass
class DraftCustomer:
    """The customer fields of an order as typed (raw text; create_order
    normalizes them)."""

    type: str | None = None
    document_type: str | None = None
    document_number: str | None = None
    document_relation: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    neighborhood: str | None = None
    municipality: str | None = None
    parent_customer_id: int | None = None


@dataclass
class DraftLine:
    """One plate line as typed. line_type is placa, rango, reposicion,
    anulada_orden, muestra or placa_anulada; a line with a blank plate_type
    is skipped."""

    line_type: str | None = None
    plate_type: str | None = None
    plate_number: str | None = None
    plate_to: str | None = None
    quantity: str | None = None
    city: str | None = None
    reason: str | None = None
    vehicle_brand: str | None = None
    unit_price: str | None = None


@dataclass
class OrderHeader:
    """The point-of-sale header of an order as typed, before any rule (dates
    as YYYY-MM-DD text)."""

    order_date: str | None = None
    order_number: str | None = None
    requested_by: str | None = None
    receipt_type: str | None = None
    receipt_number: str | None = None
    payment_method: str | None = None
    tracking_number: str | None = None
    client_order_number: str | None = None
    delivery_date: str | None = None
    payment_date: str | None = None
    dispatched_by: str | None = None
    received_by: str | None = None
    notes: str | None = None


@dataclass
class OrderDraft(OrderHeader):
    """A point-of-sale order as typed, before any rule: the header, the
    customer and the plate lines."""

    customer: DraftCustomer = field(default_factory=DraftCustomer)
    lines: list[DraftLine] = field(default_factory=list)


@dataclass
class CreatedOrder:
    """The order create_order saved: its id and number, process_rows' (or
    replace_order's) Summary, whether it replaced the orders under that
    number and how many lines it was built from (the log's `plates`)."""

    order_id: int
    order_number: str
    summary: Summary
    replaced: bool
    line_count: int


@dataclass
class DeclarationCheck:
    """Whether a declaration can be turned into an order right now.

    `declaration` is None only when the id does not exist. `error` (Spanish,
    shown to the person) is set whenever it cannot be used -- unknown,
    pending, rejected, already attended or (PÉRDIDA cards) still waiting for
    the notarized copy; for the attended case
    `attended_order` is the order that attended it so the page can link it.
    """

    declaration: DeclarationRecord | None
    cards: list[DeclarationCardRecord] = field(default_factory=list)
    error: str | None = None
    attended_order: dict | None = None


def _attended_error(
    conn: psycopg.Connection[DictRow], declaration_id: int, order_id: int,
) -> DeclarationUnusableError:
    """The refusal of a declaration the order `order_id` already attended."""
    order, _ = orders_repository.order_detail(conn, order_id)
    order_number = order["order_number"] if order else str(order_id)
    return DeclarationUnusableError(
        f"La declaración #{declaration_id} ya fue atendida por el pedido {order_number}. "
        "Abre ese pedido para revisarla.",
        {"id": order_id, "order_number": order_number},
    )


def check_declaration(conn: psycopg.Connection[DictRow], declaration_id: int | None) -> DeclarationCheck:
    """Re-read the declaration and decide if it is usable: it must exist, be
    `approved`, not yet attended (production_order_id NULL) and, when any card
    is a PÉRDIDA, have its notarized copy received. Used by the order
    drafts AND, again, by create_order (both through usable_declaration) --
    the server never trusts the id it is sent."""
    declaration = None
    if declaration_id is not None and 0 < declaration_id <= MAX_DECLARATION_ID:
        declaration = declarations_repository.get_declaration(conn, declaration_id)
    if declaration is None:
        return DeclarationCheck(None, error=MSG_DECLARATION_NOT_FOUND)
    label = f"La declaración #{declaration.id}"
    if declaration.status == STATUS_PENDING_REVIEW:
        return DeclarationCheck(
            declaration,
            error=f"{label} todavía está pendiente de revisión: apruébala antes de crear el pedido.",
        )
    if declaration.status != STATUS_APPROVED:
        return DeclarationCheck(
            declaration,
            error=(
                f"{label} fue rechazada: no se puede crear un pedido desde ella. "
                "Pide al cliente que envíe una nueva."
            ),
        )
    if declaration.production_order_id is not None:
        attended = _attended_error(conn, declaration.id, declaration.production_order_id)
        return DeclarationCheck(declaration, error=attended.message, attended_order=attended.attended_order)
    cards = declarations_repository.list_declaration_cards(conn, declaration.id)
    if requires_notarization(cards) and declaration.notarized_received_at is None:
        # PÉRDIDA: the client must bring the notarized copy back first.
        return DeclarationCheck(
            declaration,
            error=(
                f"{label} tiene tarjetas por pérdida y falta la autenticación notarial: "
                "marca la autenticación como recibida en la declaración antes de crear el pedido."
            ),
        )
    return DeclarationCheck(declaration, cards=cards)


def usable_declaration(
    conn: psycopg.Connection[DictRow], declaration_id: int,
) -> tuple[DeclarationRecord, list[DeclarationCardRecord]]:
    """The declaration and its cards when check_declaration accepts it;
    DeclarationNotFoundError / DeclarationUnusableError otherwise."""
    check = check_declaration(conn, declaration_id)
    if check.declaration is None:
        raise DeclarationNotFoundError()
    if check.error:
        raise DeclarationUnusableError(check.error, check.attended_order)
    return check.declaration, check.cards


def declaration_plates(cards: list[DeclarationCardRecord]) -> list[str]:
    """The cleaned plates of a declaration's cards, each once and in card
    order: the ones its order may repeat without being a duplicate."""
    return list(dict.fromkeys(clean_plate(card.plate_number) for card in cards))


def today_iso() -> str:
    # Colombia's date, not the container's UTC one.
    return datetime.now(BOGOTA_TZ).date().isoformat()


EARLIEST_ORDER_DATE = "2020-01-01"
MSG_ORDER_DATE_TOO_OLD = "Revisa el año de la fecha del pedido."


def _validate_order_header(*, requested_by: str, order_date: str) -> None:
    """Order-level validations shared by every door that saves a header
    (create_order, and editing an existing order's header in /records)."""
    if any(ch.isdigit() for ch in requested_by):
        message = "'Solicitado por' no debería contener números (parece una placa). Revisa ese campo."
        raise OrderValidationError(message, {"requested_by": message})
    if order_date and order_date < EARLIEST_ORDER_DATE:
        raise OrderValidationError(MSG_ORDER_DATE_TOO_OLD, {"order_date": MSG_ORDER_DATE_TOO_OLD})
    if order_date and order_date > today_iso():
        message = f"La fecha {order_date} es futura. Corrige la fecha."
        raise OrderValidationError(message, {"order_date": message})


def _text(value: str | None) -> str | None:
    """Strip; None or blank -> None."""
    return (value or "").strip() or None


_CUSTOMER_NORMALIZERS: dict[str, Callable[[str | None], str | None]] = {
    "phone": normalize_phone,
    "email": normalize_email,
    "address": upper_text,
    "neighborhood": upper_text,
    "municipality": require_city,
}


def customer_fields(
    customer: DraftCustomer, stored: customers_repository.CustomerRecord | None = None,
) -> dict[str, str | None]:
    document_type = normalize_choice(customer.document_type, DOCUMENT_TYPES)
    number_type = (stored.document_type if stored else None) or document_type
    normalizers = _CUSTOMER_NORMALIZERS | {
        "document_number": lambda value: normalize_document_number(number_type, value),
    }
    fields = {
        "type": normalize_choice(customer.type, CUSTOMER_TYPES),
        "document_type": document_type,
        "document_relation": normalize_choice(customer.document_relation, DOCUMENT_RELATIONS),
        **{name: _text(getattr(customer, name)) for name in normalizers},
    }
    fields = apply_type_rules(fields)
    errors: dict[str, str] = {}
    for name, normalize in normalizers.items():
        if stored is not None and getattr(stored, name):
            continue
        try:
            fields[name] = normalize(fields[name])
        except ValueError as exc:
            errors[f"customer.{name}"] = str(exc)
    if errors:
        raise OrderValidationError(next(iter(errors.values())), errors)
    return fields


def _missing_customer_document(customer: DraftCustomer) -> dict[str, str]:
    """The customer document fields an order can't be saved without, each
    mapped to its message: a type outside DOCUMENT_TYPES and a blank number
    count as missing. Empty when both are there."""
    missing: dict[str, str] = {}
    if normalize_choice(customer.document_type or "", DOCUMENT_TYPES) is None:
        missing["customer.document_type"] = MSG_DOCUMENT_TYPE_REQUIRED
    if not _text(customer.document_number):
        missing["customer.document_number"] = MSG_DOCUMENT_NUMBER_REQUIRED
    return missing


def _order_company(
    conn: psycopg.Connection[DictRow], customer: DraftCustomer, stored: customers_repository.CustomerRecord | None,
) -> customers_repository.CustomerRecord | None:
    company_id = stored.parent_customer_id if stored else customer.parent_customer_id
    if company_id is None:
        return None
    if stored is None:
        problem = parent_problem(conn, company_id)
        if problem:
            raise OrderValidationError(problem, {"customer.parent_customer_id": problem})
    return customers_repository.get_customer(conn, company_id)


def _without_company_document(
    fields: dict[str, str | None], company: customers_repository.CustomerRecord | None,
) -> dict[str, str | None]:
    if company is None:
        return fields
    number = fields["document_number"]
    if number and document_search_key(number) != document_search_key(company.document_number):
        return fields
    return {**fields, "document_type": None, "document_number": None}


def _check_repeated_document(
    conn: psycopg.Connection[DictRow], document_number: str, company: customers_repository.CustomerRecord | None,
) -> None:
    group_id = company.id if company else None
    others = [
        customer for customer in customers_repository.customers_with_document(conn, document_number)
        if group_id is None or group_id not in (customer.id, customer.parent_customer_id)
    ]
    if others:
        raise CustomerDocumentExistsError([
            SameDocumentCustomer(other.id, other.name, group_company(conn, other)) for other in others
        ])


def _checked(key: str, normalize: Callable[[str | None], T], value: str | None) -> T:
    try:
        return normalize(value)
    except ValueError as exc:
        raise OrderValidationError(str(exc), {key: str(exc)}) from None


def _line_plate(value: str, plate_type: str, key: str) -> str:
    """validate_plate, its format error as a field error on `key`."""
    try:
        return validate_plate(value, plate_type)
    except ValueError as exc:
        raise OrderValidationError(str(exc), {key: str(exc)}) from None


def assigns_order_number() -> bool:
    return siigo_config.transfers_enabled()


def _header_values(header: OrderHeader, *, assigns_number: bool = False) -> dict[str, Any]:
    """The checked and normalized header of an order, keyed like ExtractedRow
    and orders_repository.update_order. An unrecognized receipt type or
    payment method becomes None; raises OrderValidationError
    (_validate_order_header)."""
    order_date = header.order_date or ""
    requested_by = normalize_requested_by((header.requested_by or "").strip())
    _validate_order_header(requested_by=requested_by, order_date=order_date)
    return {
        "order_number": (
            UNASSIGNED_ORDER_NUMBER if assigns_number
            else _checked("order_number", normalize_order_number, header.order_number)
        ),
        "order_date": order_date,
        "requested_by": requested_by,
        "receipt_type": normalize_choice(header.receipt_type, RECEIPT_TYPES),
        "receipt_number": normalize_receipt_number(header.receipt_number),
        "payment_method": normalize_choice(header.payment_method, PAYMENT_METHODS),
        "tracking_number": upper_text(header.tracking_number),
        "client_order_number": normalize_client_order_number(header.client_order_number),
        "delivery_date": _text(header.delivery_date),
        "payment_date": _text(header.payment_date),
        "dispatched_by": upper_text(header.dispatched_by),
        "received_by": upper_text(header.received_by),
        "notes": _text(header.notes),
    }


def _build_rows(draft: OrderDraft, *, assigns_number: bool = False) -> list[ExtractedRow]:
    """Build ExtractedRow(s) from the order header + plate lines.

    line_type drives the flags so the user never types special words:
      placa          -> single plate
      rango          -> consecutive plates: requires 'desde' (plate_number) and 'hasta' (plate_to)
      reposicion     -> big non-consecutive lot (no plate, no range)
      anulada_orden  -> voided order (NOT counted in inventory)
      muestra        -> sample (plate_number = MUESTRA)
      placa_anulada  -> annulled plate (blank lost, still consumed)

    Ciudad is per LINE, not per order: one order can ship plates to several
    cities, so each line carries its own (no header field, no inheritance).

    The point-of-sale header fields are genuinely order-level -- read ONCE
    here and stamped identically onto every row of this order, same as
    order_number/order_date/requested_by. reason/vehicle_brand/unit_price
    are genuinely per-line (a vehicle brand belongs to one plate, not the
    whole order), so those are read per-row like plate_type/city.
    """
    header = _header_values(draft, assigns_number=assigns_number)
    # payment_method is the one POS field that's genuinely required: it's the
    # key /cuadre groups by, and blank silently defeats that report.
    if not header["payment_method"]:
        raise OrderValidationError(MSG_PAYMENT_METHOD_REQUIRED, {"payment_method": MSG_PAYMENT_METHOD_REQUIRED})

    rows: list[ExtractedRow] = []
    for index, line in enumerate(draft.lines):
        if not (line.plate_type or "").strip():
            continue  # skip empty line
        key = f"lines.{index}"
        line_number = len(rows) + 1
        lt = line.line_type
        # The city is mandatory on every line except a voided order (nothing
        # shipped). Types that are not tied to one city use COLOMBIA.
        if lt != "anulada_orden" and not _text(line.city):
            message = (
                f"Línea {line_number}: elige la ciudad "
                "(para las placas que no dependen de una ciudad usa COLOMBIA)."
            )
            raise OrderValidationError(message, {f"{key}.city": message})
        plate_number = _text(line.plate_number)
        plate_to = _text(line.plate_to)
        is_batch = is_voided = is_plate_annulled = False
        ptype = (line.plate_type or "").strip()
        if lt == "reposicion":
            is_batch, plate_number, plate_to = True, None, None
        elif lt == "anulada_orden":
            is_voided, plate_number, plate_to = True, None, None
        elif lt == "muestra":
            plate_number, plate_to = plate_number or "MUESTRA", None
        elif lt == "rango":
            if not (plate_number and plate_to):
                missing = "plate_number" if not plate_number else "plate_to"
                raise OrderValidationError(MSG_RANGE_REQUIRED, {f"{key}.{missing}": MSG_RANGE_REQUIRED})
            plate_number = _line_plate(plate_number, ptype, f"{key}.plate_number")  # desde
            plate_to = _line_plate(plate_to, ptype, f"{key}.plate_to")              # hasta
        elif lt == "placa_anulada":
            # blank was lost -> counts as consumed, but flagged for waste tracking
            plate_to, is_plate_annulled = None, True
            if plate_number:
                plate_number = _line_plate(plate_number, ptype, f"{key}.plate_number")
        else:  # placa (single)
            plate_to = None
            if plate_number:
                plate_number = _line_plate(plate_number, ptype, f"{key}.plate_number")
        rows.append(ExtractedRow(
            **header,
            city=_checked(f"{key}.city", require_city, line.city),
            plate_type=ptype, plate_number=plate_number, plate_to=plate_to,
            quantity=int(line.quantity or 1), is_batch_replacement=is_batch, is_voided=is_voided,
            is_plate_annulled=is_plate_annulled,
            reason=normalize_choice(line.reason, REASONS), vehicle_brand=upper_text(line.vehicle_brand),
            unit_price=_text(line.unit_price),
        ))
    return rows


def _blocking_duplicates(
    duplicates: set[str], rows: list[ExtractedRow], exempt_plates: frozenset[str],
) -> set[str]:
    """The duplicate plate numbers that still block a save once the plates of
    the attended declaration are exempt (reprinting a lost / deteriorated plate
    is the whole point of that order). An exempt plate typed twice in this same
    submission is still a likely typo, so it keeps blocking."""
    typed = Counter(r.plate_number for r in rows if r.plate_number)
    return {pn for pn in duplicates if pn not in exempt_plates or typed[pn] > 1}


def _link_declaration(conn: psycopg.Connection[DictRow], declaration_id: int, order_id: int) -> None:
    """Link the declaration to the order this save created. Runs in the SAME
    transaction as the save, and refuses -- rolling the whole save back -- if
    someone else attended it meanwhile."""
    declaration = declarations_repository.get_declaration(conn, declaration_id)
    if declaration is None:
        raise DeclarationNotFoundError()
    if declaration.production_order_id is not None:
        raise _attended_error(conn, declaration_id, declaration.production_order_id)
    declarations_repository.set_declaration_production_order(conn, declaration_id, order_id)


def _check_customer_pedido(
    conn: psycopg.Connection[DictRow], customer_pedido_id: int, *, declaration_id: int | None, replace: bool,
) -> None:
    if declaration_id is not None or replace:
        raise OrderValidationError(
            MSG_CUSTOMER_PEDIDO_WITH_OTHER_SOURCE, {"customer_pedido_id": MSG_CUSTOMER_PEDIDO_WITH_OTHER_SOURCE},
        )
    usable_customer_pedido(conn, customer_pedido_id, lock=True)


def _refuse_what_takes_no_number(draft: OrderDraft, *, replace: bool) -> None:
    if replace:
        raise OrderValidationError(MSG_REPLACE_WITH_ASSIGNED_NUMBER, {"replace": MSG_REPLACE_WITH_ASSIGNED_NUMBER})
    if _names_alistamiento(draft.requested_by):
        raise OrderValidationError(MSG_ALISTAMIENTO_IS_NO_ORDER, {"requested_by": MSG_ALISTAMIENTO_IS_NO_ORDER})


def _with_assigned_number(conn: psycopg.Connection[DictRow], rows: list[ExtractedRow]) -> list[ExtractedRow]:
    number = orders_repository.take_next_order_number(conn)
    if number is None:
        raise OrderNumberNotConfiguredError()
    return [row.model_copy(update={"order_number": str(number)}) for row in rows]


def create_order(
    conn: psycopg.Connection[DictRow], draft: OrderDraft, *, created_by: int | None,
    declaration_id: int | None = None, confirm_order_duplicate: bool = False, confirm_duplicate: bool = False,
    replace: bool = False, customer_pedido_id: int | None = None, confirm_new_customer: bool = False,
) -> CreatedOrder:
    """Save one point-of-sale order, the flow POST /api/orders runs. The checks
    run in this order and the first failure raises with nothing written:

    1. the declaration, when `declaration_id` is given (usable_declaration):
       DeclarationNotFoundError / DeclarationUnusableError;
    2. the customer's document type and number (both reported together),
       then the header, the payment method and each line's rules:
       OrderValidationError;
    3. at least one line: OrderValidationError;
    4. with `replace`: the customer, then replace_order (OrderDeliveredError
       for an order delivered with a signature), with no collision or
       duplicate check -- it is about to delete every plate under the number;
    5. otherwise: the order-number collision (OrderNumberExistsError, unless
       `confirm_order_duplicate`), the plate duplicates with the
       declaration's own plates exempt (DuplicatePlatesError, unless
       `confirm_duplicate`), then the customer and process_rows;
    6. the declaration is linked to the id this call inserted.

    Runs entirely on `conn` and never commits: the caller does.
    """
    assigns_number = assigns_order_number()
    if assigns_number:
        _refuse_what_takes_no_number(draft, replace=replace)
    if customer_pedido_id is not None:
        _check_customer_pedido(conn, customer_pedido_id, declaration_id=declaration_id, replace=replace)
    exempt_plates: frozenset[str] = frozenset()
    if declaration_id is not None:
        _declaration, cards = usable_declaration(conn, declaration_id)
        exempt_plates = frozenset(declaration_plates(cards))

    stored_customer = customers_repository.find_customer(
        conn, draft.requested_by or "", draft.customer.document_number,
    )
    company = _order_company(conn, draft.customer, stored_customer)
    has_company_document = bool(company and company.document_number) and not _text(draft.customer.document_number)
    missing = {} if has_company_document else _missing_customer_document(draft.customer)
    if missing:
        raise OrderValidationError(MSG_DOCUMENT_MISSING, missing)
    customer_values = _without_company_document(customer_fields(draft.customer, stored_customer), company)
    parent_customer_id = company.id if company else None
    rows = _build_rows(draft, assigns_number=assigns_number)
    if not rows:
        raise OrderValidationError(MSG_NO_LINES, {"lines": MSG_NO_LINES})
    head = rows[0]
    document_number = customer_values["document_number"]
    if stored_customer is None and document_number and not confirm_new_customer:
        _check_repeated_document(conn, document_number, company)

    if replace:
        customers_repository.resolve_or_create_customer(
            conn, head.requested_by, **customer_values, parent_customer_id=parent_customer_id,
        )
        summary = replace_order(conn, head.order_number, rows, created_by=created_by)
    else:
        # The order-number collision check runs BEFORE the plate-number dup
        # check: a reposición placeholder order re-saved via a re-uploaded PDF
        # has plate_number=NULL, so it would sail right through the plate
        # check and silently create a second production_orders row under the
        # same order_number (see replace_order's docstring).
        if not assigns_number and not confirm_order_duplicate:
            existing = orders_repository.find_orders_by_number(conn, head.order_number)
            if existing:
                raise OrderNumberExistsError(existing)
        if not confirm_duplicate:
            blocking = _blocking_duplicates(find_duplicate_plate_numbers(conn, rows), rows, exempt_plates)
            if blocking:
                raise DuplicatePlatesError(
                    {pn: orders_repository.find_orders_for_plate(conn, pn) for pn in sorted(blocking)}
                )
        customers_repository.resolve_or_create_customer(
            conn, head.requested_by, **customer_values, parent_customer_id=parent_customer_id,
        )
        if assigns_number:
            rows = _with_assigned_number(conn, rows)
        summary = process_rows(conn, rows, created_by=created_by)

    # Every row shares one order_number, so this call inserted one order.
    order_id = summary.order_ids[-1]
    if declaration_id is not None:
        _link_declaration(conn, declaration_id, order_id)
    if customer_pedido_id is not None:
        attend_customer_pedido(conn, customer_pedido_id, order_id=order_id, user_id=created_by)
    return CreatedOrder(
        order_id=order_id, order_number=rows[0].order_number, summary=summary, replaced=replace,
        line_count=len(rows),
    )


def log_created_order(logger: logging.Logger, username: str, created: CreatedOrder) -> None:
    """The one log line of a saved order, the same from both doors."""
    if created.replaced:
        logger.info(
            "order replaced: user=%s order_number=%s plates=%d", username, created.order_number, created.line_count,
        )
    else:
        logger.info(
            "order created: user=%s order_number=%s plates=%d", username, created.order_number, created.line_count,
        )


# --- Order edit and delete (PUT/DELETE /api/orders/<id>) ------------------

MSG_PLATE_TYPE_REQUIRED = "Elige el tipo de placa."
MSG_PLATE_NOT_IN_ORDER = "Esta placa no pertenece a esta orden. Recarga la página e intenta de nuevo."
MSG_PLATE_REPEATED = "Esta placa está repetida. Recarga la página e intenta de nuevo."


@dataclass
class OrderEditLine:
    """One plate line of an edited order as typed: `id` is the plate it
    edits, None for a new plate. A new line with a blank plate_type is
    skipped."""

    id: int | None = None
    plate_type: str | None = None
    plate_number: str | None = None
    plate_to: str | None = None
    quantity: str | None = None
    city: str | None = None
    reason: str | None = None
    vehicle_brand: str | None = None
    unit_price: str | None = None
    is_plate_annulled: bool = False


@dataclass
class OrderEdit(OrderHeader):
    """A saved order as edited, before any rule: the whole header, whether
    the order is voided and every plate line it keeps or adds."""

    is_voided: bool = False
    lines: list[OrderEditLine] = field(default_factory=list)


@dataclass
class UpdatedOrder:
    """The order update_order saved: its id and number."""

    order_id: int
    order_number: str


def _build_edit_rows(
    edit: OrderEdit, header: dict[str, Any], existing_ids: set[int],
) -> list[tuple[int | None, ExtractedRow]]:
    """Check the lines of an edited order and build their (plate id,
    ExtractedRow) pairs; the id is None for a new plate. `existing_ids` are
    the order's plates.

    is_voided is a whole-order fact the schema stores per plate, so it is
    stamped on every row; is_plate_annulled is genuinely per line. A line
    can't say it is a reposición, so its is_batch_replacement is only what
    normalize_row infers.
    """
    rows: list[tuple[int | None, ExtractedRow]] = []
    seen_ids: set[int] = set()
    for index, line in enumerate(edit.lines):
        key = f"lines.{index}"
        plate_type = (line.plate_type or "").strip()
        if line.id is not None:
            if line.id not in existing_ids:
                raise OrderValidationError(MSG_PLATE_NOT_IN_ORDER, {f"{key}.id": MSG_PLATE_NOT_IN_ORDER})
            if line.id in seen_ids:
                raise OrderValidationError(MSG_PLATE_REPEATED, {f"{key}.id": MSG_PLATE_REPEATED})
            seen_ids.add(line.id)
        if not plate_type:
            if line.id is None:
                continue  # skip empty line
            raise OrderValidationError(MSG_PLATE_TYPE_REQUIRED, {f"{key}.plate_type": MSG_PLATE_TYPE_REQUIRED})
        plate_number = _text(line.plate_number)
        plate_to = _text(line.plate_to)
        if plate_number:
            plate_number = _line_plate(plate_number, plate_type, f"{key}.plate_number")
        if plate_to:
            plate_to = _line_plate(plate_to, plate_type, f"{key}.plate_to")
        rows.append((line.id, ExtractedRow(
            **header,
            city=_checked(f"{key}.city", require_city, line.city),
            plate_type=plate_type, plate_number=plate_number, plate_to=plate_to,
            quantity=int(line.quantity or 1), is_voided=edit.is_voided,
            is_plate_annulled=line.is_plate_annulled,
            reason=normalize_choice(line.reason, REASONS), vehicle_brand=upper_text(line.vehicle_brand),
            unit_price=_text(line.unit_price),
        )))
    return rows


def update_order(conn: psycopg.Connection[DictRow], order_id: int, edit: OrderEdit) -> UpdatedOrder:
    """Save a whole edited order, the flow of PUT /api/orders/<id> (the
    /orders panel's edit).

    Every check runs before the first write: OrderNotFoundError for an
    unknown order, then the header and each line (OrderValidationError at the
    first failure). payment_method stays optional here, unlike in
    create_order: an order older than that field must still be editable.

    The customer is resolved again from requested_by, by name only: an edit
    may change WHICH customer the order points to, never a customer's own
    data. The order's plates missing from the lines are deleted. An existing
    plate keeps its price unless its type changes
    (orders_repository.update_plate_full), whatever price its line carries; a
    new one keeps the price sent or takes the current tariff, and is flagged,
    not blocked, when it is a possible duplicate.

    Runs entirely on `conn` and never commits: the caller does.
    """
    order, plates = orders_repository.order_detail(conn, order_id)
    if order is None:
        raise OrderNotFoundError(order_id)
    existing_ids = {plate["id"] for plate in plates}
    header = _header_values(edit)
    rows = _build_edit_rows(edit, header, existing_ids)

    customer_id = customers_repository.resolve_or_create_customer(conn, header["requested_by"])
    orders_repository.update_order(conn, order_id, customer_id=customer_id, **header)

    for removed_id in existing_ids - {plate_id for plate_id, _row in rows}:
        orders_repository.delete_plate(conn, removed_id)

    prices = pricing_repository.current_prices(conn)
    for plate_id, row in rows:
        normalized = normalize_row(row)
        if plate_id is not None:
            orders_repository.update_plate_full(
                conn, plate_id, plate_type=normalized.plate_type,
                plate_number=normalized.plate_number, plate_to=normalized.plate_to,
                city=normalized.city, quantity=normalized.quantity,
                is_voided=normalized.is_voided, is_plate_annulled=normalized.is_plate_annulled,
                is_batch_replacement=normalized.is_batch_replacement,
                reason=normalized.reason, vehicle_brand=normalized.vehicle_brand,
            )
        else:
            is_dup = normalized.plate_number in find_duplicate_plate_numbers(conn, [row])
            orders_repository.insert_plate(
                conn, order_id=order_id, row=_snapshot_unit_price(normalized, prices), is_possible_duplicate=is_dup,
            )

    inventory_repository.recalc_inventory(conn)
    return UpdatedOrder(order_id=order_id, order_number=header["order_number"])


def delete_order(conn: psycopg.Connection[DictRow], order_id: int, *, deleted_by: int | None = None) -> None:
    """Delete an order and its plates, the flow of DELETE /api/orders/<id>
    (the /orders panel's *Eliminar pedido*). Its production events go with it and its
    declaration is kept, unlinked (the foreign keys in init.sql).

    Raises OrderNotFoundError for an unknown order and OrderDeliveredError
    for one with an order_deliveries row, active or voided: its signed
    delivery is kept. Runs entirely on `conn` and never commits: the caller
    does.
    """
    order, _plates = orders_repository.order_detail(conn, order_id)
    if order is None:
        raise OrderNotFoundError(order_id)
    if production_service.has_delivery(conn, order_id):
        raise OrderDeliveredError(production_service.MSG_DELIVERED_WITH_SIGNATURE)
    snapshot = review_cases_repository.order_snapshot(conn, order_id)
    log_change(conn, "production_orders", order_id, "deleted", snapshot, None, changed_by=deleted_by)
    orders_repository.delete_order(conn, order_id)
    inventory_repository.recalc_inventory(conn)  # removing plates changes consumed/waste


def log_updated_order(logger: logging.Logger, username: str, updated: UpdatedOrder) -> None:
    """The one log line of an edited order, the same from both doors."""
    logger.info(
        "record saved: user=%s order_id=%d order_number=%s", username, updated.order_id, updated.order_number,
    )


# --- Plate edit, review mark and delete (/api/plates/<id>) -----------------

MSG_PLATE_TYPE_UNKNOWN = "No reconocemos ese tipo de placa. Elige uno de la lista."
MSG_PLATE_QUANTITY_INVALID = (
    f"La cantidad tiene que ser un número entero de 0 a {MAX_QUANTITY:,}. Corrígela e intenta de nuevo."
).replace(",", ".")


@dataclass
class ReviewPlate:
    """A plate with its order (a row of orders_repository.review_rows) and the
    other non-voided plates with exactly its number, same shape."""

    plate: dict[str, Any]
    collisions: list[dict[str, Any]]


def _with_collisions(conn: psycopg.Connection[DictRow], plates: list[dict[str, Any]]) -> list[ReviewPlate]:
    """Each plate with the ones it collides with, read in one query."""
    by_number: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for other in orders_repository.colliding_plates(conn, {p["plate_number"] for p in plates if p["plate_number"]}):
        by_number[other["plate_number"]].append(other)
    return [
        ReviewPlate(plate, [o for o in by_number.get(plate["plate_number"], []) if o["id"] != plate["id"]])
        for plate in plates
    ]


def review_plates(conn: psycopg.Connection[DictRow]) -> list[ReviewPlate]:
    """Every plate flagged as a possible duplicate, voided ones included, by
    plate number, order date and id."""
    return _with_collisions(conn, orders_repository.review_rows(conn))


def review_plate(conn: psycopg.Connection[DictRow], plate_id: int) -> ReviewPlate | None:
    """One plate in review_plates' shape, flagged or not; None when it does not exist."""
    plate = orders_repository.review_row(conn, plate_id)
    return None if plate is None else _with_collisions(conn, [plate])[0]


def update_plate(
    conn: psycopg.Connection[DictRow], plate_id: int, *, plate_type: str, plate_number: str | None,
    quantity: int, is_voided: bool,
) -> None:
    """Write a plate's edit, the one PATCH /api/plates/<id> runs through
    edit_plate, with the rules of
    orders_repository.update_plate, and recalculate the inventory. The values
    are written as given. Raises PlateNotFoundError. Runs entirely on `conn`
    and never commits: the caller does."""
    if orders_repository.lock_plate(conn, plate_id) is None:
        raise PlateNotFoundError(plate_id)
    orders_repository.update_plate(
        conn, plate_id, plate_type=plate_type, plate_number=plate_number, quantity=quantity, is_voided=is_voided,
    )
    inventory_repository.recalc_inventory(conn)  # quantity/void changes affect consumed


def _edited_number(value: str | None, stored: str | None, plate_type: str) -> str | None:
    """The plate number an edit leaves: None when blank, the stored one as it
    is when only its spelling differs (an old number may not fit its type),
    otherwise the new one, cleaned. Raises OrderValidationError."""
    number = _text(value)
    if number is None:
        return None
    if stored is not None and clean_plate(number) == clean_plate(stored):
        return stored
    return _line_plate(number, plate_type, "plate_number")


def edit_plate(conn: psycopg.Connection[DictRow], plate_id: int, changes: dict[str, Any]) -> None:
    """Check a partial edit and save it with update_plate. `changes` holds any
    of plate_type and plate_number (text or None), quantity (any JSON value)
    and is_voided (a bool); a missing one keeps its stored value, read with
    the row locked.

    Every check runs before the write: PlateNotFoundError, then
    OrderValidationError with every bad field. A new number is checked against
    the type the edit leaves. Runs entirely on `conn` and never commits: the
    caller does.
    """
    stored = orders_repository.lock_plate(conn, plate_id)
    if stored is None:
        raise PlateNotFoundError(plate_id)
    fields: dict[str, str] = {}
    merged = {**stored, **changes}

    if "plate_type" in changes:
        merged["plate_type"] = normalize_choice(changes["plate_type"], PLATE_TYPES)
        if merged["plate_type"] is None:
            blank = _text(changes["plate_type"]) is None
            fields["plate_type"] = MSG_PLATE_TYPE_REQUIRED if blank else MSG_PLATE_TYPE_UNKNOWN
    quantity = merged["quantity"]
    # A bool is not a quantity, though Python counts it as an int.
    if "quantity" in changes and (
        isinstance(quantity, bool) or not isinstance(quantity, int) or not 0 <= quantity <= MAX_QUANTITY
    ):
        fields["quantity"] = MSG_PLATE_QUANTITY_INVALID
    if "plate_number" in changes and "plate_type" not in fields:
        try:
            merged["plate_number"] = _edited_number(
                changes["plate_number"], stored["plate_number"], merged["plate_type"],
            )
        except OrderValidationError as exc:
            fields.update(exc.fields)
    if fields:
        raise OrderValidationError(next(iter(fields.values())), fields)

    update_plate(conn, plate_id, **merged)


def mark_plate(conn: psycopg.Connection[DictRow], plate_id: int, *, is_possible_duplicate: bool) -> None:
    """Clear a plate's review flag (reviewed, not a duplicate) or set it
    again, and nothing else. Raises PlateNotFoundError. Runs entirely on
    `conn` and never commits: the caller does."""
    if not orders_repository.set_possible_duplicate(conn, plate_id, is_possible_duplicate):
        raise PlateNotFoundError(plate_id)


def delete_plate(conn: psycopg.Connection[DictRow], plate_id: int) -> None:
    """Delete one plate, the flow DELETE /api/plates/<id> runs, with the rules of orders_repository.delete_plate,
    and recalculate the inventory. Raises PlateNotFoundError. Runs entirely
    on `conn` and never commits: the caller does."""
    if orders_repository.lock_plate(conn, plate_id) is None:
        raise PlateNotFoundError(plate_id)
    orders_repository.delete_plate(conn, plate_id)
    inventory_repository.recalc_inventory(conn)


def orders_with_number(conn: psycopg.Connection[DictRow], order_number: str) -> list[orders_repository.OrderSummary]:
    """The orders already carrying this exact order number (the "esta orden ya
    existe" warning of a pedido's draft)."""
    return orders_repository.find_orders_by_number(conn, order_number)


# --- The orders JSON API's reads -------------------------------------------

MSG_INVALID_DATE_FILTER = "La fecha del filtro no es válida. Usa el formato AAAA-MM-DD."
MSG_INVALID_DATE_RANGE = "La fecha inicial no puede ser posterior a la fecha final."
MSG_INVALID_PAYMENT_FILTER = "La forma de pago del filtro no es válida. Elige una de la lista."
MSG_INVALID_STATUS_FILTER = "El estado del filtro no es válido. Elige uno de la lista."
MSG_INVALID_COMPANY_FILTER = "La empresa del filtro no es válida. Elige una de la lista."
MSG_INVALID_LIMIT = "El límite tiene que ser un número entre 1 y 500."

DEFAULT_LIST_LIMIT = 50
MAX_LIST_LIMIT = 500

EXPORT_HEADERS = (
    "Fecha", "Orden", "Cliente", "Ciudad", "Placas", "Total", "Forma de pago", "Estado de producción",
    "Posible duplicado", "Empresa",
)


# The 1-based columns of EXPORT_HEADERS that hold text.
_EXPORT_TEXT_COLUMNS = (2, 3, 4, 7, 8, 9, 10)


class InvalidFilterError(ValueError):
    """A filter of the orders API is not valid; the message is the Spanish
    one for the staff."""


@dataclass
class OrderListItem:
    """One order of the orders API list: `total` in whole pesos, and with an
    exact plate_number lookup the plates it matched."""

    id: int
    order_number: str
    order_date: date
    customer: str
    company: str | None
    cities: list[str]
    plate_count: int
    total: int
    payment_method: str | None
    production_status: str
    is_possible_duplicate: bool
    matched_plates: list[orders_repository.MatchedPlate] = field(default_factory=list)


@dataclass
class OrderDetail:
    """One order for the orders API: its header and customer columns
    (order_detail's dict), every plate, its list row (plate_count, total,
    production_status) and its production and declarations data."""

    order: dict[str, Any]
    plates: list[dict[str, Any]]
    summary: orders_repository.OrderListRow
    events: list[production_service.TimelineEvent]
    delivery: production_service.DeliveryInfo | None
    declarations: list[DeclarationRecord]
    company: customers_repository.CustomerRef | None = None
    billing: customers_repository.CustomerRecord | None = None


@dataclass
class OrderExport:
    content: bytes
    filename: str


def pesos(value: Decimal | int | None) -> int | None:
    """Money as whole pesos, rounded half up (None stays None)."""
    if value is None:
        return None
    return int(Decimal(value).quantize(Decimal(1), ROUND_HALF_UP))


def _blank(value: str | None) -> bool:
    return value is None or not value.strip()


def _parse_date(value: str | None) -> date | None:
    """A YYYY-MM-DD filter (None when blank); InvalidFilterError otherwise."""
    if _blank(value):
        return None
    assert value is not None
    try:
        return date.fromisoformat(value.strip())
    except ValueError:
        raise InvalidFilterError(MSG_INVALID_DATE_FILTER) from None


def _parse_limit(value: str | None) -> int:
    """The list's `limit` (DEFAULT_LIST_LIMIT when blank); InvalidFilterError
    unless it is an integer from 1 to MAX_LIST_LIMIT."""
    if _blank(value):
        return DEFAULT_LIST_LIMIT
    assert value is not None
    try:
        limit = int(value.strip())
    except ValueError:
        raise InvalidFilterError(MSG_INVALID_LIMIT) from None
    if not 1 <= limit <= MAX_LIST_LIMIT:
        raise InvalidFilterError(MSG_INVALID_LIMIT)
    return limit


def _parse_company(value: str | None) -> int | None:
    if value is None or _blank(value):
        return None
    if not re.fullmatch(r"[0-9]{1,9}", value.strip()):
        raise InvalidFilterError(MSG_INVALID_COMPANY_FILTER)
    return int(value.strip())


def _parse_filters(
    *, date_from: str | None, date_to: str | None, customer: str | None, payment_method: str | None,
    production_status: str | None, q: str | None, plate_number: str | None, order_number: str | None,
    company_id: str | None = None,
) -> dict[str, Any]:
    """The keyword arguments of orders_repository.list_orders from the API's
    raw query parameters (blank = absent). Raises InvalidFilterError."""
    start, end = _parse_date(date_from), _parse_date(date_to)
    if start is not None and end is not None and start > end:
        raise InvalidFilterError(MSG_INVALID_DATE_RANGE)
    method = None
    if not _blank(payment_method):
        method = normalize_choice(payment_method, PAYMENT_METHODS)
        if method is None:
            raise InvalidFilterError(MSG_INVALID_PAYMENT_FILTER)
    status = None
    if not _blank(production_status):
        assert production_status is not None
        status = production_status.strip()
        if status not in PRODUCTION_STATUSES:
            raise InvalidFilterError(MSG_INVALID_STATUS_FILTER)
    return {
        "date_from": start, "date_to": end, "customer": None if _blank(customer) else customer,
        "payment_method": method, "production_status": status, "query": None if _blank(q) else q,
        "plate_number": None if plate_number is None or _blank(plate_number) else clean_plate(plate_number),
        "order_number": None if order_number is None or _blank(order_number) else order_number.strip(),
        "company_id": _parse_company(company_id),
    }


def _list_item(row: orders_repository.OrderListRow) -> OrderListItem:
    return OrderListItem(
        id=row.id, order_number=row.order_number, order_date=row.order_date, customer=row.requested_by,
        company=row.company, cities=row.cities, plate_count=row.plate_count, total=pesos(row.total) or 0,
        payment_method=row.payment_method, production_status=row.production_status,
        is_possible_duplicate=row.is_possible_duplicate,
    )


def search_orders(
    conn: psycopg.Connection[DictRow], *, date_from: str | None, date_to: str | None, customer: str | None,
    payment_method: str | None, production_status: str | None, q: str | None, plate_number: str | None,
    order_number: str | None, limit: str | None, company_id: str | None = None,
) -> list[OrderListItem]:
    """The orders API list from its raw query parameters (blank = absent):
    dates are YYYY-MM-DD, `payment_method` any spelling of a PAYMENT_METHODS
    value, `production_status` one PRODUCTION_STATUSES value, `limit` 1 to
    MAX_LIST_LIMIT (DEFAULT_LIST_LIMIT by default). With `plate_number`,
    each order carries the plates it matched. Raises InvalidFilterError."""
    filters = _parse_filters(
        date_from=date_from, date_to=date_to, customer=customer, payment_method=payment_method,
        production_status=production_status, q=q, plate_number=plate_number, order_number=order_number,
        company_id=company_id,
    )
    items = [_list_item(row) for row in orders_repository.list_orders(conn, **filters, limit=_parse_limit(limit))]
    if filters["plate_number"] is not None:
        by_order = {item.id: item for item in items}
        for plate in orders_repository.plates_with_number(conn, by_order, filters["plate_number"]):
            by_order[plate.order_id].matched_plates.append(plate)
    return items


def get_order_detail(conn: psycopg.Connection[DictRow], order_id: int) -> OrderDetail | None:
    """One order for the orders API, or None when it does not exist."""
    order, plates = orders_repository.order_detail(conn, order_id)
    summary = orders_repository.get_order_list_row(conn, order_id)
    if order is None or summary is None:
        return None
    customer = customers_repository.get_customer(conn, order["customer_id"]) if order["customer_id"] else None
    return OrderDetail(
        company=parent_of(customer) if customer else None,
        billing=billing_customer(conn, customer) if customer else None,
        order=order, plates=plates, summary=summary,
        events=production_service.timeline(conn, order_id),
        delivery=production_service.order_delivery(conn, order_id, summary.production_status),
        declarations=declarations_service.order_declarations(conn, order_id),
    )


@dataclass
class OrderProgress:
    """How far an order is, for the customer portal (app/portal/service.py).
    `received_by_name` and `delivered_at` are set only for a delivered
    order with a signed delivery; the receiver's document, the signature and
    the staff user who delivered it are never here."""

    order_number: str
    production_status: str
    received_by_name: str | None = None
    delivered_at: datetime | None = None


def order_progress(conn: psycopg.Connection[DictRow], order_ids: Sequence[int]) -> dict[int, OrderProgress]:
    """The OrderProgress of each existing order of `order_ids`, by id, from
    one query (plus one delivery read per delivered order)."""
    progress: dict[int, OrderProgress] = {}
    for row in orders_repository.order_statuses(conn, order_ids):
        item = OrderProgress(order_number=row.order_number, production_status=row.production_status)
        if row.production_status == STATUS_DELIVERED:
            delivery = production_service.order_delivery(conn, row.id, row.production_status)
            assert delivery is not None
            item.received_by_name, item.delivered_at = delivery.received_by_name, delivery.delivered_at
        progress[row.id] = item
    return progress


def _workbook(rows: list[orders_repository.OrderListRow]) -> bytes:
    """The export's workbook: EXPORT_HEADERS, then one row per order."""
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Pedidos"
    sheet.append(EXPORT_HEADERS)
    for row in rows:
        sheet.append([
            row.order_date, row.order_number, row.requested_by, ", ".join(row.cities), row.plate_count,
            pesos(row.total), row.payment_method,
            production_service.PRODUCTION_STATUS_LABELS.get(row.production_status, row.production_status),
            "Sí" if row.is_possible_duplicate else "No", row.company,
        ])
        sheet.cell(row=sheet.max_row, column=1).number_format = "yyyy-mm-dd"
        # Free text (a customer's name, an order number) is kept literal:
        # openpyxl would store a value starting with "=" as a live formula.
        for column in _EXPORT_TEXT_COLUMNS:
            cell = sheet.cell(row=sheet.max_row, column=column)
            if isinstance(cell.value, str):
                cell.data_type = "s"
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def export_orders(
    conn: psycopg.Connection[DictRow], *, date_from: str | None, date_to: str | None, customer: str | None,
    payment_method: str | None, production_status: str | None, q: str | None, plate_number: str | None,
    order_number: str | None, company_id: str | None = None,
) -> OrderExport:
    """Every order the list's filters match (no limit) as an Excel workbook
    named pedidos_<from>_<to>.xlsx: a missing `from` is "inicio", a missing
    `to` today in Colombia. Raises InvalidFilterError."""
    filters = _parse_filters(
        date_from=date_from, date_to=date_to, customer=customer, payment_method=payment_method,
        production_status=production_status, q=q, plate_number=plate_number, order_number=order_number,
        company_id=company_id,
    )
    start = filters["date_from"].isoformat() if filters["date_from"] else "inicio"
    end = (filters["date_to"] or datetime.now(BOGOTA_TZ).date()).isoformat()
    rows = orders_repository.list_orders(conn, **filters)
    return OrderExport(content=_workbook(rows), filename=f"pedidos_{start}_{end}.xlsx")


def order_cities(conn: psycopg.Connection[DictRow]) -> list[str]:
        return cities_by_use(orders_repository.distinct_cities(conn))


def cash_summary_buckets(
    conn: psycopg.Connection[DictRow], *, desde: date, hasta: date, missing_label: str
) -> list[DictRow]:
    """The cuadre de caja buckets of [desde, hasta], for app/cash_summary/service.py
    (orders_repository.cash_summary_buckets)."""
    return orders_repository.cash_summary_buckets(conn, desde=desde, hasta=hasta, missing_label=missing_label)


def cash_summary_order_count(conn: psycopg.Connection[DictRow], *, desde: date, hasta: date) -> int:
    """How many orders the cuadre de caja of [desde, hasta] includes, for
    app/cash_summary/service.py (orders_repository.cash_summary_order_count)."""
    return orders_repository.cash_summary_order_count(conn, desde=desde, hasta=hasta)


def plates_by_day(conn: psycopg.Connection[DictRow], *, today: date, days: int) -> list[tuple[date, int]]:
    """(day, plates) for the `days` Colombia days ending `today`, oldest first
    and zeros included, by when the plates were entered (not by order date)."""
    first = today - timedelta(days=days - 1)
    counts = orders_repository.plates_registered_by_day(
        conn, since=production_service.bogota_day_start(first),
        until=production_service.bogota_day_start(today + timedelta(days=1)),
    )
    return [(day, counts.get(day, 0)) for day in (first + timedelta(days=n) for n in range(days))]


def count_possible_duplicates(conn: psycopg.Connection[DictRow]) -> int:
    """How many plates wait in the duplicates review (/orders/duplicates)."""
    return orders_repository.count_possible_duplicates(conn)


def latest_created_orders(conn: psycopg.Connection[DictRow], limit: int) -> list[orders_repository.CreatedOrderRow]:
    """The latest orders entered, newest first, with who entered them."""
    return orders_repository.latest_created_orders(conn, limit)


def unpriced_plates(conn: psycopg.Connection[DictRow], *, desde: date, hasta: date) -> list[DictRow]:
    """The live plates of [desde, hasta] with no unit_price, for
    app/cash_summary/service.py (orders_repository.unpriced_plates)."""
    return orders_repository.unpriced_plates(conn, desde=desde, hasta=hasta)
