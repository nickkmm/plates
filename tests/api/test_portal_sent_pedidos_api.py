"""Integration tests of the portal sent pedidos API (app/portal/api.py,
issue #176): the customer's sent pedidos list and detail with the state the
customer sees, and the fix and resend of a returned pedido. Customer A has
two portal users (ana, alberto), customer B one (beto); every user of a
customer sees its sent pedidos, never another customer's nor an open one.

Needs a real Postgres connection (`clean_db`/`db_conn`), except the
state mapping tests at the end.
"""

from __future__ import annotations

from datetime import datetime

import pytest
from werkzeug.security import generate_password_hash

from app.auth import repository as auth_repository
from app.orders import repository as orders_repository
from app.orders.pdf_extract import ParsedLine
from app.orders.service import OrderProgress
from app.portal import repository, service
from tests.api._helpers import XHR, api_login, api_post
from tests.api.test_portal_pedidos_api import PASSWORD, _assert_error, _body, _login, _People
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME
from tests.core.db._helpers import make_row

SENT = "/api/portal/pedidos"
OPEN = f"{SENT}/open"
ITEM_KEYS = {"id", "number", "payment_method", "submitted_at", "returned_at", "return_note", "state"}
STATE_KEYS = {"code", "label", "order_number", "received_by_name", "delivered_at"}
RETURN_NOTE = "Falta el rango de la moto."
DOCUMENT = "99887766"
MSG_NOT_EDITABLE = "Este pedido ya no se puede cambiar: solo puedes corregir un pedido devuelto."
LABELS = {
    "pending": ("received", "Recibido · pedido 8001"),
    "in_progress": ("in_production", "En producción"),
    "ready": ("ready", "Listo"),
    "delivered": ("delivered", "Entregado"),
}


@pytest.fixture
def people(db_conn) -> _People:
    """Customer A with two portal users (ana, alberto), customer B with one
    (beto), as in test_portal_pedidos_api.py."""
    customers = []
    with db_conn.cursor() as cur:
        for name in ("GESTORIA A", "GESTORIA B"):
            cur.execute("INSERT INTO customers (name) VALUES (%s) RETURNING id", (name,))
            customers.append(cur.fetchone()["id"])
    users = []
    for username, customer_id in (("ana", customers[0]), ("alberto", customers[0]), ("beto", customers[1])):
        user_id = auth_repository.create_user(
            db_conn, username=username, password_hash=generate_password_hash(PASSWORD), roles=["customer"],
        )
        with db_conn.cursor() as cur:
            cur.execute("UPDATE users SET customer_id = %s WHERE id = %s", (customer_id, user_id))
        users.append(user_id)
    db_conn.commit()
    return _People(*customers, *users)


def _url(pedido_id: int, suffix: str = "") -> str:
    return f"{SENT}/{pedido_id}{suffix}"


def _line(plate: str = "ABC123", plate_to: str | None = None) -> ParsedLine:
    return ParsedLine(
        line_type="rango" if plate_to else "placa", plate_type="CARRO PARTICULAR", plate_number=plate,
        plate_to=plate_to, quantity=1, city="CALI",
    )


def _staff_id(db_conn) -> int:
    user = auth_repository.get_user_by_username(db_conn, TEST_USERNAME)
    assert user is not None
    return user.id


def _sent(db_conn, user_id: int, customer_id: int, *lines: ParsedLine, minutes_ago: int = 0) -> int:
    """A pedido the user sent `minutes_ago` minutes ago, with `lines` (one plate by default)."""
    pedido_id = repository.create_open_pedido(db_conn, customer_id=customer_id, user_id=user_id)
    assert repository.add_lines(
        db_conn, pedido_id, customer_id=customer_id, user_id=user_id, lines=list(lines) or [_line()],
    )
    assert repository.update_payment_method(
        db_conn, pedido_id, customer_id=customer_id, user_id=user_id, payment_method="EFECTIVO",
    )
    assert repository.submit_pedido(db_conn, pedido_id, customer_id=customer_id, user_id=user_id)
    with db_conn.cursor() as cur:
        cur.execute(
            "UPDATE customer_pedidos SET submitted_at = now() - make_interval(mins => %s) WHERE id = %s",
            (minutes_ago, pedido_id),
        )
    db_conn.commit()
    return pedido_id


