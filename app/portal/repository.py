"""customer_pedidos / customer_pedido_lines reads/writes.

A pedido is stored as open, submitted or returned; "attended" is a submitted
pedido with a production order (app/portal/service.py derives it). This
module is only the data layer.

**Customer isolation**: every customer-side function takes the caller's
`customer_id` (and `user_id`, since an open pedido belongs to the user who
created it) and applies them in the SQL. A pedido the caller may not see gives
the same result as one that doesn't exist. Only return_pedido and
attend_pedido, the staff actions, take no `customer_id`.

See app/shared/db.py for the module-wide connection/transaction
contract that applies to every function here.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta

import psycopg
from psycopg.rows import DictRow, class_row

from app.orders.pdf_extract import ParsedLine

# customer_pedidos.status values.
STATUS_OPEN = "open"
STATUS_SUBMITTED = "submitted"
STATUS_RETURNED = "returned"


@dataclass
class CustomerPedidoRecord:
    """One `customer_pedidos` row."""

    id: int
    customer_id: int
    created_by: int
    status: str
    number: str | None
    payment_method: str | None
    submitted_at: datetime | None
    submitted_by: int | None
    returned_at: datetime | None
    returned_by: int | None
    return_note: str | None
    attended_at: datetime | None
    attended_by: int | None
    production_order_id: int | None
    created_at: datetime
    updated_at: datetime


@dataclass
class CustomerPedidoLineRecord:
    """One `customer_pedido_lines` row. `plate_type` is "" when the imported
    document marked none (see ParsedLine)."""

    id: int
    customer_pedido_id: int
    line_type: str
    plate_type: str
    plate_number: str | None
    plate_to: str | None
    quantity: int
    city: str | None
    added_at: datetime
    front_photo_id: int | None
    back_photo_id: int | None


_PEDIDO_COLUMNS = """p.id, p.customer_id, p.created_by, p.status, p.number, p.payment_method,
    p.submitted_at, p.submitted_by, p.returned_at, p.returned_by, p.return_note,
    p.attended_at, p.attended_by, p.production_order_id, p.created_at, p.updated_at"""

_LINE_COLUMNS = """l.id, l.customer_pedido_id, l.line_type, l.plate_type, l.plate_number, l.plate_to,
    l.quantity, l.city, l.added_at,
    (SELECT f.id FROM customer_pedido_line_photos f
     WHERE f.customer_pedido_line_id = l.id AND f.side = 'front') AS front_photo_id,
    (SELECT f.id FROM customer_pedido_line_photos f
     WHERE f.customer_pedido_line_id = l.id AND f.side = 'back') AS back_photo_id"""

# What a customer's user may see: their customer's pedidos, except the open
# ones of other users. Params: customer_id, user_id.
_VISIBLE = "p.customer_id = %s AND (p.status <> 'open' OR p.created_by = %s)"

# The lines and payment method change only in these statuses.
_EDITABLE = "p.status IN ('open', 'returned')"


# --- Pedidos ---------------------------------------------------------------


def create_open_pedido(conn: psycopg.Connection[DictRow], *, customer_id: int, user_id: int) -> int:
    """Create the user's open pedido and return its id. Raises
    psycopg.errors.UniqueViolation when the user already has one."""
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO customer_pedidos (customer_id, created_by, status) VALUES (%s, %s, %s) RETURNING id",
            (customer_id, user_id, STATUS_OPEN),
        )
        row = cur.fetchone()
        assert row is not None
        return int(row["id"])


def get_open_pedido(
    conn: psycopg.Connection[DictRow], *, customer_id: int, user_id: int,
) -> CustomerPedidoRecord | None:
    """The user's open pedido, or None when they have none."""
    with conn.cursor(row_factory=class_row(CustomerPedidoRecord)) as cur:
        cur.execute(
            f"SELECT {_PEDIDO_COLUMNS} FROM customer_pedidos p "
            "WHERE p.status = %s AND p.customer_id = %s AND p.created_by = %s",
            (STATUS_OPEN, customer_id, user_id),
        )
        return cur.fetchone()


def get_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
) -> CustomerPedidoRecord | None:
    """One pedido the user may see, or None."""
    with conn.cursor(row_factory=class_row(CustomerPedidoRecord)) as cur:
        cur.execute(
            f"SELECT {_PEDIDO_COLUMNS} FROM customer_pedidos p WHERE p.id = %s AND {_VISIBLE}",
            (pedido_id, customer_id, user_id),
        )
        return cur.fetchone()


