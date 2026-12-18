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

import io
import uuid
from datetime import UTC, date, datetime, time, timedelta

import pytest
from psycopg.rows import tuple_row

from app.auth import repository as auth_repository
from app.declarations import repository as declarations_repository
from app.declarations.service import DeclarationInput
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
from tests.core.test_declarations import _card, _input, _owner
from tests.core.test_uploads import png_bytes, signed_png
from tests.declaration_fixtures import _approved, _submit_approved

LIST_URL = "/api/production-orders"
SUMMARY_KEYS = {
    "id", "order_number", "customer", "plates", "delivery_date", "has_declaration", "status",
    "status_changed_at",
}
DETAIL_KEYS = {
    "id", "order_number", "order_date", "customer", "delivery_date", "client_order_number",
    "tracking_number", "notes", "received_by", "status", "status_changed_at", "plates", "events",
    "declaration_ids", "declarations", "delivery",
}
DECLARATION_KEYS = {
    "id", "status", "declarant_name", "declarant_document_type", "declarant_document_number", "declarant_phone",
    "has_id_front", "has_id_back", "cards",
}
CARD_KEYS = {
    "id", "plate_number", "vehicle_type", "reason", "is_loss", "plate_quantity", "transit_license",
    "engine_number", "chassis_number", "registered_in", "vehicle_brand", "has_front", "has_back",
    "has_used_plates",
}
DELIVERY_KEYS = {
    "legacy", "received_by_name", "received_by_document", "delivered_at", "delivered_by", "has_signature",
}
MSG_SIGNATURE_REQUIRED = "Para entregar el pedido se necesita la firma de quien recibe."
PLATE_KEYS = {
    "id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand",
    "is_voided", "is_plate_annulled", "is_batch_replacement", "material",
}
EVENT_KEYS = {"type", "from_status", "to_status", "username", "created_at"}
STATUSES = ("pending", "in_progress", "ready", "delivered")


def _url(order_id: int) -> str:
    return f"{LIST_URL}/{order_id}"


def _events_url(order_id: int) -> str:
    return f"{LIST_URL}/{order_id}/events"


def _step(client, order_id: int, type_: str, expected_status: str):
    return api_post(client, _events_url(order_id), json={"type": type_, "expected_status": expected_status})


def _delivery_url(order_id: int) -> str:
    return f"{LIST_URL}/{order_id}/delivery"


def _signature_url(order_id: int) -> str:
    return f"{LIST_URL}/{order_id}/delivery/signature"


_UNSET = object()


def _deliver(
    client, order_id: int, *, name: str = "ANA PÉREZ", document: str | None = "1012345678",
    signature: object = _UNSET, expected_status: str = "ready", headers: dict | None = None,
):
    """The multipart delivery POST; `signature=None` sends no file."""
    data: dict[str, object] = {"received_by_name": name, "expected_status": expected_status}
    if document is not None:
        data["received_by_document"] = document
    content = signed_png() if signature is _UNSET else signature
    if content is not None:
        data["signature"] = (io.BytesIO(content), "firma.png", "image/png")
    return client.post(
        _delivery_url(order_id), data=data, content_type="multipart/form-data",
        headers=XHR if headers is None else headers,
    )


def _deliveries(db_conn, order_id: int) -> list[tuple]:
    """(signature_key, voided_at, voided_by) of every delivery row of the order, oldest first."""
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(
            "SELECT signature_key, voided_at, voided_by FROM order_deliveries "
            "WHERE production_order_id = %s ORDER BY id",
            (order_id,),
        )
        return cur.fetchall()


def _user_id(db_conn, username: str) -> int:
    user = auth_repository.get_user_by_username(db_conn, username)
    assert user is not None
    return user.id


@pytest.fixture
def uploads(tmp_path, monkeypatch):
    root = tmp_path / "uploads"
    monkeypatch.setenv("UPLOADS_DIR", str(root))
    return root


