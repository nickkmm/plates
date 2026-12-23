"""customers reads/writes.

requested_by (the intermediary typed on an order -- PTO.V, MUVA, etc.) and
the sale "customer" are the SAME entity (see docs/DATABASE.md): a customer
row is looked up/created by its canonical name, exactly the same canonical
form `customers.name`'s UNIQUE constraint and the Fase 1 backfill both use
(app.shared.normalize.normalize_requested_by).

See app/shared/db.py for the module-wide connection/transaction
contract that applies to every function here.
"""

from __future__ import annotations

from collections.abc import Collection
from dataclasses import dataclass

import psycopg
from psycopg.rows import DictRow, class_row

from app.customers.repository.ownership_cards import relink_plates
from app.shared.normalize import normalize_requested_by
from app.shared.normalize_fields import document_search_key


@dataclass
class CustomerRecord:
    """One `customers` row -- returned by lookups. Consumed today by
    resolve_or_create_customer's own ON CONFLICT branch; get_customer/
    get_customer_by_name serve the order drafts (the stored customer a name belongs to) and record_save's customer_id re-resolution, per the plan."""

    id: int
    name: str
    type: str | None
    document_type: str | None
    document_number: str | None
    document_relation: str | None
    phone: str | None
    email: str | None
    address: str | None
    neighborhood: str | None
    municipality: str | None
    parent_customer_id: int | None = None
    parent_name: str | None = None
    parent_document_number: str | None = None

    @property
    def uses_parent_document(self) -> bool:
        if self.parent_customer_id is None:
            return False
        return not self.document_number or _same_document(self.document_number, self.parent_document_number)

    def is_other_document(self, typed: str | None) -> bool:
        if self.uses_parent_document or _same_document(typed, self.parent_document_number):
            return False
        return bool(self.document_number and typed) and not _same_document(self.document_number, typed)


def _same_document(first: str | None, second: str | None) -> bool:
    return bool(first and second) and document_search_key(first) == document_search_key(second)


_SELECT = (
    "SELECT c.id, c.name, c.type, c.document_type, c.document_number, c.document_relation, "
    "c.phone, c.email, c.address, c.neighborhood, c.municipality, c.parent_customer_id, "
    "parent.name AS parent_name, parent.document_number AS parent_document_number "
    "FROM customers c LEFT JOIN customers parent ON parent.id = c.parent_customer_id"
)


def get_customer(conn: psycopg.Connection[DictRow], customer_id: int) -> CustomerRecord | None:
    """Look up a customer by id (production_orders.customer_id)."""
    with conn.cursor(row_factory=class_row(CustomerRecord)) as cur:
        cur.execute(f"{_SELECT} WHERE c.id = %s", (customer_id,))
        return cur.fetchone()


def get_customer_by_name(conn: psycopg.Connection[DictRow], name: str) -> CustomerRecord | None:
    """Look up an existing customer by its CANONICAL name
    (normalize_requested_by(name)) -- customers.name always stores the
    canonical form, so this is an exact match against the canonicalized
    input, never ILIKE/fuzzy matching."""
    canonical = normalize_requested_by(name)
    with conn.cursor(row_factory=class_row(CustomerRecord)) as cur:
        cur.execute(f"{_SELECT} WHERE c.name = %s", (canonical,))
        return cur.fetchone()


def find_customer(
    conn: psycopg.Connection[DictRow], name: str, document_number: str | None = None,
) -> CustomerRecord | None:
    customer = get_customer_by_name(conn, name)
    if customer is not None:
        return customer
    with conn.cursor(row_factory=class_row(CustomerRecord)) as cur:
        cur.execute(
            f"{_SELECT} "
            "WHERE c.id = (SELECT customer_id FROM customer_aliases WHERE name = %s)",
            (normalize_requested_by(name),),
        )
        aliased = cur.fetchone()
    if aliased is None or aliased.is_other_document(document_number):
        return None
    return aliased


def customers_with_document(conn: psycopg.Connection[DictRow], document_number: str) -> list[CustomerRecord]:
    with conn.cursor(row_factory=class_row(CustomerRecord)) as cur:
        cur.execute(
            f"{_SELECT} WHERE c.document_number = %s ORDER BY c.name", (document_number,),
        )
        return cur.fetchall()


