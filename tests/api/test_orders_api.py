"""Integration tests for the JSON orders API (app/orders/api.py).

The contract under test:
- GET /api/orders lists orders newest first (50 by default, `limit` up to
  500), filtered by order date, customer, payment method, production status,
  a /records-style search and exact plate_number / order_number lookups;
  each item carries its plate count, its total in whole pesos and, with
  plate_number, the plates it matched.
- GET /api/orders/<id> reads one order: header, customer, every plate with
  its price, count and total, production status, history and delivery, and
  its linked declarations.
- GET /api/orders/export.xlsx gives the filtered list as an Excel workbook.
- GET /api/orders/cities lists the cities of the saved plates, most used
  first, for orders.capture.
- Reading needs records.view; orders.capture alone may only make an exact
  lookup on the list. Every answer has Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import io
from datetime import date, datetime

import pytest
from openpyxl import load_workbook

from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.orders import repository as orders_repository
from app.production import service as production_service
from app.shared.cities import CITIES
from app.shared.timezones import BOGOTA_TZ
from tests.api._helpers import api_login
from tests.api.test_production_api import _assert_error, _custom_role_user, _set_status
from tests.conftest import PUNTO_VENTA_PASSWORD, PUNTO_VENTA_USERNAME, TEST_PASSWORD, TEST_USERNAME
from tests.core.db._helpers import make_row
from tests.declaration_fixtures import _approved

LIST_URL = "/api/orders"
EXPORT_URL = "/api/orders/export.xlsx"
CITIES_URL = "/api/orders/cities"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
ITEM_KEYS = {
    "id", "order_number", "order_date", "customer", "company", "cities", "plate_count", "total", "payment_method",
    "production_status", "is_possible_duplicate", "matched_plates",
}
DETAIL_KEYS = {
    "id", "order_number", "order_date", "requested_by", "receipt_type", "receipt_number", "payment_method",
    "tracking_number", "client_order_number", "delivery_date", "payment_date", "dispatched_by", "received_by",
    "notes", "is_voided", "customer", "plates", "plate_count", "total", "production_status", "events",
    "delivery", "declarations",
}
PLATE_KEYS = {
    "id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand", "unit_price",
    "is_voided", "is_plate_annulled", "is_batch_replacement", "is_possible_duplicate", "ownership_card_id",
    "card_transit_license",
}
CUSTOMER_KEYS = {
    "id", "name", "type", "document_type", "document_number", "document_relation", "phone", "email", "address",
    "neighborhood", "municipality", "company", "billing",
}
EXPORT_HEADERS = [
    "Fecha", "Orden", "Cliente", "Ciudad", "Placas", "Total", "Forma de pago", "Estado de producción",
    "Posible duplicado", "Empresa",
]
MSG_DATE = "La fecha del filtro no es válida. Usa el formato AAAA-MM-DD."
MSG_RANGE = "La fecha inicial no puede ser posterior a la fecha final."
MSG_PAYMENT = "La forma de pago del filtro no es válida. Elige una de la lista."
MSG_STATUS = "El estado del filtro no es válido. Elige uno de la lista."
MSG_LIMIT = "El límite tiene que ser un número entre 1 y 500."


def _url(order_id: int) -> str:
    return f"{LIST_URL}/{order_id}"


def _order(
    db_conn, order_number: str = "1001", *, requested_by: str = "TRANSITOS SAS", order_date: date = date(2026, 1, 10),
    plates: tuple[dict, ...] = ({"plate_number": "ABC123"},), customer_id: int | None = None, **order_fields,
) -> int:
    """An order with one plate per entry of `plates` (a plate's
    `is_possible_duplicate` is passed to insert_plate)."""
    header = make_row(order_number=order_number, order_date=order_date, requested_by=requested_by, **order_fields)
    order_id = orders_repository.insert_order(db_conn, row=header, customer_id=customer_id, created_by=None)
    for plate in plates:
        fields = dict(plate)
        duplicate = bool(fields.pop("is_possible_duplicate", False))
        row = make_row(order_number=order_number, order_date=order_date, requested_by=requested_by, **fields)
        orders_repository.insert_plate(db_conn, order_id=order_id, row=row, is_possible_duplicate=duplicate)
    return order_id


def _ids(resp) -> list[int]:
    assert resp.status_code == 200, resp.get_json()
    return [item["id"] for item in resp.get_json()["items"]]


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def capture_only(client, db_conn):
    """The point-of-sale user holding only orders.capture."""
    _custom_role_user(db_conn, ("orders.capture",))
    assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
    return client


class TestList:
    def test_newest_first_with_the_item_keys(self, admin, db_conn):
        old = _order(db_conn, "1", order_date=date(2026, 1, 1))
        new = _order(db_conn, "2", order_date=date(2026, 3, 1))
        middle = _order(db_conn, "3", order_date=date(2026, 2, 1))
        resp = admin.get(LIST_URL)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        items = resp.get_json()["items"]
        assert [item["id"] for item in items] == [new, middle, old]
        assert all(set(item) == ITEM_KEYS for item in items)
        assert items[0]["order_date"] == "2026-03-01"
        assert items[0]["matched_plates"] == []

    def test_fifty_by_default_and_limit(self, admin, db_conn):
        for n in range(52):
            _order(db_conn, str(n), plates=())
        assert len(_ids(admin.get(LIST_URL))) == 50
        assert len(_ids(admin.get(LIST_URL, query_string={"limit": "2"}))) == 2
        assert len(_ids(admin.get(LIST_URL, query_string={"limit": "500"}))) == 52

    def test_item_fields(self, admin, db_conn):
        order_id = _order(
            db_conn, payment_method="EFECTIVO",
            plates=({"plate_number": "ABC123", "city": "CALI", "quantity": 2},
                    {"plate_number": "XYZ99", "plate_type": "MOTO PARTICULAR", "city": "COLOMBIA"}),
        )
        _set_status(db_conn, order_id, "ready")
        item = admin.get(LIST_URL).get_json()["items"][0]
        assert item["order_number"] == "1001"
        assert item["customer"] == "TRANSITOS SAS"
        assert sorted(item["cities"]) == ["CALI", "COLOMBIA"]
        assert item["plate_count"] == 3
        assert item["payment_method"] == "EFECTIVO"
        assert item["production_status"] == "ready"
        assert item["is_possible_duplicate"] is False

    def test_an_order_without_plates(self, admin, db_conn):
        _order(db_conn, plates=())
        item = admin.get(LIST_URL).get_json()["items"][0]
        assert item["cities"] == []
        assert item["plate_count"] == 0
        assert item["total"] == 0
        assert item["payment_method"] is None


class TestFilters:
    def test_dates_are_inclusive(self, admin, db_conn):
        jan = _order(db_conn, "1", order_date=date(2026, 1, 1))
        feb = _order(db_conn, "2", order_date=date(2026, 2, 1))
        mar = _order(db_conn, "3", order_date=date(2026, 3, 1))
        assert _ids(admin.get(LIST_URL, query_string={"from": "2026-02-01"})) == [mar, feb]
        assert _ids(admin.get(LIST_URL, query_string={"to": "2026-02-01"})) == [feb, jan]
        assert _ids(admin.get(LIST_URL, query_string={"from": "2026-02-01", "to": "2026-02-01"})) == [feb]
        assert _ids(admin.get(LIST_URL, query_string={"from": " ", "to": ""})) == [mar, feb, jan]

    def test_customer_is_partial_and_case_insensitive(self, admin, db_conn):
        transitos = _order(db_conn, "1", requested_by="TRANSITOS SAS")
        _order(db_conn, "2", requested_by="PEDRO PEREZ")
        assert _ids(admin.get(LIST_URL, query_string={"customer": " transitos "})) == [transitos]

    @pytest.mark.parametrize("value", ["credito", "Crédito", "CRÉDITO"])
    def test_payment_method_any_spelling(self, admin, db_conn, value):
        credit = _order(db_conn, "1", payment_method="CRÉDITO")
        _order(db_conn, "2", payment_method="EFECTIVO")
        _order(db_conn, "3")
        assert _ids(admin.get(LIST_URL, query_string={"payment_method": value})) == [credit]

    def test_production_status(self, admin, db_conn):
        _order(db_conn, "1")
        ready = _order(db_conn, "2")
        _set_status(db_conn, ready, "ready")
        assert _ids(admin.get(LIST_URL, query_string={"production_status": "ready"})) == [ready]

    def test_filters_combine(self, admin, db_conn):
        match = _order(db_conn, "1", payment_method="EFECTIVO", order_date=date(2026, 2, 1))
        _order(db_conn, "2", payment_method="EFECTIVO", order_date=date(2026, 1, 1))
        _order(db_conn, "3", payment_method="TRANSFERENCIA", order_date=date(2026, 2, 1))
        resp = admin.get(LIST_URL, query_string={"payment_method": "efectivo", "from": "2026-02-01"})
        assert _ids(resp) == [match]

    def test_q_matches_order_number_plate_and_plate_to(self, admin, db_conn):
        by_number = _order(db_conn, "77001", plates=({"plate_number": "QQQ111"},))
        by_plate = _order(db_conn, "2", plates=({"plate_number": "ABC123"},))
        by_range = _order(db_conn, "3", plates=({"plate_number": "MMM100", "plate_to": "MMM199"},))
        _order(db_conn, "4", plates=({"plate_number": "ZZZ999"},))
        assert _ids(admin.get(LIST_URL, query_string={"q": " 7700 "})) == [by_number]
        assert _ids(admin.get(LIST_URL, query_string={"q": "abc 1"})) == [by_plate]
        assert _ids(admin.get(LIST_URL, query_string={"q": "mmm19"})) == [by_range]

    def test_plate_number_is_exact_and_skips_voided_plates(self, admin, db_conn):
        live = _order(db_conn, "1", plates=({"plate_number": "ABC123"}, {"plate_number": "OTHER1"}))
        _order(db_conn, "2", plates=({"plate_number": "ABC123", "is_voided": True},))
        _order(db_conn, "3", plates=({"plate_number": "ABC1234"},))
        items = admin.get(LIST_URL, query_string={"plate_number": "abc 123"}).get_json()["items"]
        assert [item["id"] for item in items] == [live]
        [matched] = items[0]["matched_plates"]
        assert set(matched) == {"id", "plate_number", "plate_type", "quantity", "city"}
        assert matched["plate_number"] == "ABC123"
        assert matched["plate_type"] == "CARRO PARTICULAR"
        assert matched["quantity"] == 1
        assert _ids(admin.get(LIST_URL, query_string={"plate_number": "ABC12"})) == []

    def test_order_number_is_exact(self, admin, db_conn):
        _order(db_conn, "1001")
        exact = _order(db_conn, "100")
        assert _ids(admin.get(LIST_URL, query_string={"order_number": " 100 "})) == [exact]

    @pytest.mark.parametrize(("params", "message"), [
        ({"from": "2026-13-01"}, MSG_DATE),
        ({"to": "ayer"}, MSG_DATE),
        ({"from": "2026-02-02", "to": "2026-02-01"}, MSG_RANGE),
        ({"payment_method": "BITCOIN"}, MSG_PAYMENT),
        ({"production_status": "lost"}, MSG_STATUS),
        ({"limit": "0"}, MSG_LIMIT),
        ({"limit": "501"}, MSG_LIMIT),
        ({"limit": "abc"}, MSG_LIMIT),
    ])
    def test_bad_filter_is_400(self, admin, params, message):
        error = _assert_error(admin.get(LIST_URL, query_string=params), 400, "invalid_filter")
        assert error["message"] == message


def _priced_order(db_conn) -> int:
    """An order with a priced live plate (2 x 1,954,000.50), a voided one, an
    annulled one and an unpriced one, plus a flagged duplicate."""
    return _order(db_conn, plates=(
        {"plate_number": "ABC123", "unit_price": "1954000.50", "quantity": 2},
        {"plate_number": "VOI111", "unit_price": "1000", "is_voided": True},
        {"plate_number": "ANU111", "unit_price": "2000", "is_plate_annulled": True},
        {"plate_number": "SIN111", "unit_price": None, "is_possible_duplicate": True},
    ))


class TestTotals:
    def test_only_priced_live_plates_count(self, admin, db_conn):
        order_id = _priced_order(db_conn)
        item = admin.get(LIST_URL).get_json()["items"][0]
        assert item["total"] == 3908001
        assert item["plate_count"] == 5
        assert item["is_possible_duplicate"] is True
        detail = admin.get(_url(order_id)).get_json()
        assert detail["total"] == 3908001
        assert detail["plate_count"] == 5


class TestDetail:
    def test_header_customer_and_plates(self, admin, db_conn):
        customer_id = customers_repository.resolve_or_create_customer(
            db_conn, "TRANSITOS SAS", type="CLIENTE", phone="3001234567", municipality="CALI",
        )
        order_id = _order(
            db_conn, customer_id=customer_id, payment_method="EFECTIVO", receipt_type="FACTURA",
            receipt_number="F-1", tracking_number="G-9", client_order_number="OC-2",
            delivery_date=date(2026, 1, 15), notes="Urgente",
            plates=({"plate_number": "ABC123", "unit_price": "1954000.50", "quantity": 2, "city": "CALI"},
                    {"plate_number": "VOI111", "is_voided": True}),
        )
        resp = admin.get(_url(order_id))
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == DETAIL_KEYS
        assert body["id"] == order_id
        assert body["order_number"] == "1001"
        assert body["order_date"] == "2026-01-10"
        assert body["requested_by"] == "TRANSITOS SAS"
        assert body["payment_method"] == "EFECTIVO"
        assert body["receipt_number"] == "F-1"
        assert body["tracking_number"] == "G-9"
        assert body["client_order_number"] == "OC-2"
        assert body["delivery_date"] == "2026-01-15"
        assert body["notes"] == "Urgente"
        assert body["is_voided"] is True
        assert set(body["customer"]) == CUSTOMER_KEYS
        assert body["customer"]["id"] == customer_id
        assert body["customer"]["name"] == "TRANSITOS SAS"
        assert body["customer"]["phone"] == "3001234567"
        assert [p["plate_number"] for p in body["plates"]] == ["ABC123", "VOI111"]
        assert all(set(p) == PLATE_KEYS for p in body["plates"])
        assert body["plates"][0]["unit_price"] == 1954001
        assert body["plates"][0]["is_voided"] is False
        assert body["plates"][1]["unit_price"] is None
        assert body["plates"][1]["is_voided"] is True
        assert body["production_status"] == "pending"
        assert body["events"] == []
        assert body["delivery"] is None
        assert body["declarations"] == []

    def test_no_customer(self, admin, db_conn):
        order_id = _order(db_conn)
        body = admin.get(_url(order_id)).get_json()
        assert body["customer"] is None
        assert body["is_voided"] is False

    def test_events_after_a_status_change(self, admin, db_conn):
        order_id = _order(db_conn)
        production_service.advance_order(db_conn, order_id, None, expected_status="pending")
        body = admin.get(_url(order_id)).get_json()
        assert body["production_status"] == "in_progress"
        [event] = body["events"]
        assert event["type"] == "advance"
        assert (event["from_status"], event["to_status"]) == ("pending", "in_progress")
        assert body["delivery"] is None

    def test_delivered_without_signature_is_legacy(self, admin, db_conn):
        order_id = _order(db_conn)
        _set_status(db_conn, order_id, "delivered")
        delivery = admin.get(_url(order_id)).get_json()["delivery"]
        assert delivery["legacy"] is True
        assert delivery["has_signature"] is False

    def test_linked_declaration(self, admin, db_conn):
        declaration_id = _approved(db_conn)
        order_id = _order(db_conn)
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        body = admin.get(_url(order_id)).get_json()
        assert body["declarations"] == [{"id": declaration_id, "status": "approved"}]

    def test_unknown_id_is_404(self, admin):
        _assert_error(admin.get(_url(999999)), 404, "not_found")


def _workbook(resp):
    return load_workbook(io.BytesIO(resp.data)).active


class TestExport:
    def test_filtered_workbook(self, admin, db_conn):
        jan = _order(
            db_conn, "1", order_date=date(2026, 1, 5), payment_method="EFECTIVO",
            plates=({"plate_number": "ABC123", "unit_price": "1000", "quantity": 2, "city": "CALI"},
                    {"plate_number": "DUP111", "is_possible_duplicate": True, "city": "BOGOTA"}),
        )
        _set_status(db_conn, jan, "ready")
        _order(db_conn, "2", order_date=date(2026, 1, 20), plates=())
        _order(db_conn, "3", order_date=date(2026, 2, 1))
        resp = admin.get(EXPORT_URL, query_string={"from": "2026-01-01", "to": "2026-01-31"})
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        assert resp.content_type == XLSX
        assert "pedidos_2026-01-01_2026-01-31.xlsx" in resp.headers["Content-Disposition"]
        rows = list(_workbook(resp).iter_rows(values_only=True))
        assert list(rows[0]) == EXPORT_HEADERS
        assert len(rows) == 3
        newest, oldest = rows[1], rows[2]
        assert newest[0] == datetime(2026, 1, 20)
        assert newest[1:] == ("2", "TRANSITOS SAS", None, 0, 0, None, "Por realizar", "No", None)
        assert oldest[0] == datetime(2026, 1, 5)
        assert oldest[1:3] == ("1", "TRANSITOS SAS")
        assert sorted(oldest[3].split(", ")) == ["BOGOTA", "CALI"]
        assert oldest[4:] == (3, 2000, "EFECTIVO", "Lista para entregar", "Sí", None)

    def test_text_is_never_a_formula(self, admin, db_conn):
        _order(db_conn, "=2+2", requested_by="=1+1", plates=({"plate_number": "ABC123", "city": "=HYPERLINK(1)"},))
        sheet = _workbook(admin.get(EXPORT_URL))
        for column, value in ((2, "=2+2"), (3, "=1+1"), (4, "=HYPERLINK(1)")):
            cell = sheet.cell(row=2, column=column)
            assert cell.data_type == "s"
            assert cell.value == value

    def test_limit_is_ignored(self, admin, db_conn):
        for n in range(3):
            _order(db_conn, str(n), plates=())
        rows = list(_workbook(admin.get(EXPORT_URL, query_string={"limit": "1"})).iter_rows(values_only=True))
        assert len(rows) == 4

    def test_file_name_without_bounds(self, admin):
        today = datetime.now(BOGOTA_TZ).date().isoformat()
        resp = admin.get(EXPORT_URL)
        assert resp.status_code == 200
        assert f"pedidos_inicio_{today}.xlsx" in resp.headers["Content-Disposition"]

    def test_bad_filter_is_400(self, admin):
        error = _assert_error(admin.get(EXPORT_URL, query_string={"from": "mañana"}), 400, "invalid_filter")
        assert error["message"] == MSG_DATE

    def test_export_is_not_taken_for_an_order_id(self, admin, db_conn):
        order_id = _order(db_conn)
        assert admin.get(EXPORT_URL).content_type == XLSX
        assert admin.get(_url(order_id)).get_json()["id"] == order_id


class TestCities:
    def test_most_used_first(self, admin, db_conn):
        _order(db_conn, "1001", plates=({"plate_number": "ABC123", "city": "CALI"},))
        _order(db_conn, "1002", plates=(
            {"plate_number": "ABC124", "city": "PALMIRA"}, {"plate_number": "ABC125", "city": "CALI"},
        ))
        resp = admin.get(CITIES_URL)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        items = resp.get_json()["items"]
        assert items[:2] == ["CALI", "PALMIRA"]
        assert sorted(items) == sorted(CITIES)

    def test_capture_alone_may_read_them(self, capture_only):
        resp = capture_only.get(CITIES_URL)
        assert resp.status_code == 200
        assert resp.get_json() == {"items": list(CITIES)}

    def test_needs_a_token(self, client, clean_db):
        _assert_error(client.get(CITIES_URL), 401, "not_authenticated")

    def test_needs_orders_capture(self, client, db_conn):
        _custom_role_user(db_conn, ("records.view",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(client.get(CITIES_URL), 403, "forbidden")


class TestPermissions:
    @pytest.mark.parametrize("url", [LIST_URL, EXPORT_URL, "/api/orders/1"])
    def test_needs_a_token(self, client, clean_db, url):
        _assert_error(client.get(url), 401, "not_authenticated")

    @pytest.mark.parametrize("url", [LIST_URL, EXPORT_URL, "/api/orders/1"])
    def test_needs_a_permission(self, client, db_conn, url):
        _custom_role_user(db_conn, ("inventory.manage",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        _assert_error(client.get(url, query_string={"plate_number": "ABC123"}), 403, "forbidden")

    def test_capture_alone_makes_exact_lookups(self, capture_only, db_conn):
        order_id = _order(db_conn, "1001", plates=({"plate_number": "ABC123"},))
        assert _ids(capture_only.get(LIST_URL, query_string={"plate_number": "ABC123"})) == [order_id]
        assert _ids(capture_only.get(LIST_URL, query_string={"order_number": "1001"})) == [order_id]

    @pytest.mark.parametrize(("url", "params"), [
        (LIST_URL, {}),
        (LIST_URL, {"q": "ABC"}),
        (LIST_URL, {"plate_number": " "}),
        (EXPORT_URL, {"plate_number": "ABC123"}),
    ])
    def test_capture_alone_is_403_otherwise(self, capture_only, url, params):
        _assert_error(capture_only.get(url, query_string=params), 403, "forbidden")

    def test_capture_alone_cannot_read_the_detail(self, capture_only, db_conn):
        order_id = _order(db_conn)
        _assert_error(capture_only.get(_url(order_id)), 403, "forbidden")

    def test_records_view_reads_everything(self, client, db_conn):
        _custom_role_user(db_conn, ("records.view",))
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        order_id = _order(db_conn)
        assert _ids(client.get(LIST_URL)) == [order_id]
        assert client.get(_url(order_id)).status_code == 200
        assert client.get(EXPORT_URL).status_code == 200