def list_sent_pedidos(
    conn: psycopg.Connection[DictRow], *, customer_id: int, plate: str | None = None,
) -> list[CustomerPedidoRecord]:
    """Every pedido the customer's users have sent (all but the open ones),
    the last sent first. With `plate` (cleaned by the caller), only those
    with a line holding it as its plate_number or plate_to (a range's
    interior is not matched)."""
    plate_filter, params = "", [customer_id, STATUS_OPEN]
    if plate is not None:
        plate_filter = (
            " AND EXISTS (SELECT 1 FROM customer_pedido_lines l WHERE l.customer_pedido_id = p.id"
            " AND (l.plate_number = %s OR l.plate_to = %s))"
        )
        params += [plate, plate]
    with conn.cursor(row_factory=class_row(CustomerPedidoRecord)) as cur:
        cur.execute(
            f"SELECT {_PEDIDO_COLUMNS} FROM customer_pedidos p "
            f"WHERE p.customer_id = %s AND p.status <> %s{plate_filter} ORDER BY p.submitted_at DESC, p.id DESC",
            params,
        )
        return cur.fetchall()


def update_payment_method(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
    payment_method: str | None,
) -> bool:
    """Set the payment method of an open or returned pedido. False when
    nothing changed."""
    with conn.cursor() as cur:
        cur.execute(
            f"UPDATE customer_pedidos p SET payment_method = %s, updated_at = now() "
            f"WHERE p.id = %s AND {_VISIBLE} AND {_EDITABLE}",
            (payment_method, pedido_id, customer_id, user_id),
        )
        return cur.rowcount == 1


def delete_open_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
) -> bool:
    """Delete the user's open pedido and its lines. False when nothing was
    deleted."""
    with conn.cursor() as cur:
        cur.execute(
            "DELETE FROM customer_pedidos WHERE id = %s AND customer_id = %s AND created_by = %s AND status = %s",
            (pedido_id, customer_id, user_id, STATUS_OPEN),
        )
        return cur.rowcount == 1


# --- Lines -----------------------------------------------------------------


def list_lines(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
) -> list[CustomerPedidoLineRecord]:
    """The pedido's lines in the order they were added; [] when the user may
    not see it."""
    with conn.cursor(row_factory=class_row(CustomerPedidoLineRecord)) as cur:
        cur.execute(
            f"SELECT {_LINE_COLUMNS} FROM customer_pedido_lines l "
            "JOIN customer_pedidos p ON p.id = l.customer_pedido_id "
            f"WHERE p.id = %s AND {_VISIBLE} ORDER BY l.id",
            (pedido_id, customer_id, user_id),
        )
        return cur.fetchall()


def add_lines(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
    lines: Sequence[ParsedLine],
) -> bool:
    """Add the lines to an open or returned pedido. False, with nothing
    added, when the user may not change it.

    The UPDATE locks the pedido until the transaction ends, so a submit
    running at the same time either waits for these lines or refuses them.
    """
    with conn.cursor() as cur:
        cur.execute(
            f"UPDATE customer_pedidos p SET updated_at = now() WHERE p.id = %s AND {_VISIBLE} AND {_EDITABLE}",
            (pedido_id, customer_id, user_id),
        )
        if cur.rowcount != 1:
            return False
        cur.executemany(
            "INSERT INTO customer_pedido_lines "
            "(customer_pedido_id, line_type, plate_type, plate_number, plate_to, quantity, city) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s)",
            [
                (pedido_id, line.line_type, line.plate_type, line.plate_number, line.plate_to, line.quantity,
                 line.city)
                for line in lines
            ],
        )
    return True


