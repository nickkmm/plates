from __future__ import annotations

import pytest

from app.orders.pdf_extract import ParsedLine
from app.portal import repository
from tests.api._helpers import XHR, api_login, api_post, log_in_without_permissions
from tests.api.test_portal_pedidos_api import _People, _assert_error, _login, people  # noqa: F401
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME

URL = "/api/customer-pedidos"
DRAFTS = "/api/order-drafts"
ORDERS = "/api/orders"
DOC = {"document_type": "CÉDULA", "document_number": "1000000001"}
HELD_PLATE = "HLD111"
NEW_PLATE = "NEW222"
BAD_PLATE = "AB12"


def _line(plate_number: str, **fields) -> ParsedLine:
    return ParsedLine(**{
        "line_type": "placa", "plate_type": "CARRO PARTICULAR", "plate_number": plate_number, "city": "BOGOTA",
        **fields,
    })


def _sent_pedido(db_conn, people: _People, lines: list[ParsedLine], payment_method: str = "TRANSFERENCIA") -> int:
    pedido_id = repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.ana)
    scope = {"customer_id": people.customer_a, "user_id": people.ana}
    assert repository.add_lines(db_conn, pedido_id, lines=lines, **scope)
    assert repository.update_payment_method(db_conn, pedido_id, payment_method=payment_method, **scope)
    assert repository.submit_pedido(db_conn, pedido_id, **scope)
    db_conn.commit()
    return pedido_id


def _set_tariff(db_conn, plate_type: str, price: int) -> None:
    with db_conn.cursor() as cur:
        cur.execute("INSERT INTO plate_type_prices (plate_type, unit_price) VALUES (%s, %s)", (plate_type, price))
    db_conn.commit()


def _order_line(**fields) -> dict:
    return {"line_type": "placa", "plate_type": "CARRO PARTICULAR", "plate_number": HELD_PLATE, "city": "BOGOTA",
            **fields}


def _order_body(**overrides) -> dict:
    return {
        "order_date": "2026-01-01", "order_number": "4123", "requested_by": "GESTORIA A",
        "payment_method": "TRANSFERENCIA", "customer": dict(DOC), "lines": [_order_line()], **overrides,
    }


def _staff(client) -> None:
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200


def _held_order(client) -> int:
    resp = api_post(client, ORDERS, json=_order_body(order_number="9000", requested_by="OTRO CLIENTE"))
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()["id"]


def _count_orders(db_conn) -> int:
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) AS n FROM production_orders")
        return int(cur.fetchone()["n"])


def _stored(db_conn, pedido_id: int) -> dict:
    with db_conn.cursor() as cur:
        cur.execute("SELECT * FROM customer_pedidos WHERE id = %s", (pedido_id,))
        return cur.fetchone()


def _user_id(db_conn, username: str) -> int:
    with db_conn.cursor() as cur:
        cur.execute("SELECT id FROM users WHERE username = %s", (username,))
        return int(cur.fetchone()["id"])


def _return(client, pedido_id: int, headers=XHR, **body):
    return client.patch(f"{URL}/{pedido_id}", json=body, headers=headers)


def _attend(client, pedido_id: int, **overrides):
    return api_post(client, ORDERS, json=_order_body(
        customer_pedido_id=pedido_id, lines=[_order_line(plate_number=NEW_PLATE)], **overrides,
    ))


@pytest.fixture
def pedidos(client, clean_db, db_conn, people):
    _staff(client)
    return {
        "to_attend": _sent_pedido(db_conn, people, [_line(NEW_PLATE)]),
        "returned": _sent_pedido(db_conn, people, [_line("RET333")]),
        "open": repository.create_open_pedido(db_conn, customer_id=people.customer_b, user_id=people.beto),
    }


def _returned(db_conn, pedido_id: int) -> None:
    assert repository.return_pedido(db_conn, pedido_id, returned_by=_user_id(db_conn, TEST_USERNAME), return_note="x")
    db_conn.commit()


class TestList:
    def test_tabs_and_counts(self, client, db_conn, pedidos):
        _returned(db_conn, pedidos["returned"])
        resp = client.get(URL)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert [item["id"] for item in body["items"]] == [pedidos["to_attend"]]
        assert body["counts"] == {"to_attend": 1, "returned": 1, "attended": 0}
        item = body["items"][0]
        assert item["state"] == "to_attend"
        assert item["customer"]["name"] == "GESTORIA A"
        assert item["line_count"] == 1
        assert item["order"] is None

        returned = client.get(f"{URL}?status=returned").get_json()["items"]
        assert [item["id"] for item in returned] == [pedidos["returned"]]
        assert returned[0]["return_note"] == "x"
        assert client.get(f"{URL}?status=attended").get_json()["items"] == []

    def test_an_open_pedido_never_appears(self, client, pedidos):
        ids = {item["id"] for tab in ("to_attend", "returned", "attended")
               for item in client.get(f"{URL}?status={tab}").get_json()["items"]}
        assert pedidos["open"] not in ids

    def test_an_unknown_tab_is_400(self, client, pedidos):
        _assert_error(client.get(f"{URL}?status=foo"), 400, "invalid_filter")