def _files(root) -> list[str]:
    return sorted(p.name for p in root.iterdir()) if root.exists() else []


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
    plates: tuple[dict, ...] = ({"plate_number": "ABC123"},), customer_id: int | None = None, **order_fields,
) -> int:
    """An order with one priced plate per entry of `plates` (the API must hide the price)."""
    header = make_row(order_number=order_number, order_date=order_date, requested_by=requested_by, **order_fields)
    order_id = orders_repository.insert_order(db_conn, row=header, customer_id=customer_id, created_by=None)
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


def _customer(db_conn, name: str) -> int:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("INSERT INTO customers (name, type) VALUES (%s, 'CLIENTE') RETURNING id", (name,))
        return cur.fetchone()[0]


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

    def test_customer_id_is_exact(self, admin, db_conn):
        ana, juana = _customer(db_conn, "ANA"), _customer(db_conn, "JUANA")
        ana_order = _order(db_conn, "1", requested_by="ANA", customer_id=ana)
        _order(db_conn, "2", requested_by="JUANA", customer_id=juana)
        _order(db_conn, "3", requested_by="ANA")  # no customer_id: never matched
        assert _ids(admin.get(LIST_URL, query_string={"customer_id": str(ana)})) == [ana_order]
        assert _ids(admin.get(LIST_URL, query_string={"customer_id": f" {ana} "})) == [ana_order]

    def test_customer_id_with_status(self, admin, db_conn):
        ana, other = _customer(db_conn, "ANA"), _customer(db_conn, "PEDRO")
        ready = _order(db_conn, "1", requested_by="ANA", customer_id=ana)
        _order(db_conn, "2", requested_by="ANA", customer_id=ana)  # pending
        _set_status(db_conn, _order(db_conn, "3", requested_by="PEDRO", customer_id=other), "ready")
        _set_status(db_conn, ready, "ready")
        query = {"status": "ready", "customer_id": str(ana)}
        assert _ids(admin.get(LIST_URL, query_string=query)) == [ready]

    @pytest.mark.parametrize("value", ["abc", "1.5", "0", "-3"])
    def test_invalid_customer_id_is_400(self, admin, db_conn, value):
        _assert_error(admin.get(LIST_URL, query_string={"customer_id": value}), 400, "invalid_filter")

    def test_blank_customer_id_is_ignored(self, admin, db_conn):
        first, second = _order(db_conn, "1"), _order(db_conn, "2")
        assert sorted(_ids(admin.get(LIST_URL, query_string={"customer_id": "  "}))) == [first, second]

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

    def test_received_by_is_the_stored_name_or_null(self, admin, db_conn):
        named, unnamed = _order(db_conn, "8001", received_by="JUAN PEREZ"), _order(db_conn, "8002", received_by=None)
        assert admin.get(_url(named)).get_json()["received_by"] == "JUAN PEREZ"
        assert admin.get(_url(unnamed)).get_json()["received_by"] is None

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


def _declaration_with_photos(uploads) -> tuple[DeclarationInput, list[str]]:
    """A declaration with the cédula and two cards (a DETERIORO with every
    photo, a PÉRDIDA with only its front), its photo files stored; returns the
    input and the stored names."""
    uploads.mkdir(parents=True, exist_ok=True)
    names = [f"{uuid.uuid4().hex}.jpg" for _ in range(5)]
    for name in names:
        (uploads / name).write_bytes(b"\xff\xd8\xff\xe0photo")
    id_front, id_back, front, back, used = names
    inp = _input(
        declarant=_owner(name="MARIA LOPEZ", document_type="CÉDULA", document_number="1020304050", phone="3001112233"),
        cards=[
            _card(plate_number="ABC123", transit_license="LIC-001", front_file=front, back_file=back,
                  used_plates_file=used),
            _card(plate_number="DEF456", transit_license="LIC-002", reason="PÉRDIDA", plate_quantity=2,
                  vehicle_type="MOTO PARTICULAR", engine_number=None, front_file=names[2], back_file=None,
                  used_plates_file=None),
        ],
        id_front_file=id_front, id_back_file=id_back,
    )
    return inp, names