def lock_line(
    conn: psycopg.Connection[DictRow], line_id: int, *, customer_id: int, user_id: int,
) -> bool:
    """Lock the pedido of a line about to change, as add_lines does, and set
    its updated_at. False when the user may not change that line."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE customer_pedidos p SET updated_at = now() FROM customer_pedido_lines l "
            f"WHERE l.id = %s AND p.id = l.customer_pedido_id AND {_VISIBLE} AND {_EDITABLE}",
            (line_id, customer_id, user_id),
        )
        return cur.rowcount == 1


def update_line(
    conn: psycopg.Connection[DictRow], line_id: int, *, customer_id: int, user_id: int, line: ParsedLine,
) -> bool:
    """Replace the values of one line (added_at stays) of an open or returned
    pedido. False when nothing changed."""
    if not lock_line(conn, line_id, customer_id=customer_id, user_id=user_id):
        return False
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE customer_pedido_lines SET line_type = %s, plate_type = %s, plate_number = %s, "
            "plate_to = %s, quantity = %s, city = %s WHERE id = %s",
            (line.line_type, line.plate_type, line.plate_number, line.plate_to, line.quantity, line.city, line_id),
        )
        return cur.rowcount == 1


def delete_line(
    conn: psycopg.Connection[DictRow], line_id: int, *, customer_id: int, user_id: int,
) -> bool:
    """Delete one line of an open or returned pedido. False when nothing was
    deleted."""
    if not lock_line(conn, line_id, customer_id=customer_id, user_id=user_id):
        return False
    with conn.cursor() as cur:
        cur.execute("DELETE FROM customer_pedido_lines WHERE id = %s", (line_id,))
        return cur.rowcount == 1


# --- Line photos -----------------------------------------------------------

PHOTO_SIDES = ("front", "back")
LINE_TYPE_PLATE = "placa"


def lock_plate_line(
    conn: psycopg.Connection[DictRow], line_id: int, *, customer_id: int, user_id: int,
) -> bool:
    if not lock_line(conn, line_id, customer_id=customer_id, user_id=user_id):
        return False
    with conn.cursor() as cur:
        cur.execute(
            "SELECT 1 FROM customer_pedido_lines WHERE id = %s AND line_type = %s", (line_id, LINE_TYPE_PLATE),
        )
        return cur.fetchone() is not None


def insert_line_photo(
    conn: psycopg.Connection[DictRow], line_id: int, side: str, *, file_name: str, uploaded_by: int,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO customer_pedido_line_photos (customer_pedido_line_id, side, file_name, uploaded_by) "
            "VALUES (%s, %s, %s, %s)",
            (line_id, side, file_name, uploaded_by),
        )


def delete_line_photos(
    conn: psycopg.Connection[DictRow], line_id: int, *, customer_id: int, user_id: int,
    sides: Sequence[str] = PHOTO_SIDES,
) -> list[str]:
    with conn.cursor() as cur:
        cur.execute(
            "DELETE FROM customer_pedido_line_photos f USING customer_pedido_lines l, customer_pedidos p "
            "WHERE f.customer_pedido_line_id = %s AND f.side = ANY(%s) AND l.id = f.customer_pedido_line_id "
            f"AND p.id = l.customer_pedido_id AND {_VISIBLE} AND {_EDITABLE} RETURNING f.file_name",
            (line_id, list(sides), customer_id, user_id),
        )
        return [row["file_name"] for row in cur.fetchall()]


_PHOTO_FILE = """SELECT f.file_name FROM customer_pedido_line_photos f
    JOIN customer_pedido_lines l ON l.id = f.customer_pedido_line_id
    JOIN customer_pedidos p ON p.id = l.customer_pedido_id
    WHERE p.id = %s AND l.id = %s AND f.side = %s"""


def get_line_photo_file(
    conn: psycopg.Connection[DictRow], pedido_id: int, line_id: int, side: str, *, customer_id: int, user_id: int,
) -> str | None:
    with conn.cursor() as cur:
        cur.execute(f"{_PHOTO_FILE} AND {_VISIBLE}", (pedido_id, line_id, side, customer_id, user_id))
        row = cur.fetchone()
        return row["file_name"] if row is not None else None


def get_staff_line_photo_file(
    conn: psycopg.Connection[DictRow], pedido_id: int, line_id: int, side: str,
) -> str | None:
    with conn.cursor() as cur:
        cur.execute(f"{_PHOTO_FILE} AND p.status <> 'open'", (pedido_id, line_id, side))
        row = cur.fetchone()
        return row["file_name"] if row is not None else None


# --- Duplicate warnings and the line limit --------------------------------


@dataclass
class PlateMatchRecord:
    """A line of a pedido the user may see that holds one of the plates
    looked for (as its plate_number or its plate_to)."""

    line_id: int
    customer_pedido_id: int
    status: str
    number: str | None
    plate_number: str | None
    plate_to: str | None


def find_plate_matches(
    conn: psycopg.Connection[DictRow], plates: Sequence[str], *, customer_id: int, user_id: int,
) -> list[PlateMatchRecord]:
    """The lines holding any of `plates` in the customer's pedidos the user
    may see: the sent ones (any user of the customer) and the user's own open
    one. Never another customer's or another user's open pedido."""
    if not plates:
        return []
    with conn.cursor(row_factory=class_row(PlateMatchRecord)) as cur:
        cur.execute(
            "SELECT l.id AS line_id, l.customer_pedido_id, p.status, p.number, l.plate_number, l.plate_to "
            "FROM customer_pedido_lines l JOIN customer_pedidos p ON p.id = l.customer_pedido_id "
            f"WHERE {_VISIBLE} AND (l.plate_number = ANY(%s) OR l.plate_to = ANY(%s)) "
            "ORDER BY p.number, l.id",
            (customer_id, user_id, list(plates), list(plates)),
        )
        return cur.fetchall()


def count_lines_added_since(
    conn: psycopg.Connection[DictRow], *, customer_id: int, user_id: int, window: timedelta,
) -> int:
    """How many lines still stored were added within `window` to the
    pedidos the user created."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) AS n FROM customer_pedido_lines l "
            "JOIN customer_pedidos p ON p.id = l.customer_pedido_id "
            "WHERE p.customer_id = %s AND p.created_by = %s AND l.added_at > LOCALTIMESTAMP - %s",
            (customer_id, user_id, window),
        )
        row = cur.fetchone()
        assert row is not None
        return int(row["n"])