class TestDetail:
    def test_checks_estimate_and_audit(self, client, db_conn, people, pedidos):
        held_order = _held_order(client)
        _set_tariff(db_conn, "CARRO PARTICULAR", 50000)
        pedido_id = _sent_pedido(db_conn, people, [
            _line(HELD_PLATE, quantity=2),
            _line(BAD_PLATE),
            _line("XYZ12A", plate_type="MOTO PARTICULAR", city="COLOMBIA"),
        ])
        resp = client.get(f"{URL}/{pedido_id}")
        assert resp.status_code == 200, resp.get_json()
        body = resp.get_json()
        assert body["customer"]["name"] == "GESTORIA A"
        assert body["number"].startswith("P-")
        assert body["payment_method"] == "TRANSFERENCIA"
        held, bad, moto = body["lines"]
        assert [order["id"] for order in held["other_orders"]] == [held_order]
        assert held["format_warnings"] == []
        assert held["unit_price"] == 50000
        assert held["estimated_value"] == 100000
        assert bad["other_orders"] == []
        assert len(bad["format_warnings"]) == 1
        assert moto["estimated_value"] is None
        assert body["estimated_total"] == 150000
        assert body["missing_tariff"] is True
        assert body["audit"]["submitted"]["by"] == "ana"
        assert body["audit"]["returned"] is None
        assert body["audit"]["attended"] is None

    @pytest.mark.parametrize("which", ["open", "unknown", "huge"])
    def test_an_open_or_unknown_pedido_is_404(self, client, pedidos, which):
        pedido_id = {"open": pedidos["open"], "unknown": 999_999, "huge": 2**40}[which]
        _assert_error(client.get(f"{URL}/{pedido_id}"), 404, "not_found")


class TestReturn:
    @pytest.mark.parametrize("body", [
        {"status": "returned"},
        {"status": "returned", "return_note": "   "},
        {"status": "returned", "return_note": "x" * 1001},
        {"status": "submitted", "return_note": "Corrige la placa"},
    ])
    def test_a_bad_body_is_400(self, client, db_conn, pedidos, body):
        _assert_error(_return(client, pedidos["to_attend"], **body), 400, "invalid_fields")
        assert _stored(db_conn, pedidos["to_attend"])["status"] == "submitted"

    def test_an_unknown_key_is_400(self, client, pedidos):
        resp = _return(client, pedidos["to_attend"], status="returned", return_note="x", extra=1)
        _assert_error(resp, 400, "invalid_body")

    def test_returns_with_the_note_and_the_user(self, client, db_conn, pedidos):
        resp = _return(client, pedidos["to_attend"], status="returned", return_note="  Corrige la placa NEW222 ")
        assert resp.status_code == 200, resp.get_json()
        body = resp.get_json()
        assert body["state"] == "returned"
        assert body["return_note"] == "Corrige la placa NEW222"
        assert body["audit"]["returned"]["by"] == TEST_USERNAME
        stored = _stored(db_conn, pedidos["to_attend"])
        assert stored["status"] == "returned"
        assert stored["returned_by"] == _user_id(db_conn, TEST_USERNAME)

        _assert_error(
            _return(client, pedidos["to_attend"], status="returned", return_note="otra vez"), 409,
            "pedido_not_returnable",
        )

    def test_the_portal_then_shows_it_returned(self, client, pedidos):
        assert _return(client, pedidos["to_attend"], status="returned", return_note="Corrige").status_code == 200
        _login(client, "ana")
        state = client.get(f"/api/portal/pedidos/{pedidos['to_attend']}").get_json()["state"]
        assert state["label"] == "Devuelto para corregir"

    def test_an_open_pedido_is_404(self, client, pedidos):
        _assert_error(_return(client, pedidos["open"], status="returned", return_note="x"), 404, "not_found")

    def test_without_the_csrf_header_is_403(self, client, pedidos):
        resp = _return(client, pedidos["to_attend"], headers={}, status="returned", return_note="x")
        assert resp.status_code == 403