def _sent_a(db_conn, people: _People, *lines: ParsedLine, user: str = "ana", minutes_ago: int = 0) -> int:
    return _sent(db_conn, getattr(people, user), people.customer_a, *lines, minutes_ago=minutes_ago)


def _return(db_conn, pedido_id: int) -> None:
    assert repository.return_pedido(db_conn, pedido_id, returned_by=_staff_id(db_conn), return_note=RETURN_NOTE)
    db_conn.commit()


def _attend(db_conn, pedido_id: int, status: str = "pending") -> int:
    """Link the pedido to a new order 8001 in `status`; returns the order id."""
    order_id = orders_repository.insert_order(db_conn, row=make_row(order_number="8001"), customer_id=None,
                                              created_by=None)
    with db_conn.cursor() as cur:
        cur.execute("UPDATE production_orders SET production_status = %s WHERE id = %s", (status, order_id))
    assert repository.attend_pedido(
        db_conn, pedido_id, production_order_id=order_id, attended_by=_staff_id(db_conn),
    )
    db_conn.commit()
    return order_id


def _signed_delivery(db_conn, order_id: int) -> None:
    with db_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO order_deliveries (production_order_id, received_by_name, received_by_document, "
            "signature_key, delivered_by, delivered_at) VALUES (%s, %s, %s, %s, %s, %s)",
            (order_id, "MARÍA GÓMEZ", DOCUMENT, "signatures/firma-secreta.png", _staff_id(db_conn),
             datetime(2026, 10, 5, 15, 30)),
        )
    db_conn.commit()


def _list(client, **params) -> list[dict]:
    resp = client.get(SENT, query_string=params)
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()["items"]


def _ids(client, **params) -> list[int]:
    return [item["id"] for item in _list(client, **params)]


def _detail(client, pedido_id: int) -> dict:
    resp = client.get(_url(pedido_id))
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


def _patch_payment(client, pedido_id: int, payment_method="transferencia", headers=XHR):
    return client.patch(_url(pedido_id), json={"payment_method": payment_method}, headers=headers)


def _add_line(client, pedido_id: int, **fields):
    return api_post(client, _url(pedido_id, "/lines"), json=_body(**fields))


def _patch_line(client, pedido_id: int, line_id: int, headers=XHR, **fields):
    return client.patch(_url(pedido_id, f"/lines/{line_id}"), json=_body(**fields), headers=headers)


def _delete_line(client, pedido_id: int, line_id: int, headers=XHR):
    return client.delete(_url(pedido_id, f"/lines/{line_id}"), headers=headers)


def _resubmit(client, pedido_id: int):
    return api_post(client, _url(pedido_id, "/submit"))


def _line_ids(db_conn, pedido_id: int) -> list[int]:
    with db_conn.cursor() as cur:
        cur.execute("SELECT id FROM customer_pedido_lines WHERE customer_pedido_id = %s ORDER BY id", (pedido_id,))
        return [row["id"] for row in cur.fetchall()]


def _row(db_conn, pedido_id: int) -> dict:
    with db_conn.cursor() as cur:
        cur.execute("SELECT * FROM customer_pedidos WHERE id = %s", (pedido_id,))
        return cur.fetchone()


def _lines(db_conn, pedido_id: int) -> list[dict]:
    with db_conn.cursor() as cur:
        cur.execute("SELECT * FROM customer_pedido_lines WHERE customer_pedido_id = %s ORDER BY id", (pedido_id,))
        return cur.fetchall()