# --- Transitions -----------------------------------------------------------


def submit_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, customer_id: int, user_id: int,
) -> bool:
    """Send an open or returned pedido to INGSE. The first submit gives it
    its number, P- plus at least four digits (P-0001, P-10000); a resend keeps
    it. False when nothing changed."""
    with conn.cursor() as cur:
        cur.execute(
            f"""
            UPDATE customer_pedidos p
            SET status = %s, submitted_at = now(), submitted_by = %s, updated_at = now(),
                number = COALESCE(p.number, (
                    SELECT 'P-' || lpad(n::text, GREATEST(4, length(n::text)), '0')
                    FROM nextval('customer_pedido_number_seq') AS n
                ))
            WHERE p.id = %s AND {_VISIBLE} AND {_EDITABLE}
            """,
            (STATUS_SUBMITTED, user_id, pedido_id, customer_id, user_id),
        )
        return cur.rowcount == 1


def return_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, returned_by: int, return_note: str,
) -> bool:
    """Send a submitted pedido with no production order back to the customer
    to fix. False when nothing changed. A staff action: it takes no
    customer_id, so a customer endpoint must never call it."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE customer_pedidos SET status = %s, returned_at = now(), returned_by = %s, return_note = %s, "
            "updated_at = now() WHERE id = %s AND status = %s AND production_order_id IS NULL",
            (STATUS_RETURNED, returned_by, return_note, pedido_id, STATUS_SUBMITTED),
        )
        return cur.rowcount == 1


def attend_pedido(
    conn: psycopg.Connection[DictRow], pedido_id: int, *, production_order_id: int, attended_by: int | None,
) -> bool:
    """Link a submitted pedido to the production order made from it; its
    status stays submitted. False when nothing changed (it already has an
    order, for one). Raises psycopg.errors.UniqueViolation when the order
    already belongs to another pedido. A staff action: it takes no
    customer_id, so a customer endpoint must never call it."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE customer_pedidos SET production_order_id = %s, attended_at = now(), attended_by = %s, "
            "updated_at = now() WHERE id = %s AND status = %s AND production_order_id IS NULL",
            (production_order_id, attended_by, pedido_id, STATUS_SUBMITTED),
        )
        return cur.rowcount == 1


TAB_TO_ATTEND = "to_attend"
TAB_RETURNED = "returned"
TAB_ATTENDED = "attended"
STAFF_TABS = (TAB_TO_ATTEND, TAB_RETURNED, TAB_ATTENDED)

