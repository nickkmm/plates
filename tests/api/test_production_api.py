"""Integration tests for the JSON production orders API (app/production/api.py).

The contract under test:
- GET /api/production-orders lists the board's orders, filtered by one or
  several statuses, customer, delivery date range and search; delivered
  orders only from `delivered_since` (today in Colombia by default).
- GET /api/production-orders/<id> reads one order with its plates, status
  history and declarations, never its prices.
- POST /api/production-orders/<id>/events moves it one step forward or back:
  production.manage makes every step, production.deliver only ready ->
  delivered and undoing it; a stale step answers 409 status_changed.
- Reading needs production.view; the POST needs production.manage or
  production.deliver and X-Requested-With. Every answer is JSON with
  Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta

import pytest
from psycopg.rows import tuple_row

from app.auth import repository as auth_repository
from app.declarations import repository as declarations_repository
from app.orders import repository as orders_repository
from app.production import repository as production_repository
from app.shared.timezones import BOGOTA_TZ
from tests.api._helpers import XHR, api_login, api_post
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)
from tests.core.db._helpers import make_row
from tests.web.test_declarations import _approved

LIST_URL = "/api/production-orders"
SUMMARY_KEYS = {
    "id", "order_number", "customer", "plates", "delivery_date", "has_declaration", "status",
    "status_changed_at",
}
DETAIL_KEYS = {
    "id", "order_number", "order_date", "customer", "delivery_date", "client_order_number",
    "tracking_number", "notes", "status", "status_changed_at", "plates", "events", "declaration_ids",
}
PLATE_KEYS = {
    "id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand",
    "is_voided", "is_plate_annulled", "is_batch_replacement",
}
EVENT_KEYS = {"type", "from_status", "to_status", "username", "created_at"}
STATUSES = ("pending", "in_progress", "ready", "delivered")


def _url(order_id: int) -> str:
    return f"{LIST_URL}/{order_id}"


def _events_url(order_id: int) -> str:
    return f"{LIST_URL}/{order_id}/events"


def _step(client, order_id: int, type_: str, expected_status: str):
    return api_post(client, _events_url(order_id), json={"type": type_, "expected_status": expected_status})


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"
    error = resp.get_json()["error"]
    assert error["code"] == code
    assert error["message"]
    return error


def _order(
    db_conn, order_number: str = "8001", *, requested_by: str = "TRANSITOS SAS", order_date: date = date(2026, 9, 3),
    plates: tuple[dict, ...] = ({"plate_number": "ABC123"},), **order_fields,
) -> int:
    """An order with one priced plate per entry of `plates` (the API must hide the price)."""
    header = make_row(order_number=order_number, order_date=order_date, requested_by=requested_by, **order_fields)
    order_id = orders_repository.insert_order(db_conn, row=header, customer_id=None, created_by=None)
    for plate in plates:
        row = make_row(
            order_number=order_number, order_date=order_date, requested_by=requested_by,
            unit_price=1954000, **plate,
        )
        orders_repository.insert_plate(db_conn, order_id=order_id, row=row, is_possible_duplicate=False)
    return order_id


def _set_status(db_conn, order_id: int, status: str) -> None:
    with db_conn.cursor() as cur:
        cur.execute("UPDATE production_orders SET production_status = %s WHERE id = %s", (status, order_id))


def _status(db_conn, order_id: int) -> str | None:
    return production_repository.get_production_status(db_conn, order_id)


def _event_count(db_conn, order_id: int) -> int:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("SELECT count(*) FROM production_order_events WHERE order_id = %s", (order_id,))
        return cur.fetchone()[0]


def _delivered_at(db_conn, order_id: int, moment: datetime) -> None:
    """Mark the order delivered by an event at `moment` (stored as naive UTC)."""
    _set_status(db_conn, order_id, "delivered")
    with db_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO production_order_events (order_id, from_status, to_status, created_at) "
            "VALUES (%s, 'ready', 'delivered', %s)",
            (order_id, moment.astimezone(UTC).replace(tzinfo=None)),
        )


def _ids(resp) -> list[int]:
    assert resp.status_code == 200, resp.get_json()
    return [item["id"] for item in resp.get_json()["items"]]


def _custom_role_user(db_conn, permissions: tuple[str, ...]) -> None:
    """Give the point-of-sale user only a custom role with `permissions`."""
    auth_repository.create_role(db_conn, name="custom_role", label="Personalizado", permissions=list(permissions))
    user = auth_repository.get_user_by_username(db_conn, PUNTO_VENTA_USERNAME)
    assert user is not None
    auth_repository.set_user_roles(db_conn, user.id, ["custom_role"])
    db_conn.commit()


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def production(client, clean_db):
    assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
    return client


@pytest.fixture
def point_of_sale(client, clean_db):
    assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
    return client


class TestList:
    def test_lists_every_order_with_its_summary_fields(self, admin, db_conn):
        order_id = _order(
            db_conn, delivery_date=date(2026, 9, 10),
            plates=({"plate_number": "ABC123"}, {"plate_number": "XYZ99", "is_voided": True},
                    {"plate_number": "MNO45", "plate_type": "MOTO PARTICULAR"}),
        )
        resp = admin.get(LIST_URL)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        items = resp.get_json()["items"]
        assert len(items) == 1
        item = items[0]
        assert set(item) == SUMMARY_KEYS
        assert item["id"] == order_id
        assert item["order_number"] == "8001"
        assert item["customer"] == "TRANSITOS SAS"
        assert item["plates"] == [
            {"plate_number": "ABC123", "plate_type": "CARRO PARTICULAR"},
            {"plate_number": "MNO45", "plate_type": "MOTO PARTICULAR"},
        ]
        assert item["delivery_date"] == "2026-09-10"
        assert item["has_declaration"] is False
        assert item["status"] == "pending"
        assert item["status_changed_at"]

    def test_has_declaration(self, admin, db_conn):
        declaration_id = _approved(db_conn)
        order_id = _order(db_conn)
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        other = _order(db_conn, "8002")
        flags = {item["id"]: item["has_declaration"] for item in admin.get(LIST_URL).get_json()["items"]}
        assert flags == {order_id: True, other: False}

    def test_one_status(self, admin, db_conn):
        pending = _order(db_conn, "1")
        ready = _order(db_conn, "2")
        _set_status(db_conn, ready, "ready")
        assert _ids(admin.get(LIST_URL, query_string={"status": "ready"})) == [ready]
        assert _ids(admin.get(LIST_URL, query_string={"status": "pending"})) == [pending]

    def test_several_statuses(self, admin, db_conn):
        ids = {status: _order(db_conn, str(n)) for n, status in enumerate(STATUSES)}
        for status, order_id in ids.items():
            _set_status(db_conn, order_id, status)
        listed = _ids(admin.get(LIST_URL, query_string={"status": "pending,ready"}))
        assert sorted(listed) == sorted([ids["pending"], ids["ready"]])

    def test_blank_status_is_every_status(self, admin, db_conn):
        ids = {status: _order(db_conn, str(n)) for n, status in enumerate(STATUSES)}
        for status, order_id in ids.items():
            _set_status(db_conn, order_id, status)
        assert sorted(_ids(admin.get(LIST_URL, query_string={"status": " "}))) == sorted(ids.values())

    @pytest.mark.parametrize("status", ["foo", "pending,foo", "pending,", "Pending"])
    def test_unknown_status_is_400(self, admin, db_conn, status):
        _order(db_conn)
        _assert_error(admin.get(LIST_URL, query_string={"status": status}), 400, "invalid_filter")

    def test_customer(self, admin, db_conn):
        transitos = _order(db_conn, "1", requested_by="TRANSITOS SAS")
        _order(db_conn, "2", requested_by="PEDRO PEREZ")
        assert _ids(admin.get(LIST_URL, query_string={"customer": "  transitos "})) == [transitos]

    def test_delivery_date_range(self, admin, db_conn):
        early = _order(db_conn, "1", delivery_date=date(2026, 9, 1))
        middle = _order(db_conn, "2", delivery_date=date(2026, 9, 5))
        late = _order(db_conn, "3", delivery_date=date(2026, 9, 9))
        _order(db_conn, "4")  # no delivery_date: left out once a bound is given
        bounds = {"delivery_from": "2026-09-05", "delivery_to": "2026-09-09"}
        assert sorted(_ids(admin.get(LIST_URL, query_string=bounds))) == [middle, late]
        assert sorted(_ids(admin.get(LIST_URL, query_string={"delivery_from": "2026-09-05"}))) == [middle, late]
        assert sorted(_ids(admin.get(LIST_URL, query_string={"delivery_to": "2026-09-05"}))) == [early, middle]

    @pytest.mark.parametrize("key", ["delivery_from", "delivery_to", "delivered_since"])
    @pytest.mark.parametrize("value", ["2026-13-01", "05/09/2026", "ayer"])
    def test_invalid_date_is_400(self, admin, db_conn, key, value):
        _assert_error(admin.get(LIST_URL, query_string={key: value}), 400, "invalid_filter")

    def test_q_by_order_number(self, admin, db_conn):
        wanted = _order(db_conn, "NT 895")
        _order(db_conn, "8002", plates=({"plate_number": "QQQ111"},))
        assert _ids(admin.get(LIST_URL, query_string={"q": "nt 895"})) == [wanted]

    def test_q_by_plate_typed_with_a_space(self, admin, db_conn):
        wanted = _order(db_conn, "1", plates=({"plate_number": "ABC123"},))
        _order(db_conn, "2", plates=({"plate_number": "XYZ789"},))
        assert _ids(admin.get(LIST_URL, query_string={"q": "abc 123"})) == [wanted]

    def test_fully_voided_order_is_excluded(self, admin, db_conn):
        kept = _order(db_conn, "1")
        _order(db_conn, "2", plates=({"plate_number": "VVV111", "is_voided": True},))
        assert _ids(admin.get(LIST_URL)) == [kept]

    def test_delivered_today_by_default_and_earlier_with_delivered_since(self, admin, db_conn):
        today = datetime.now(BOGOTA_TZ).date()
        yesterday = today - timedelta(days=1)
        old = _order(db_conn, "1")
        _delivered_at(db_conn, old, datetime.combine(yesterday, time(12, 0), tzinfo=BOGOTA_TZ))
        recent = _order(db_conn, "2")
        _delivered_at(db_conn, recent, datetime.combine(today, time(0, 1), tzinfo=BOGOTA_TZ))
        pending = _order(db_conn, "3")

        assert sorted(_ids(admin.get(LIST_URL))) == sorted([recent, pending])
        assert _ids(admin.get(LIST_URL, query_string={"status": "delivered"})) == [recent]
        widened = {"status": "delivered", "delivered_since": yesterday.isoformat()}
        assert sorted(_ids(admin.get(LIST_URL, query_string=widened))) == sorted([old, recent])

    def test_delivered_since_never_hides_other_statuses(self, admin, db_conn):
        pending = _order(db_conn, "1")
        future = (datetime.now(BOGOTA_TZ).date() + timedelta(days=30)).isoformat()
        assert _ids(admin.get(LIST_URL, query_string={"delivered_since": future})) == [pending]

    def test_sort_order(self, admin, db_conn):
        older = _order(db_conn, "1", order_date=date(2026, 9, 1))
        newer = _order(db_conn, "2", order_date=date(2026, 9, 2))
        _set_status(db_conn, newer, "ready")
        assert _ids(admin.get(LIST_URL, query_string={"status": "pending,ready"})) == [older, newer]
        assert _ids(admin.get(LIST_URL)) == [newer, older]
        assert _ids(admin.get(LIST_URL, query_string={"status": "ready,delivered,pending"})) == [newer, older]

    def test_needs_production_view(self, client, db_conn):
        _custom_role_user(db_conn, ("inventory.manage",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(client.get(LIST_URL), 403, "forbidden")

    def test_no_token_is_401(self, client, clean_db):
        _assert_error(client.get(LIST_URL), 401, "not_authenticated")


class TestDetail:
    def test_returns_the_header_every_plate_the_timeline_and_declarations(self, admin, production, db_conn):
        order_id = _order(
            db_conn, delivery_date=date(2026, 9, 10), client_order_number="P-77", tracking_number="G-1",
            notes="Urgente", receipt_type="FACTURA", receipt_number="R-555", payment_method="EFECTIVO",
            plates=(
                {"plate_number": "ABC123", "city": "CALI", "reason": "DETERIORO", "vehicle_brand": "MAZDA"},
                {"plate_number": "XYZ99", "is_voided": True},
            ),
        )
        second, first = _approved(db_conn, name="BETO", plate="BBB222"), _approved(db_conn)
        for declaration_id in (first, second):
            declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        for type_, expected in (("advance", "pending"), ("advance", "in_progress"), ("undo", "ready")):
            assert _step(production, order_id, type_, expected).status_code == 200

        resp = admin.get(_url(order_id))
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == DETAIL_KEYS
        assert "unit_price" not in resp.get_data(as_text=True)
        assert "R-555" not in resp.get_data(as_text=True) and "EFECTIVO" not in resp.get_data(as_text=True)
        assert (body["id"], body["order_number"], body["order_date"], body["customer"]) == (
            order_id, "8001", "2026-09-03", "TRANSITOS SAS",
        )
        assert (body["delivery_date"], body["client_order_number"], body["tracking_number"], body["notes"]) == (
            "2026-09-10", "P-77", "G-1", "Urgente",
        )
        assert body["status"] == "in_progress"
        assert body["status_changed_at"]
        assert [set(p) for p in body["plates"]] == [PLATE_KEYS, PLATE_KEYS]
        first_plate, voided = body["plates"]
        assert (first_plate["plate_number"], first_plate["city"], first_plate["reason"]) == ("ABC123", "CALI", "DETERIORO")
        assert (first_plate["vehicle_brand"], first_plate["quantity"], first_plate["is_voided"]) == ("MAZDA", 1, False)
        assert (voided["plate_number"], voided["is_voided"]) == ("XYZ99", True)
        assert all(set(e) == EVENT_KEYS for e in body["events"])
        assert [(e["type"], e["from_status"], e["to_status"], e["username"]) for e in body["events"]] == [
            ("advance", "pending", "in_progress", PRODUCCION_USERNAME),
            ("advance", "in_progress", "ready", PRODUCCION_USERNAME),
            ("undo", "ready", "in_progress", PRODUCCION_USERNAME),
        ]
        assert body["declaration_ids"] == sorted([first, second])

    def test_fully_voided_order_still_answers(self, admin, db_conn):
        order_id = _order(db_conn, plates=({"plate_number": "VVV111", "is_voided": True},))
        assert admin.get(_url(order_id)).status_code == 200

    def test_unknown_order_is_404(self, admin, clean_db):
        _assert_error(admin.get(_url(999999)), 404, "not_found")

    def test_needs_production_view(self, client, db_conn):
        order_id = _order(db_conn)
        _custom_role_user(db_conn, ("inventory.manage",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(client.get(_url(order_id)), 403, "forbidden")

    def test_no_token_is_401(self, client, db_conn):
        _assert_error(client.get(_url(_order(db_conn))), 401, "not_authenticated")


class TestEvents:
    @pytest.mark.parametrize(("start", "after"), [
        ("pending", "in_progress"), ("in_progress", "ready"), ("ready", "delivered"),
    ])
    def test_production_advances_from_every_status(self, production, db_conn, start, after):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, start)
        resp = _step(production, order_id, "advance", start)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == DETAIL_KEYS
        assert body["status"] == after
        assert (body["events"][-1]["type"], body["events"][-1]["from_status"], body["events"][-1]["to_status"]) == (
            "advance", start, after,
        )
        assert body["events"][-1]["username"] == PRODUCCION_USERNAME
        assert _status(db_conn, order_id) == after

    @pytest.mark.parametrize(("start", "after"), [
        ("delivered", "ready"), ("ready", "in_progress"), ("in_progress", "pending"),
    ])
    def test_production_undoes_from_every_status(self, production, db_conn, start, after):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, start)
        resp = _step(production, order_id, "undo", start)
        assert resp.status_code == 200
        assert resp.get_json()["status"] == after
        assert resp.get_json()["events"][-1]["type"] == "undo"
        assert _status(db_conn, order_id) == after

    def test_advance_from_pending_logs_the_change(self, production, db_conn, caplog):
        order_id = _order(db_conn)
        with caplog.at_level("INFO"):
            resp = _step(production, order_id, "advance", "pending")
        assert resp.status_code == 200
        assert resp.get_json()["status"] == "in_progress"
        assert f"production status: user={PRODUCCION_USERNAME} order_id={order_id} pending -> in_progress" in caplog.text

    @pytest.mark.parametrize("start", ["pending", "in_progress"])
    def test_point_of_sale_may_not_advance_before_ready(self, point_of_sale, db_conn, start):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, start)
        _assert_error(_step(point_of_sale, order_id, "advance", start), 403, "forbidden")
        assert _status(db_conn, order_id) == start
        assert _event_count(db_conn, order_id) == 0

    def test_point_of_sale_delivers_and_undoes_the_delivery(self, point_of_sale, db_conn):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        resp = _step(point_of_sale, order_id, "advance", "ready")
        assert resp.status_code == 200
        assert resp.get_json()["status"] == "delivered"
        resp = _step(point_of_sale, order_id, "undo", "delivered")
        assert resp.status_code == 200
        assert resp.get_json()["status"] == "ready"
        assert [e["username"] for e in resp.get_json()["events"]] == [PUNTO_VENTA_USERNAME] * 2

    @pytest.mark.parametrize("start", ["in_progress", "ready"])
    def test_point_of_sale_may_not_undo_other_steps(self, point_of_sale, db_conn, start):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, start)
        _assert_error(_step(point_of_sale, order_id, "undo", start), 403, "forbidden")
        assert _status(db_conn, order_id) == start
        assert _event_count(db_conn, order_id) == 0

    def test_stale_expected_status_is_409(self, production, db_conn):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        error = _assert_error(_step(production, order_id, "advance", "pending"), 409, "status_changed")
        assert error["message"] == (
            "El estado de la orden cambió mientras tanto. Revisa el estado actual e inténtalo de nuevo."
        )
        assert error["current_status"] == "ready"
        assert _status(db_conn, order_id) == "ready"
        assert _event_count(db_conn, order_id) == 0

    def test_advancing_delivered_is_409(self, production, db_conn):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "delivered")
        error = _assert_error(_step(production, order_id, "advance", "delivered"), 409, "status_changed")
        assert error["message"] == "La orden ya fue entregada."
        assert error["current_status"] == "delivered"
        assert _event_count(db_conn, order_id) == 0

    def test_undoing_pending_is_409(self, production, db_conn):
        order_id = _order(db_conn)
        error = _assert_error(_step(production, order_id, "undo", "pending"), 409, "status_changed")
        assert error["message"] == "La orden todavía no ha empezado."
        assert error["current_status"] == "pending"
        assert _event_count(db_conn, order_id) == 0

    def test_unknown_expected_status_is_409(self, production, db_conn):
        order_id = _order(db_conn)
        error = _assert_error(_step(production, order_id, "advance", "bogus"), 409, "status_changed")
        assert error["current_status"] == "pending"

    @pytest.mark.parametrize("body", [
        {"type": "jump", "expected_status": "pending"},
        [],
        "advance",
        {"type": "advance", "expected_status": "pending", "extra": 1},
        {"type": "advance"},
        {"expected_status": "pending"},
        {"type": "advance", "expected_status": 1},
        {"type": None, "expected_status": "pending"},
    ])
    def test_invalid_body_is_400(self, production, db_conn, body):
        order_id = _order(db_conn)
        resp = api_post(production, _events_url(order_id), json=body)
        _assert_error(resp, 400, "invalid_body")
        assert _event_count(db_conn, order_id) == 0

    def test_not_json_is_400(self, production, db_conn):
        order_id = _order(db_conn)
        resp = api_post(production, _events_url(order_id), data="type=advance", content_type="text/plain")
        _assert_error(resp, 400, "invalid_body")

    def test_unknown_order_is_404(self, production, clean_db):
        _assert_error(_step(production, 999999, "advance", "pending"), 404, "not_found")

    def test_missing_requested_with_is_403(self, production, db_conn):
        order_id = _order(db_conn)
        resp = production.post(_events_url(order_id), json={"type": "advance", "expected_status": "pending"})
        _assert_error(resp, 403, "missing_requested_with")
        assert _status(db_conn, order_id) == "pending"

    def test_needs_manage_or_deliver(self, client, db_conn):
        order_id = _order(db_conn)
        _custom_role_user(db_conn, ("production.view",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(_step(client, order_id, "advance", "pending"), 403, "forbidden")
        assert _event_count(db_conn, order_id) == 0

    def test_no_token_is_401(self, client, db_conn):
        order_id = _order(db_conn)
        resp = client.post(_events_url(order_id), json={"type": "advance", "expected_status": "pending"}, headers=XHR)
        _assert_error(resp, 401, "not_authenticated")