class TestList:
    def test_every_sent_pedido_of_the_customer_newest_first(self, client, db_conn, people):
        first = _sent_a(db_conn, people, minutes_ago=30)
        colleagues = _sent_a(db_conn, people, user="alberto", minutes_ago=10)
        second = _sent_a(db_conn, people, minutes_ago=20)
        _sent(db_conn, people.beto, people.customer_b, minutes_ago=5)
        repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.ana)
        repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.alberto)
        db_conn.commit()
        _login(client, "ana")
        items = _list(client)
        assert [item["id"] for item in items] == [colleagues, second, first]
        assert all(set(item) == ITEM_KEYS and set(item["state"]) == STATE_KEYS for item in items)
        assert items[0]["number"].startswith("P-") and items[0]["payment_method"] == "EFECTIVO"
        assert items[0]["state"] == {
            "code": "pending_review", "label": "Por revisar", "order_number": None, "received_by_name": None,
            "delivered_at": None,
        }
        assert items[0]["returned_at"] is None and items[0]["return_note"] is None

    def test_another_customer_sees_none_of_them(self, client, db_conn, people):
        _sent_a(db_conn, people)
        _login(client, "beto")
        assert _list(client) == []

    @pytest.mark.parametrize("status", ["pending", "in_progress", "ready", "delivered"])
    def test_the_state_of_an_attended_pedido_follows_its_order(self, client, db_conn, people, status):
        pedido_id = _sent_a(db_conn, people)
        _attend(db_conn, pedido_id, status)
        _login(client, "ana")
        code, label = LABELS[status]
        expected = {
            "code": code, "label": label, "order_number": "8001", "received_by_name": None, "delivered_at": None,
        }
        assert _list(client)[0]["state"] == expected
        assert _detail(client, pedido_id)["state"] == expected

    def test_a_returned_pedido_shows_its_note(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _return(db_conn, pedido_id)
        _login(client, "ana")
        for item in (_list(client)[0], _detail(client, pedido_id)):
            assert item["state"]["code"] == "returned"
            assert item["state"]["label"] == "Devuelto para corregir"
            assert item["return_note"] == RETURN_NOTE and item["returned_at"]

    def test_a_signed_delivery_shows_only_the_receiver_name_and_date(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _signed_delivery(db_conn, _attend(db_conn, pedido_id, "delivered"))
        _login(client, "ana")
        for resp in (client.get(SENT), client.get(_url(pedido_id))):
            assert resp.status_code == 200
            text = resp.get_data(as_text=True)
            for hidden in ("received_by_document", "signature_key", "has_signature", "delivered_by", DOCUMENT,
                           "firma-secreta"):
                assert hidden not in text
        state = _detail(client, pedido_id)["state"]
        assert state == {
            "code": "delivered", "label": "Entregado", "order_number": "8001", "received_by_name": "MARÍA GÓMEZ",
            "delivered_at": "2026-10-05T15:30:00",
        }

    def test_a_legacy_delivery_shows_no_receiver(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _attend(db_conn, pedido_id, "delivered")
        _login(client, "ana")
        state = _detail(client, pedido_id)["state"]
        assert state["code"] == "delivered"
        assert state["received_by_name"] is None and state["delivered_at"] is None

    def test_deleting_the_order_makes_it_pending_review_again(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        order_id = _attend(db_conn, pedido_id, "in_progress")
        orders_repository.delete_order(db_conn, order_id)
        db_conn.commit()
        _login(client, "ana")
        assert _list(client)[0]["state"]["code"] == "pending_review"
        assert _detail(client, pedido_id)["state"]["order_number"] is None

    def test_the_plate_filter_matches_a_plate_or_the_ends_of_a_range(self, client, db_conn, people):
        placa = _sent_a(db_conn, people, _line("ABC123"), minutes_ago=3)
        rango = _sent_a(db_conn, people, _line("ABC100", "ABC110"), minutes_ago=2)
        other = _sent_a(db_conn, people, _line("XYZ999"), minutes_ago=1)
        _sent(db_conn, people.beto, people.customer_b, _line("BBB222"))
        _login(client, "ana")
        assert _ids(client, plate="abc 123") == [placa]
        assert _ids(client, plate="ABC100") == [rango]
        assert _ids(client, plate=" abc110 ") == [rango]
        assert _ids(client, plate="ABC105") == []
        assert _ids(client, plate="BBB222") == []
        assert _ids(client, plate="  ") == [other, rango, placa]

    def test_the_status_filter(self, client, db_conn, people):
        returned = _sent_a(db_conn, people, minutes_ago=3)
        _return(db_conn, returned)
        pending = _sent_a(db_conn, people, minutes_ago=2)
        attended = _sent_a(db_conn, people, minutes_ago=1)
        _attend(db_conn, attended, "ready")
        _login(client, "ana")
        assert _ids(client, status="returned") == [returned]
        assert _ids(client, status="pending_review") == [pending]
        assert _ids(client, status="ready") == [attended]
        assert _ids(client, status="delivered") == []
        assert _ids(client, status="") == [attended, pending, returned]
        assert _ids(client, status="returned", plate="ABC123") == [returned]

    def test_an_unknown_status_is_invalid_filter(self, client, people):
        _login(client, "ana")
        error = _assert_error(client.get(SENT, query_string={"status": "bogus"}), 400, "invalid_filter")
        assert error["message"] == "El estado del filtro no es válido. Elige uno de la lista."


class TestDetail:
    def test_header_state_and_lines_with_warnings(self, client, db_conn, people):
        earlier = _sent_a(db_conn, people, _line("ABC123"), minutes_ago=5)
        pedido_id = _sent_a(db_conn, people, _line("ABC123"), _line("DEF456"), user="alberto")
        _login(client, "ana")
        detail = _detail(client, pedido_id)
        assert set(detail) == ITEM_KEYS | {"lines"}
        assert detail["id"] == pedido_id and detail["state"]["code"] == "pending_review"
        assert [line["plate_number"] for line in detail["lines"]] == ["ABC123", "DEF456"]
        earlier_number = _detail(client, earlier)["number"]
        assert detail["lines"][0]["warnings"] == [f"La placa ABC123 ya la enviaste en el {earlier_number}."]
        assert detail["lines"][1]["warnings"] == []

    def test_unknown_open_or_other_customers_pedidos_are_404(self, client, db_conn, people):
        own_open = repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.ana)
        colleague_open = repository.create_open_pedido(
            db_conn, customer_id=people.customer_a, user_id=people.alberto,
        )
        db_conn.commit()
        others = _sent(db_conn, people.beto, people.customer_b)
        _login(client, "ana")
        for pedido_id in (own_open, colleague_open, others, 999999):
            _assert_error(client.get(_url(pedido_id)), 404, "not_found")


class TestReturnedPedido:
    def test_a_colleague_fixes_and_resends_it(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people, _line("ABC123"), _line("DEF456"))
        number = _row(db_conn, pedido_id)["number"]
        _return(db_conn, pedido_id)
        _login(client, "alberto")
        assert api_post(client, f"{OPEN}/lines", json=_body(plate_number="OPN111")).status_code == 201
        open_before = client.get(OPEN).get_json()

        resp = _patch_payment(client, pedido_id, "credito")
        assert resp.status_code == 200, resp.get_json()
        assert resp.headers["Cache-Control"] == "no-store"
        assert resp.get_json()["payment_method"] == "CRÉDITO"
        assert resp.get_json()["state"]["code"] == "returned"

        resp = _add_line(client, pedido_id, plate_number="ghi 789")
        assert resp.status_code == 201, resp.get_json()
        added = resp.get_json()
        assert added["plate_number"] == "GHI789" and added["warnings"] == []

        first, second = _line_ids(db_conn, pedido_id)[:2]
        resp = _patch_line(client, pedido_id, first, plate_number="JKL012", quantity=2)
        assert resp.status_code == 200, resp.get_json()
        assert resp.get_json()["plate_number"] == "JKL012" and resp.get_json()["quantity"] == 2

        assert _delete_line(client, pedido_id, second).status_code == 204
        assert _line_ids(db_conn, pedido_id) == [first, added["id"]]

        resp = _resubmit(client, pedido_id)
        assert resp.status_code == 200, resp.get_json()
        sent = resp.get_json()
        assert sent["number"] == number
        assert sent["state"]["code"] == "pending_review"
        assert sent["return_note"] is None and sent["returned_at"] is None
        assert [line["plate_number"] for line in sent["lines"]] == ["JKL012", "GHI789"]
        row = _row(db_conn, pedido_id)
        assert row["status"] == "submitted" and row["submitted_by"] == people.alberto
        assert row["payment_method"] == "CRÉDITO"
        assert client.get(OPEN).get_json() == open_before

    @pytest.mark.parametrize("attended", [False, True], ids=["submitted", "attended"])
    def test_a_pedido_not_returned_is_not_editable(self, client, db_conn, people, attended):
        pedido_id = _sent_a(db_conn, people)
        if attended:
            _attend(db_conn, pedido_id)
        line_id = _line_ids(db_conn, pedido_id)[0]
        row, lines = _row(db_conn, pedido_id), _lines(db_conn, pedido_id)
        _login(client, "ana")
        for resp in (
            _patch_payment(client, pedido_id),
            _add_line(client, pedido_id),
            _patch_line(client, pedido_id, line_id, plate_number="ZZZ999"),
            _delete_line(client, pedido_id, line_id),
            _resubmit(client, pedido_id),
        ):
            error = _assert_error(resp, 409, "pedido_not_editable")
            assert error["message"] == MSG_NOT_EDITABLE
        assert _row(db_conn, pedido_id) == row
        assert _lines(db_conn, pedido_id) == lines

    def test_resubmitting_with_no_lines_is_empty_pedido(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _return(db_conn, pedido_id)
        _login(client, "ana")
        assert _delete_line(client, pedido_id, _line_ids(db_conn, pedido_id)[0]).status_code == 204
        error = _assert_error(_resubmit(client, pedido_id), 409, "empty_pedido")
        assert error["message"] == "Agrega al menos una placa antes de enviar el pedido."
        assert _row(db_conn, pedido_id)["status"] == "returned"

    def test_bad_payment_method(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _return(db_conn, pedido_id)
        _login(client, "ana")
        error = _assert_error(_patch_payment(client, pedido_id, "TARJETA"), 400, "invalid_fields")
        assert error["fields"] == {"payment_method": "Elige una forma de pago de la lista."}
        for body in ([], {}, {"payment_method": 1}, {"payment_method": "EFECTIVO", "x": 1}):
            _assert_error(client.patch(_url(pedido_id), json=body, headers=XHR), 400, "invalid_body")
        assert _row(db_conn, pedido_id)["payment_method"] == "EFECTIVO"

    def test_bad_line_bodies(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _return(db_conn, pedido_id)
        line_id = _line_ids(db_conn, pedido_id)[0]
        _login(client, "ana")
        error = _assert_error(_add_line(client, pedido_id, quantity=0, city=None), 400, "invalid_fields")
        assert set(error["fields"]) == {"quantity", "city"}
        _assert_error(_patch_line(client, pedido_id, line_id, plate_number=""), 400, "invalid_fields")
        _assert_error(_add_line(client, pedido_id, quantity="2"), 400, "invalid_body")
        resp = client.patch(_url(pedido_id, f"/lines/{line_id}"), json={"x": 1}, headers=XHR)
        _assert_error(resp, 400, "invalid_body")
        assert _line_ids(db_conn, pedido_id) == [line_id]

    def test_the_line_limit_counts_for_the_pedidos_creator(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people, *[_line("SEE001")] * service.LINE_LIMIT)
        _return(db_conn, pedido_id)
        _login(client, "alberto")
        _assert_error(_add_line(client, pedido_id), 429, "too_many_lines")
        assert len(_line_ids(db_conn, pedido_id)) == service.LINE_LIMIT

    def test_a_line_of_another_pedido_is_404(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _return(db_conn, pedido_id)
        other_line = _line_ids(db_conn, _sent_a(db_conn, people))[0]
        _login(client, "ana")
        _assert_error(_patch_line(client, pedido_id, other_line), 404, "not_found")
        _assert_error(_delete_line(client, pedido_id, other_line), 404, "not_found")
        _assert_error(_patch_line(client, pedido_id, 999999), 404, "not_found")

    def test_the_open_pedido_endpoints_refuse_its_lines(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _return(db_conn, pedido_id)
        line_id = _line_ids(db_conn, pedido_id)[0]
        _login(client, "ana")
        _assert_error(client.patch(f"{OPEN}/lines/{line_id}", json=_body(), headers=XHR), 404, "not_found")
        _assert_error(client.delete(f"{OPEN}/lines/{line_id}", headers=XHR), 404, "not_found")
        assert _line_ids(db_conn, pedido_id) == [line_id]


def _every_endpoint(pedido_id: int, line_id: int) -> list:
    """Every new endpoint on that pedido (and line), as (method, path, kwargs)."""
    return [
        ("get", _url(pedido_id), {}),
        ("patch", _url(pedido_id), {"json": {"payment_method": "EFECTIVO"}}),
        ("post", _url(pedido_id, "/lines"), {"json": _body()}),
        ("patch", _url(pedido_id, f"/lines/{line_id}"), {"json": _body()}),
        ("delete", _url(pedido_id, f"/lines/{line_id}"), {}),
        ("post", _url(pedido_id, "/submit"), {}),
    ]


class TestIsolation:
    def test_another_customer_gets_404_on_every_endpoint(self, client, db_conn, people):
        pedido_id = _sent_a(db_conn, people)
        _return(db_conn, pedido_id)
        line_id = _line_ids(db_conn, pedido_id)[0]
        row, lines = _row(db_conn, pedido_id), _lines(db_conn, pedido_id)
        _login(client, "beto")
        for method, path, kwargs in _every_endpoint(pedido_id, line_id):
            _assert_error(getattr(client, method)(path, headers=XHR, **kwargs), 404, "not_found")
        assert _row(db_conn, pedido_id) == row
        assert _lines(db_conn, pedido_id) == lines

    @pytest.mark.parametrize("owner", ["ana", "alberto"])
    def test_an_open_pedido_is_404_on_every_endpoint(self, client, db_conn, people, owner):
        pedido_id = repository.create_open_pedido(
            db_conn, customer_id=people.customer_a, user_id=getattr(people, owner),
        )
        assert repository.add_lines(
            db_conn, pedido_id, customer_id=people.customer_a, user_id=getattr(people, owner), lines=[_line()],
        )
        db_conn.commit()
        line_id = _line_ids(db_conn, pedido_id)[0]
        lines = _lines(db_conn, pedido_id)
        _login(client, "ana")
        for method, path, kwargs in _every_endpoint(pedido_id, line_id):
            _assert_error(getattr(client, method)(path, headers=XHR, **kwargs), 404, "not_found")
        assert _row(db_conn, pedido_id)["status"] == "open"
        assert _lines(db_conn, pedido_id) == lines


REQUESTS = _every_endpoint(1, 1) + [("get", SENT, {})]
IDS = [f"{method}-{path}" for method, path, _ in REQUESTS]
ENDPOINTS = pytest.mark.parametrize(("method", "path", "kwargs"), REQUESTS, ids=IDS)
WRITES = [request for request in REQUESTS if request[0] != "get"]


class TestAuth:
    @ENDPOINTS
    def test_without_a_token_is_401(self, client, clean_db, method, path, kwargs):
        _assert_error(getattr(client, method)(path, headers=XHR, **kwargs), 401, "not_authenticated")

    @ENDPOINTS
    @pytest.mark.parametrize(("username", "password"), [
        (TEST_USERNAME, TEST_PASSWORD), (PRODUCCION_USERNAME, PRODUCCION_PASSWORD),
    ], ids=["admin", "production"])
    def test_staff_tokens_are_403(self, client, clean_db, method, path, kwargs, username, password):
        assert api_login(client, username, password).status_code == 200
        _assert_error(getattr(client, method)(path, headers=XHR, **kwargs), 403, "forbidden")

    @pytest.mark.parametrize(("method", "path", "kwargs"), WRITES, ids=[f"{m}-{p}" for m, p, _ in WRITES])
    def test_writes_without_the_header_are_403(self, client, db_conn, people, method, path, kwargs):
        pedido_id = _sent_a(db_conn, people)
        _return(db_conn, pedido_id)
        line_id = _line_ids(db_conn, pedido_id)[0]
        path = path.replace("/1", f"/{pedido_id}", 1).replace("/lines/1", f"/lines/{line_id}")
        _login(client, "ana")
        _assert_error(getattr(client, method)(path, **kwargs), 403, "missing_requested_with")
        assert _line_ids(db_conn, pedido_id) == [line_id]


def _progress(status: str, **delivery) -> OrderProgress:
    return OrderProgress(order_number="8001", production_status=status, **delivery)


class TestCustomerState:
    def test_codes(self):
        assert service.CUSTOMER_STATES == (
            "pending_review", "returned", "received", "in_production", "ready", "delivered",
        )

    def test_submitted_without_an_order_is_pending_review(self):
        state = service.customer_state("submitted", None, None)
        assert (state.code, state.label, state.order_number) == ("pending_review", "Por revisar", None)

    def test_returned(self):
        state = service.customer_state("returned", None, None)
        assert (state.code, state.label) == ("returned", "Devuelto para corregir")

    def test_an_order_not_found_is_pending_review(self):
        assert service.customer_state("submitted", 7, None).code == "pending_review"

    @pytest.mark.parametrize("status", ["pending", "in_progress", "ready", "delivered"])
    def test_each_production_status(self, status):
        state = service.customer_state("submitted", 7, _progress(status))
        assert (state.code, state.label, state.order_number) == (*LABELS[status], "8001")
        assert state.received_by_name is None and state.delivered_at is None

    def test_a_delivery_carries_the_receiver(self):
        at = datetime(2026, 10, 5, 15, 30)
        state = service.customer_state(
            "submitted", 7, _progress("delivered", received_by_name="MARÍA", delivered_at=at),
        )
        assert (state.code, state.received_by_name, state.delivered_at) == ("delivered", "MARÍA", at)