class TestDraft:
    def test_drafts_the_pedido(self, client, db_conn, pedidos):
        _set_tariff(db_conn, "CARRO PARTICULAR", 50000)
        resp = api_post(client, DRAFTS, json={"customer_pedido_id": pedidos["to_attend"]})
        assert resp.status_code == 200, resp.get_json()
        body = resp.get_json()
        assert body["customer_pedido_id"] == pedidos["to_attend"]
        assert body["declaration_id"] is None
        assert body["header"]["requested_by"] == "GESTORIA A"
        assert body["header"]["payment_method"] == "TRANSFERENCIA"
        assert body["header"]["order_number"] is None
        assert body["header"]["client_order_number"].startswith("P-")
        assert [line["plate_number"] for line in body["lines"]] == [NEW_PLATE]
        assert body["lines"][0]["unit_price"] == 50000
        assert any(notice["field"] == "order_number" for notice in body["notices"])

    def test_a_returned_pedido_is_409(self, client, db_conn, pedidos):
        _returned(db_conn, pedidos["returned"])
        resp = api_post(client, DRAFTS, json={"customer_pedido_id": pedidos["returned"]})
        _assert_error(resp, 409, "customer_pedido_unusable")

    def test_an_attended_pedido_is_409_with_its_order(self, client, pedidos):
        order = _attend(client, pedidos["to_attend"]).get_json()
        resp = api_post(client, DRAFTS, json={"customer_pedido_id": pedidos["to_attend"]})
        error = _assert_error(resp, 409, "customer_pedido_unusable")
        assert error["attended_order"] == {"id": order["id"], "order_number": "4123"}

    @pytest.mark.parametrize("which", ["open", "unknown", "huge"])
    def test_an_open_or_unknown_pedido_is_404(self, client, pedidos, which):
        pedido_id = {"open": pedidos["open"], "unknown": 999_999, "huge": 2**40}[which]
        _assert_error(api_post(client, DRAFTS, json={"customer_pedido_id": pedido_id}), 404, "not_found")

    @pytest.mark.parametrize("body", [
        {"customer_pedido_id": 1, "declaration_id": 1}, {"customer_pedido_id": True}, {"customer_pedido_id": "1"},
    ])
    def test_a_bad_body_is_400(self, client, pedidos, body):
        _assert_error(api_post(client, DRAFTS, json=body), 400, "invalid_body")


class TestAttend:
    def test_the_order_attends_the_pedido_once(self, client, db_conn, people, pedidos):
        resp = _attend(client, pedidos["to_attend"])
        assert resp.status_code == 201, resp.get_json()
        order_id = resp.get_json()["id"]
        stored = _stored(db_conn, pedidos["to_attend"])
        assert stored["production_order_id"] == order_id
        assert stored["attended_by"] == _user_id(db_conn, TEST_USERNAME)
        assert stored["attended_at"] is not None

        attended = client.get(f"{URL}?status=attended").get_json()
        assert [item["id"] for item in attended["items"]] == [pedidos["to_attend"]]
        assert attended["items"][0]["order"] == {"id": order_id, "order_number": "4123"}
        detail = client.get(f"{URL}/{pedidos['to_attend']}").get_json()
        assert detail["audit"]["attended"]["by"] == TEST_USERNAME
        assert detail["lines"][0]["other_orders"] == []

        orders = _count_orders(db_conn)
        second = _attend(client, pedidos["to_attend"], order_number="4124")
        error = _assert_error(second, 409, "customer_pedido_unusable")
        assert error["attended_order"]["id"] == order_id
        assert _count_orders(db_conn) == orders

        _login(client, "ana")
        state = client.get(f"/api/portal/pedidos/{pedidos['to_attend']}").get_json()["state"]
        assert state["label"] == "Recibido · pedido 4123"

    def test_a_returned_pedido_is_409_and_saves_nothing(self, client, db_conn, pedidos):
        _returned(db_conn, pedidos["returned"])
        orders = _count_orders(db_conn)
        _assert_error(_attend(client, pedidos["returned"]), 409, "customer_pedido_unusable")
        assert _count_orders(db_conn) == orders

    @pytest.mark.parametrize("overrides", [{"declaration_id": 1}, {"replace": True}])
    def test_with_a_declaration_or_a_replace_is_400(self, client, db_conn, pedidos, overrides):
        error = _assert_error(_attend(client, pedidos["to_attend"], **overrides), 400, "invalid_fields")
        assert "customer_pedido_id" in error["fields"]
        assert _stored(db_conn, pedidos["to_attend"])["production_order_id"] is None

    def test_an_open_pedido_is_a_field_error(self, client, pedidos):
        error = _assert_error(_attend(client, pedidos["open"]), 400, "invalid_fields")
        assert "customer_pedido_id" in error["fields"]


class TestAccess:
    ROUTES = [("get", URL), ("get", f"{URL}/1"), ("patch", f"{URL}/1")]

    @pytest.mark.parametrize(("method", "path"), ROUTES)
    def test_without_a_token_is_401(self, client, method, path):
        resp = getattr(client, method)(path, json={}, headers=XHR)
        assert resp.status_code == 401

    @pytest.mark.parametrize(("method", "path"), ROUTES)
    def test_production_lacks_the_permission(self, client, clean_db, method, path):
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
        _assert_error(getattr(client, method)(path, json={}, headers=XHR), 403, "forbidden")

    @pytest.mark.parametrize(("method", "path"), ROUTES)
    def test_a_user_without_permissions_is_403(self, client, clean_db, db_conn, method, path):
        log_in_without_permissions(client, db_conn)
        _assert_error(getattr(client, method)(path, json={}, headers=XHR), 403, "forbidden")

    @pytest.mark.parametrize(("method", "path"), ROUTES)
    def test_a_portal_user_is_403(self, client, clean_db, people, method, path):
        _login(client, "ana")
        _assert_error(getattr(client, method)(path, json={}, headers=XHR), 403, "portal_user")