@dataclass
class CustomerRef:
    id: int
    name: str


def list_members(conn: psycopg.Connection[DictRow], customer_id: int) -> list[CustomerRef]:
    with conn.cursor(row_factory=class_row(CustomerRef)) as cur:
        cur.execute("SELECT id, name FROM customers WHERE parent_customer_id = %s ORDER BY name", (customer_id,))
        return cur.fetchall()


def list_parents(conn: psycopg.Connection[DictRow]) -> list[CustomerRef]:
    with conn.cursor(row_factory=class_row(CustomerRef)) as cur:
        cur.execute(
            "SELECT id, name FROM customers WHERE id IN (SELECT parent_customer_id FROM customers) ORDER BY name"
        )
        return cur.fetchall()


def lock_customers(conn: psycopg.Connection[DictRow], customer_ids: Collection[int]) -> None:
    conn.execute("SELECT id FROM customers WHERE id = ANY(%s) ORDER BY id FOR NO KEY UPDATE", (list(customer_ids),))


def set_parent(conn: psycopg.Connection[DictRow], customer_id: int, parent_customer_id: int | None) -> None:
    conn.execute("UPDATE customers SET parent_customer_id = %s WHERE id = %s", (parent_customer_id, customer_id))


def list_aliases(conn: psycopg.Connection[DictRow]) -> dict[int, list[str]]:
    aliases: dict[int, list[str]] = {}
    for row in conn.execute("SELECT customer_id, name FROM customer_aliases ORDER BY name").fetchall():
        aliases.setdefault(row["customer_id"], []).append(row["name"])
    return aliases


def _keep_old_name(conn: psycopg.Connection[DictRow], customer_id: int, new_name: str) -> None:
    conn.execute(
        "INSERT INTO customer_aliases (name, customer_id) SELECT name, id FROM customers WHERE id = %s AND name <> %s "
        "ON CONFLICT (name) DO UPDATE SET customer_id = EXCLUDED.customer_id",
        (customer_id, new_name),
    )
    conn.execute("DELETE FROM customer_aliases WHERE name = %s", (new_name,))


def list_customers(conn: psycopg.Connection[DictRow]) -> list[CustomerRecord]:
    """Every customer, alphabetically; app/customers/service.py filters them for
    GET /api/customers."""
    with conn.cursor(row_factory=class_row(CustomerRecord)) as cur:
        cur.execute(f"{_SELECT} ORDER BY c.name")
        return cur.fetchall()