_TAB_CONDITIONS = {
    TAB_TO_ATTEND: "p.status = 'submitted' AND p.production_order_id IS NULL",
    TAB_RETURNED: "p.status = 'returned'",
    TAB_ATTENDED: "p.status = 'submitted' AND p.production_order_id IS NOT NULL",
}
_TAB_ORDER = {
    TAB_TO_ATTEND: "p.submitted_at, p.id",
    TAB_RETURNED: "p.returned_at DESC, p.id DESC",
    TAB_ATTENDED: "p.attended_at DESC, p.id DESC",
}


@dataclass
class StaffPedidoRecord(CustomerPedidoRecord):
    submitted_by_username: str | None
    returned_by_username: str | None
    attended_by_username: str | None
    line_count: int


_STAFF_COLUMNS = f"""{_PEDIDO_COLUMNS},
    su.username AS submitted_by_username, ru.username AS returned_by_username,
    au.username AS attended_by_username,
    (SELECT count(*) FROM customer_pedido_lines l WHERE l.customer_pedido_id = p.id)::int AS line_count"""

_STAFF_FROM = """customer_pedidos p
    LEFT JOIN users su ON su.id = p.submitted_by
    LEFT JOIN users ru ON ru.id = p.returned_by
    LEFT JOIN users au ON au.id = p.attended_by"""


def list_staff_pedidos(conn: psycopg.Connection[DictRow], tab: str) -> list[StaffPedidoRecord]:
    with conn.cursor(row_factory=class_row(StaffPedidoRecord)) as cur:
        cur.execute(
            f"SELECT {_STAFF_COLUMNS} FROM {_STAFF_FROM} WHERE {_TAB_CONDITIONS[tab]} ORDER BY {_TAB_ORDER[tab]}",
        )
        return cur.fetchall()


def count_staff_pedidos(conn: psycopg.Connection[DictRow]) -> dict[str, int]:
    counts = ", ".join(f"count(*) FILTER (WHERE {_TAB_CONDITIONS[tab]})::int AS {tab}" for tab in STAFF_TABS)
    with conn.cursor() as cur:
        cur.execute(f"SELECT {counts} FROM customer_pedidos p")
        row = cur.fetchone()
        assert row is not None
        return {tab: int(row[tab]) for tab in STAFF_TABS}


@dataclass
class WaitingPedidoRecord:
    id: int
    number: str
    submitted_at: datetime
    waiting_count: int


def latest_waiting_pedidos(conn: psycopg.Connection[DictRow], limit: int) -> list[WaitingPedidoRecord]:
    with conn.cursor(row_factory=class_row(WaitingPedidoRecord)) as cur:
        cur.execute(
            "SELECT p.id, p.number, p.submitted_at, (count(*) OVER ())::int AS waiting_count "
            f"FROM customer_pedidos p WHERE {_TAB_CONDITIONS[TAB_TO_ATTEND]} "
            "ORDER BY p.submitted_at DESC, p.id DESC LIMIT %s",
            (limit,),
        )
        return cur.fetchall()


def get_staff_pedido(conn: psycopg.Connection[DictRow], pedido_id: int) -> StaffPedidoRecord | None:
    with conn.cursor(row_factory=class_row(StaffPedidoRecord)) as cur:
        cur.execute(
            f"SELECT {_STAFF_COLUMNS} FROM {_STAFF_FROM} WHERE p.id = %s AND p.status <> 'open'",
            (pedido_id,),
        )
        return cur.fetchone()


def lock_sent_pedido(conn: psycopg.Connection[DictRow], pedido_id: int) -> CustomerPedidoRecord | None:
    with conn.cursor(row_factory=class_row(CustomerPedidoRecord)) as cur:
        cur.execute(
            f"SELECT {_PEDIDO_COLUMNS} FROM customer_pedidos p WHERE p.id = %s AND p.status <> 'open' FOR UPDATE",
            (pedido_id,),
        )
        return cur.fetchone()


def list_staff_lines(conn: psycopg.Connection[DictRow], pedido_id: int) -> list[CustomerPedidoLineRecord]:
    with conn.cursor(row_factory=class_row(CustomerPedidoLineRecord)) as cur:
        cur.execute(
            f"SELECT {_LINE_COLUMNS} FROM customer_pedido_lines l "
            "JOIN customer_pedidos p ON p.id = l.customer_pedido_id "
            "WHERE p.id = %s AND p.status <> 'open' ORDER BY l.id",
            (pedido_id,),
        )
        return cur.fetchall()