class TestDetailDeclarations:
    def test_a_linked_declaration_comes_back_with_every_field(self, admin, db_conn, uploads):
        inp, names = _declaration_with_photos(uploads)
        declaration_id = _submit_approved(db_conn, inp)
        other_id = _approved(db_conn, name="OTRA PERSONA", plate="ZZZ999")
        order_id = _order(db_conn, plates=({"plate_number": "ABC123", "plate_type": "CARRO PÚBLICO"},))
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        db_conn.commit()

        resp = admin.get(_url(order_id))
        assert resp.status_code == 200
        body = resp.get_json()
        assert body["declaration_ids"] == [declaration_id]
        assert other_id not in [d["id"] for d in body["declarations"]]
        (declaration,) = body["declarations"]
        assert set(declaration) == DECLARATION_KEYS
        assert declaration["id"] == declaration_id
        assert declaration["status"] == "approved"
        assert (
            declaration["declarant_name"], declaration["declarant_document_type"],
            declaration["declarant_document_number"], declaration["declarant_phone"],
        ) == ("MARIA LOPEZ", "CÉDULA", "1020304050", "3001112233")
        assert (declaration["has_id_front"], declaration["has_id_back"]) == (True, True)
        assert [set(c) for c in declaration["cards"]] == [CARD_KEYS, CARD_KEYS]
        deterioration, loss = declaration["cards"]
        assert deterioration["id"] and loss["id"] and deterioration["id"] != loss["id"]
        assert (deterioration["plate_number"], deterioration["reason"], deterioration["is_loss"]) == (
            "ABC123", "DETERIORO", False,
        )
        assert (deterioration["transit_license"], deterioration["engine_number"], deterioration["chassis_number"]) == (
            "LIC-001", "ENG1", "CHA1",
        )
        assert (deterioration["vehicle_type"], deterioration["registered_in"], deterioration["vehicle_brand"]) == (
            "CARRO PARTICULAR", "MEDELLÍN", "MAZDA",
        )
        assert (deterioration["has_front"], deterioration["has_back"], deterioration["has_used_plates"]) == (
            True, True, True,
        )
        assert (loss["plate_number"], loss["reason"], loss["is_loss"], loss["plate_quantity"]) == (
            "DEF456", "PÉRDIDA", True, 2,
        )
        assert (loss["vehicle_type"], loss["engine_number"]) == ("MOTO PARTICULAR", None)
        assert (loss["has_front"], loss["has_back"], loss["has_used_plates"]) == (True, False, False)
        assert body["plates"][0]["material"] == "PÚBLICO"

        text = resp.get_data(as_text=True)
        assert "_path" not in text
        for name in names:
            assert name not in text
        for private in ("sig.png", "1.1.1.1", "submitter_ip", "review_note", "owner_data", "signature_file"):
            assert private not in text

    def test_a_declaration_without_photos_has_false_flags(self, admin, db_conn):
        inp = _input(
            cards=[_card(front_file=None, back_file=None, used_plates_file=None)],
            id_front_file=None, id_back_file=None,
        )
        declaration_id = _submit_approved(db_conn, inp)
        order_id = _order(db_conn)
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        db_conn.commit()
        (declaration,) = admin.get(_url(order_id)).get_json()["declarations"]
        assert (declaration["has_id_front"], declaration["has_id_back"]) == (False, False)
        (card,) = declaration["cards"]
        assert (card["has_front"], card["has_back"], card["has_used_plates"], card["is_loss"]) == (
            False, False, False, False,
        )

    def test_an_order_without_declarations_has_an_empty_list(self, admin, db_conn):
        body = admin.get(_url(_order(db_conn))).get_json()
        assert (body["declaration_ids"], body["declarations"]) == ([], [])

    @pytest.mark.parametrize("plate_type,material", [
        ("CARRO PARTICULAR", "CARRO PARTICULAR"), ("MOTO CARRO PARTICULAR", "MOTO PARTICULAR"),
        ("REMOLQUE", "PÚBLICO"),
    ])
    def test_each_plate_has_its_material(self, admin, db_conn, plate_type, material):
        order_id = _order(db_conn, plates=({"plate_number": "ABC123", "plate_type": plate_type},))
        assert admin.get(_url(order_id)).get_json()["plates"][0]["material"] == material

    def test_a_production_view_user_gets_the_same_data_but_not_the_pdf(self, client, db_conn, uploads):
        inp, _names = _declaration_with_photos(uploads)
        declaration_id = _submit_approved(db_conn, inp)
        order_id = _order(db_conn)
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        _custom_role_user(db_conn, ("production.view",))
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        as_admin = client.get(_url(order_id)).get_json()["declarations"]
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        resp = client.get(_url(order_id))
        assert resp.status_code == 200
        assert resp.get_json()["declarations"] == as_admin
        assert client.get(f"/api/declarations/{declaration_id}/pdf").status_code == 404

    def test_the_new_fields_come_back_from_the_step_and_delivery_endpoints(self, production, db_conn, uploads):
        declaration_id = _approved(db_conn)
        order_id = _order(db_conn)
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        db_conn.commit()
        body = _step(production, order_id, "advance", "pending").get_json()
        assert [d["id"] for d in body["declarations"]] == [declaration_id]
        assert body["plates"][0]["material"] == "CARRO PARTICULAR"
        _set_status(db_conn, order_id, "ready")
        db_conn.commit()
        body = _deliver(production, order_id).get_json()
        assert [d["id"] for d in body["declarations"]] == [declaration_id]
        assert body["delivery"]["has_signature"] is True