def resolve_or_create_customer(
    conn: psycopg.Connection[DictRow], name: str, *,
    type: str | None = None, document_type: str | None = None, document_number: str | None = None,
    document_relation: str | None = None, phone: str | None = None, email: str | None = None,
    address: str | None = None, neighborhood: str | None = None,
    municipality: str | None = None, parent_customer_id: int | None = None,
) -> int:
    """Return the id of the customer canonically named `name`, creating a
    row if none exists yet.

    Canonicalizes via normalize_requested_by BEFORE the lookup/insert -- the
    same key `customers.name`'s UNIQUE constraint and the Fase 1 backfill
    both use -- so 'PTOV'/'PTO DE VENTA'/'PTO.V' all resolve to the SAME
    row, never creating near-duplicate customers for spelling variants of
    one real intermediary (see normalize._REQUESTED_BY_MAP_RAW). Mirrors
    app.schema_migrate.backfill_customers' own
    "INSERT ... ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
    RETURNING id" idiom, which is safe under concurrent inserts -- a plain
    SELECT-then-INSERT would race.

    The keyword attributes (the point of sale's customer fields) are written
    on the INSERT branch for a genuinely brand-new customer, same as always.
    For an EXISTING customer, the ON CONFLICT branch fills in ONLY the
    attributes that are still NULL on that row (COALESCE(existing, new)) --
    it never overwrites an attribute the customer already has a value for,
    even if the caller passes a different one (see
    test_existing_customer_attributes_are_never_overwritten). This is what
    lets the 191 customers created by the pre-POS historical backfill (all
    NULL attributes -- the old Excel ledger never captured them) get their
    real data filled in naturally the next time someone types it while
    placing an order for them, instead of staying blank forever with no way
    to fix them short of a dedicated customers admin screen (see
    update_customer below, Fase 6) or a manual DB edit. ingestion.py's
    calls (name only, via
    process_rows/replace_order) and record_save's call (also name only) pass
    every keyword as NULL, so COALESCE(existing, NULL) = existing for them --
    a true no-op, unchanged from before.
    """
    known = find_customer(conn, name, document_number)
    canonical = known.name if known else normalize_requested_by(name)
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO customers (
                name, type, document_type, document_number, document_relation,
                phone, email, address, neighborhood, municipality, parent_customer_id
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (name) DO UPDATE SET
                name = EXCLUDED.name,
                type = COALESCE(customers.type, EXCLUDED.type),
                document_type = COALESCE(customers.document_type, EXCLUDED.document_type),
                document_number = COALESCE(customers.document_number, EXCLUDED.document_number),
                document_relation = COALESCE(customers.document_relation, EXCLUDED.document_relation),
                phone = COALESCE(customers.phone, EXCLUDED.phone),
                email = COALESCE(customers.email, EXCLUDED.email),
                address = COALESCE(customers.address, EXCLUDED.address),
                neighborhood = COALESCE(customers.neighborhood, EXCLUDED.neighborhood),
                municipality = COALESCE(customers.municipality, EXCLUDED.municipality)
            RETURNING id
            """,
            (canonical, type, document_type, document_number, document_relation,
             phone, email, address, neighborhood, municipality, parent_customer_id),
        )
        row = cur.fetchone()
        assert row is not None, "INSERT ... RETURNING id always yields a row"
        return row["id"]


def update_customer(
    conn: psycopg.Connection[DictRow], customer_id: int, *, name: str,
    type: str | None, document_type: str | None, document_number: str | None,
    document_relation: str | None, phone: str | None, email: str | None,
    address: str | None, neighborhood: str | None, municipality: str | None,
) -> None:
    """Overwrite every attribute of an existing customer -- the deliberate
    admin-edit counterpart to resolve_or_create_customer's passive,
    never-overwrite-an-existing-value backfill above. This is the ONE place
    in the app that may knowingly replace a customer's already-stored data
    (fixing a typo, correcting a wrong phone, filling in one of the 191
    pre-POS historical rows by hand) -- everywhere else (ingestion.py,
    record_save) only ever resolves/creates by name, never rewrites
    attributes (including the person fields address/neighborhood/
    municipality, which only apply to GESTOR/CLIENTE -- the caller, see
    app.customers.service.update_customer, already passes None for the
    other types). Used by PATCH /api/customers/<id> (the Next.js
    /customers screen) through that service.

    `name` is expected already-canonical (normalize_requested_by applied by
    the caller, same as resolve_or_create_customer) -- passed through
    as-is here, not re-normalized, so this function has one single
    responsibility (write exactly what it's given).

    No uniqueness pre-check -- same "let the DB constraint be the source of
    truth" convention as create_user/resolve_or_create_customer: renaming
    to a name that collides with a DIFFERENT existing customer raises
    psycopg.errors.UniqueViolation, which the web route catches to show a
    friendly message instead of a 500.
    """
    _keep_old_name(conn, customer_id, name)
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE customers SET
                name = %s, type = %s, document_type = %s, document_number = %s,
                document_relation = %s, phone = %s, email = %s,
                address = %s, neighborhood = %s, municipality = %s
            WHERE id = %s
            """,
            (name, type, document_type, document_number, document_relation,
             phone, email, address, neighborhood, municipality, customer_id),
        )
        cur.execute(
            "UPDATE production_orders SET requested_by = %s WHERE customer_id = %s AND requested_by <> %s",
            (name, customer_id, name),
        )
    # A type change (e.g. CLIENTE -> EMPRESA) changes which of this customer's
    # plates may carry an ownership_card_id.
    relink_plates(conn, customer_id=customer_id)