class TestEvents:
    @pytest.mark.parametrize(("start", "after"), [("pending", "in_progress"), ("in_progress", "ready")])
    def test_a_production_user_advances_from_every_status(self, production, db_conn, start, after):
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
    def test_a_production_user_undoes_from_every_status(self, production, db_conn, start, after):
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

    @pytest.mark.parametrize("client_fixture", ["production", "point_of_sale"])
    def test_advance_from_ready_needs_the_signature(self, request, db_conn, client_fixture):
        client = request.getfixturevalue(client_fixture)
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        error = _assert_error(_step(client, order_id, "advance", "ready"), 409, "signature_required")
        assert error["message"] == MSG_SIGNATURE_REQUIRED
        assert error["current_status"] == "ready"
        assert _status(db_conn, order_id) == "ready"
        assert _event_count(db_conn, order_id) == 0
        assert _deliveries(db_conn, order_id) == []

    def test_point_of_sale_delivers_and_undoes_the_delivery(self, point_of_sale, db_conn, uploads):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        resp = _deliver(point_of_sale, order_id)
        assert resp.status_code == 201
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


class TestDelivery:
    def test_admin_delivers_a_ready_order_with_the_signature(self, admin, db_conn, uploads, caplog):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        with caplog.at_level("INFO"):
            resp = _deliver(admin, order_id, name="  ANA PÉREZ  ", document="  ")
        assert resp.status_code == 201, resp.get_json()
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == DETAIL_KEYS
        assert body["status"] == "delivered"
        last = body["events"][-1]
        assert (last["type"], last["from_status"], last["to_status"], last["username"]) == (
            "advance", "ready", "delivered", TEST_USERNAME,
        )
        delivery = body["delivery"]
        assert set(delivery) == DELIVERY_KEYS
        assert delivery["legacy"] is False and delivery["has_signature"] is True
        assert delivery["received_by_name"] == "ANA PÉREZ"
        assert delivery["received_by_document"] is None
        assert delivery["delivered_by"] == TEST_USERNAME
        assert delivery["delivered_at"]
        rows = _deliveries(db_conn, order_id)
        assert len(rows) == 1 and rows[0][1] is None
        assert _files(uploads) == [rows[0][0]]
        assert (uploads / rows[0][0]).read_bytes() == signed_png()
        assert f"production status: user={TEST_USERNAME} order_id={order_id} ready -> delivered" in caplog.text

    def test_keeps_the_document(self, admin, db_conn, uploads):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        resp = _deliver(admin, order_id, document=" 1012345678 ")
        assert resp.status_code == 201
        assert resp.get_json()["delivery"]["received_by_document"] == "1012345678"

    @pytest.mark.parametrize("status", ["pending", "in_progress", "delivered"])
    def test_an_order_that_is_not_ready_is_409(self, admin, db_conn, uploads, status):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, status)
        error = _assert_error(_deliver(admin, order_id), 409, "status_changed")
        assert error["current_status"] == status
        assert _status(db_conn, order_id) == status
        assert _event_count(db_conn, order_id) == 0
        assert _deliveries(db_conn, order_id) == []
        assert _files(uploads) == []

    @pytest.mark.parametrize("expected_status", ["pending", "in_progress", "delivered", "bogus"])
    def test_a_stale_expected_status_is_409(self, admin, db_conn, uploads, expected_status):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        error = _assert_error(_deliver(admin, order_id, expected_status=expected_status), 409, "status_changed")
        assert error["current_status"] == "ready"
        assert _status(db_conn, order_id) == "ready"
        assert _deliveries(db_conn, order_id) == []
        assert _files(uploads) == []

    def test_an_active_delivery_left_on_a_ready_order_is_409(self, admin, db_conn, uploads):
        """The partial unique index refuses a second active row: nothing is
        committed and the new file is removed."""
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        production_repository.insert_delivery(
            db_conn, order_id, received_by_name="ANA", received_by_document=None, signature_key="old.png",
            user_id=None,
        )
        error = _assert_error(_deliver(admin, order_id), 409, "status_changed")
        assert error["current_status"] == "ready"
        assert _status(db_conn, order_id) == "ready"
        assert _event_count(db_conn, order_id) == 0
        assert [row[0] for row in _deliveries(db_conn, order_id)] == ["old.png"]
        assert _files(uploads) == []

    @pytest.mark.parametrize(("kwargs", "field", "fragment"), [
        ({"name": ""}, "received_by_name", "nombre"),
        ({"name": "   "}, "received_by_name", "nombre"),
        ({"name": "A" * 121}, "received_by_name", "120"),
        ({"document": "1" * 31}, "received_by_document", "30"),
        ({"signature": None}, "signature", "Falta la firma"),
        ({"signature": b"%PDF-1.7 nope"}, "signature", "PNG"),
        ({"signature": signed_png() + b"\x00" * (200 * 1024)}, "signature", "200 KB"),
        ({"signature": png_bytes([[(0, 0, 0, 0)] * 4] * 4)}, "signature", "en blanco"),
    ], ids=["no-name", "blank-name", "long-name", "long-document", "no-signature", "not-png", "oversize", "blank"])
    def test_bad_fields_are_400(self, admin, db_conn, uploads, kwargs, field, fragment):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        error = _assert_error(_deliver(admin, order_id, **kwargs), 400, "invalid_fields")
        assert set(error["fields"]) == {field}
        assert fragment in error["fields"][field]
        assert _status(db_conn, order_id) == "ready"
        assert _deliveries(db_conn, order_id) == []
        assert _files(uploads) == []

    def test_missing_expected_status_is_400(self, admin, db_conn, uploads):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        resp = admin.post(
            _delivery_url(order_id), headers=XHR, content_type="multipart/form-data",
            data={"received_by_name": "ANA", "signature": (io.BytesIO(signed_png()), "firma.png")},
        )
        error = _assert_error(resp, 400, "invalid_fields")
        assert set(error["fields"]) == {"expected_status"}
        assert _files(uploads) == []

    def test_needs_manage_or_deliver(self, client, db_conn, uploads):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        _custom_role_user(db_conn, ("production.view",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(_deliver(client, order_id), 403, "forbidden")
        assert _status(db_conn, order_id) == "ready"
        assert _files(uploads) == []

    def test_missing_requested_with_is_403(self, admin, db_conn, uploads):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        _assert_error(_deliver(admin, order_id, headers={}), 403, "missing_requested_with")
        assert _status(db_conn, order_id) == "ready"
        assert _files(uploads) == []

    def test_no_token_is_401(self, client, db_conn, uploads):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        _assert_error(_deliver(client, order_id), 401, "not_authenticated")

    def test_unknown_order_is_404(self, admin, uploads):
        _assert_error(_deliver(admin, 999999), 404, "not_found")
        assert _files(uploads) == []

    def test_undo_voids_the_delivery_and_a_second_delivery_succeeds(self, production, db_conn, uploads):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        assert _deliver(production, order_id).status_code == 201
        resp = _step(production, order_id, "undo", "delivered")
        assert resp.status_code == 200
        assert resp.get_json()["status"] == "ready"
        assert resp.get_json()["delivery"] is None
        [(key, voided_at, voided_by)] = _deliveries(db_conn, order_id)
        assert voided_at is not None
        assert voided_by == _user_id(db_conn, PRODUCCION_USERNAME)
        assert (uploads / key).is_file()

        resp = _deliver(production, order_id, name="BETO")
        assert resp.status_code == 201
        assert resp.get_json()["delivery"]["received_by_name"] == "BETO"
        rows = _deliveries(db_conn, order_id)
        assert [row[1] is None for row in rows] == [False, True]
        assert len(_files(uploads)) == 2


class TestDeliveryDetail:
    def test_delivered_without_a_row_is_legacy(self, admin, db_conn):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        assert production_repository.set_production_status(
            db_conn, order_id, from_status="ready", to_status="delivered", user_id=None,
        )
        resp = admin.get(_url(order_id))
        assert resp.status_code == 200
        assert resp.get_json()["delivery"] == {
            "legacy": True, "received_by_name": None, "received_by_document": None, "delivered_at": None,
            "delivered_by": None, "has_signature": False,
        }

    @pytest.mark.parametrize("status", ["pending", "in_progress", "ready"])
    def test_other_statuses_have_no_delivery(self, admin, db_conn, status):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, status)
        assert admin.get(_url(order_id)).get_json()["delivery"] is None


class TestDeliverySignature:
    def _signed(self, client, db_conn) -> int:
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "ready")
        assert _deliver(client, order_id).status_code == 201
        return order_id

    def _assert_png(self, resp) -> None:
        assert resp.status_code == 200
        assert resp.mimetype == "image/png"
        assert resp.headers["Cache-Control"] == "no-store"
        assert resp.headers["X-Content-Type-Options"] == "nosniff"
        assert resp.data == signed_png()

    def test_production_view_downloads_the_signature(self, production, db_conn, uploads):
        order_id = self._signed(production, db_conn)
        self._assert_png(production.get(_signature_url(order_id)))

    def test_records_view_alone_downloads_the_signature(self, client, admin, db_conn, uploads):
        order_id = self._signed(admin, db_conn)
        _custom_role_user(db_conn, ("records.view",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        self._assert_png(client.get(_signature_url(order_id)))

    def test_no_active_delivery_is_404(self, production, db_conn, uploads):
        order_id = self._signed(production, db_conn)
        assert _step(production, order_id, "undo", "delivered").status_code == 200
        _assert_error(production.get(_signature_url(order_id)), 404, "not_found")
        legacy = _order(db_conn, "8002")
        _set_status(db_conn, legacy, "delivered")
        _assert_error(production.get(_signature_url(legacy)), 404, "not_found")
        _assert_error(production.get(_signature_url(999999)), 404, "not_found")

    def test_a_missing_file_is_404(self, production, db_conn, uploads):
        order_id = self._signed(production, db_conn)
        for name in _files(uploads):
            (uploads / name).unlink()
        _assert_error(production.get(_signature_url(order_id)), 404, "not_found")

    def test_no_token_is_401(self, client, db_conn):
        _assert_error(client.get(_signature_url(1)), 401, "not_authenticated")

    def test_needs_production_view_or_records_view(self, client, admin, db_conn, uploads):
        order_id = self._signed(admin, db_conn)
        _custom_role_user(db_conn, ("production.deliver",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(client.get(_signature_url(order_id)), 403, "forbidden")
