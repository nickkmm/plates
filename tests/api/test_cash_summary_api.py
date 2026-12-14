"""Integration tests for the JSON cash summary API (app/cash_summary/api.py).

The contract under test:
- GET /api/cash-summary?from=&to= gives the cuadre de caja of the range: the
  grand total, the total per payment method, the per-day buckets (order_date,
  then payment_method, SIN FORMA DE PAGO for a NULL one) and the plates
  without price, never counted as 0. Voided and annulled plates count
  nowhere. Money is whole pesos. A blank end is today in Colombia.
- GET /api/cash-summary/pdf gives the same report as the /cuadre/pdf file.
- Both need cash_summary.view, answer 400 invalid_filter on a bad range and
  carry Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

import pytest

from app.orders import repository as orders_repository
from app.shared.models import ExtractedRow
from app.shared.timezones import BOGOTA_TZ
from tests.api._helpers import api_login
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)

URL = "/api/cash-summary"
PDF_URL = "/api/cash-summary/pdf"
URLS = (URL, PDF_URL)
KEYS = {"from", "to", "total", "totals_by_payment_method", "days", "missing_price"}


def _order(db_conn, order_number: str, order_date: date, payment_method: str | None = None) -> int:
    row = ExtractedRow(
        order_number=order_number, order_date=order_date, requested_by="PEDRO", plate_type="CARRO PARTICULAR",
        payment_method=payment_method,
    )
    return orders_repository.insert_order(db_conn, row=row, customer_id=None, created_by=None)


def _plate(db_conn, order_id: int, unit_price: str | None, quantity: int = 1, **overrides: object) -> None:
    row = ExtractedRow(
        order_number="x", order_date=date(2026, 1, 1), requested_by="PEDRO",
        plate_type=str(overrides.pop("plate_type", "CARRO PARTICULAR")),
        unit_price=None if unit_price is None else Decimal(unit_price), quantity=quantity, **overrides,
    )
    orders_repository.insert_plate(db_conn, order_id=order_id, row=row, is_possible_duplicate=False)


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"
    error = resp.get_json()["error"]
    assert error["code"] == code
    return error


def _get(client, query: str = "") -> dict:
    resp = client.get(f"{URL}{query}")
    assert resp.status_code == 200
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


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


class TestSummary:
    def test_groups_by_order_date_then_payment_method(self, admin, db_conn):
        first = _order(db_conn, "1", date(2026, 1, 1), "TRANSFERENCIA")
        _plate(db_conn, first, "3000")
        second = _order(db_conn, "2", date(2026, 1, 1), "EFECTIVO")
        _plate(db_conn, second, "1000")
        _plate(db_conn, second, "2000", quantity=2)
        third = _order(db_conn, "3", date(2026, 1, 2), "EFECTIVO")
        _plate(db_conn, third, "1500")
        _order(db_conn, "4", date(2026, 1, 3), "EFECTIVO")
        db_conn.commit()

        body = _get(admin, "?from=2026-01-01&to=2026-01-02")

        assert set(body) == KEYS
        assert body == {
            "from": "2026-01-01",
            "to": "2026-01-02",
            "total": 9500,
            "totals_by_payment_method": [
                {"payment_method": "EFECTIVO", "total": 6500},
                {"payment_method": "TRANSFERENCIA", "total": 3000},
            ],
            "days": [
                {
                    "order_date": "2026-01-01",
                    "subtotal": 8000,
                    "rows": [
                        {"payment_method": "EFECTIVO", "plate_count": 2, "quantity": 3, "total": 5000},
                        {"payment_method": "TRANSFERENCIA", "plate_count": 1, "quantity": 1, "total": 3000},
                    ],
                },
                {
                    "order_date": "2026-01-02",
                    "subtotal": 1500,
                    "rows": [{"payment_method": "EFECTIVO", "plate_count": 1, "quantity": 1, "total": 1500}],
                },
            ],
            "missing_price": {"plate_count": 0, "orders": []},
        }

    def test_money_is_whole_pesos_rounded_from_each_exact_value(self, admin, db_conn):
        cash = _order(db_conn, "1", date(2026, 1, 1), "EFECTIVO")
        _plate(db_conn, cash, "1000.25")
        transfer = _order(db_conn, "2", date(2026, 1, 1), "TRANSFERENCIA")
        _plate(db_conn, transfer, "1000.25")
        db_conn.commit()

        body = _get(admin, "?from=2026-01-01&to=2026-01-01")

        # Each row rounds 1000.25 down to 1000; the exact total 2000.50 rounds up.
        assert [row["total"] for row in body["days"][0]["rows"]] == [1000, 1000]
        assert body["days"][0]["subtotal"] == 2001
        assert body["total"] == 2001
        assert all(isinstance(item["total"], int) for item in body["totals_by_payment_method"])

    def test_no_payment_method_is_sin_forma_de_pago(self, admin, db_conn):
        order = _order(db_conn, "1", date(2026, 2, 1))
        _plate(db_conn, order, "4000")
        db_conn.commit()

        body = _get(admin, "?from=2026-02-01&to=2026-02-01")

        assert body["days"][0]["rows"][0]["payment_method"] == "SIN FORMA DE PAGO"
        assert body["totals_by_payment_method"] == [{"payment_method": "SIN FORMA DE PAGO", "total": 4000}]

    def test_voided_and_annulled_plates_count_nowhere(self, admin, db_conn):
        order = _order(db_conn, "1", date(2026, 3, 1), "EFECTIVO")
        _plate(db_conn, order, "1000")
        _plate(db_conn, order, "999999", is_voided=True)
        _plate(db_conn, order, "888888", is_plate_annulled=True)
        _plate(db_conn, order, None, is_voided=True)
        _plate(db_conn, order, None, is_plate_annulled=True)
        db_conn.commit()

        body = _get(admin, "?from=2026-03-01&to=2026-03-01")

        assert body["total"] == 1000
        assert body["days"][0]["rows"] == [
            {"payment_method": "EFECTIVO", "plate_count": 1, "quantity": 1, "total": 1000},
        ]
        assert body["missing_price"] == {"plate_count": 0, "orders": []}

    def test_unpriced_plate_is_in_no_total_and_listed_once_per_order(self, admin, db_conn):
        order = _order(db_conn, "9001", date(2026, 4, 1), "EFECTIVO")
        _plate(db_conn, order, "1000")
        _plate(db_conn, order, None, plate_type="MOTO PARTICULAR")
        _plate(db_conn, order, None)
        other = _order(db_conn, "9002", date(2026, 4, 1))
        _plate(db_conn, other, None)
        db_conn.commit()

        body = _get(admin, "?from=2026-04-01&to=2026-04-01")

        assert body["total"] == 1000
        assert body["totals_by_payment_method"] == [
            {"payment_method": "EFECTIVO", "total": 1000},
            {"payment_method": "SIN FORMA DE PAGO", "total": 0},
        ]
        assert body["missing_price"] == {
            "plate_count": 3,
            "orders": [{"id": order, "order_number": "9001"}, {"id": other, "order_number": "9002"}],
        }

    def test_totals_by_payment_method_add_up_across_days(self, admin, db_conn):
        for n, (day, method, price) in enumerate([
            (date(2026, 5, 1), "EFECTIVO", "1000"),
            (date(2026, 5, 2), "EFECTIVO", "2000"),
            (date(2026, 5, 2), "TRANSFERENCIA", "500"),
            (date(2026, 5, 3), None, "700"),
        ]):
            _plate(db_conn, _order(db_conn, str(n), day, method), price)
        db_conn.commit()

        body = _get(admin, "?from=2026-05-01&to=2026-05-03")

        assert body["totals_by_payment_method"] == [
            {"payment_method": "EFECTIVO", "total": 3000},
            {"payment_method": "SIN FORMA DE PAGO", "total": 700},
            {"payment_method": "TRANSFERENCIA", "total": 500},
        ]
        assert body["total"] == 4200
        assert [day["order_date"] for day in body["days"]] == ["2026-05-01", "2026-05-02", "2026-05-03"]

    def test_missing_range_is_today(self, admin, db_conn):
        today = datetime.now(BOGOTA_TZ).date()
        _plate(db_conn, _order(db_conn, "1", today, "EFECTIVO"), "1000")
        db_conn.commit()

        for query in ("", "?from=&to="):
            body = _get(admin, query)
            assert body["from"] == body["to"] == today.isoformat()
            assert body["total"] == 1000

    def test_empty_range(self, admin):
        body = _get(admin, "?from=2026-07-01&to=2026-07-01")
        assert body["total"] == 0
        assert body["days"] == []
        assert body["totals_by_payment_method"] == []


class TestInvalidRange:
    @pytest.mark.parametrize("url", URLS)
    @pytest.mark.parametrize(
        ("query", "message"),
        [
            ("?from=not-a-date", "La fecha inicial no es válida. Usa el formato AAAA-MM-DD."),
            ("?to=2026-13-01", "La fecha final no es válida. Usa el formato AAAA-MM-DD."),
            (
                "?from=2026-01-05&to=2026-01-01",
                "La fecha inicial no puede ser posterior a la final. Cambia una de las dos e intenta de nuevo.",
            ),
        ],
    )
    def test_bad_range_is_400(self, admin, url, query, message):
        error = _assert_error(admin.get(f"{url}{query}"), 400, "invalid_filter")
        assert error["message"] == message


class TestPermissions:
    @pytest.mark.parametrize("url", URLS)
    def test_no_token_is_401(self, client, clean_db, url):
        _assert_error(client.get(url), 401, "not_authenticated")

    @pytest.mark.parametrize("url", URLS)
    def test_production_is_403(self, production, url):
        resp = production.get(url)
        _assert_error(resp, 403, "forbidden")
        assert resp.data[:4] != b"%PDF"

    @pytest.mark.parametrize("url", URLS)
    def test_admin_may_read(self, admin, url):
        assert admin.get(url).status_code == 200

    @pytest.mark.parametrize("url", URLS)
    def test_point_of_sale_may_read(self, point_of_sale, url):
        resp = point_of_sale.get(url)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"


class TestPdf:
    def test_pdf_is_the_cuadre_attachment(self, admin, db_conn):
        _plate(db_conn, _order(db_conn, "1", date(2026, 6, 1), "EFECTIVO"), "5000")
        db_conn.commit()

        resp = admin.get(f"{PDF_URL}?from=2026-06-01&to=2026-06-02")

        assert resp.status_code == 200
        assert resp.mimetype == "application/pdf"
        assert resp.data[:4] == b"%PDF"
        assert resp.headers["Content-Disposition"] == "attachment; filename=cuadre_2026-06-01_2026-06-02.pdf"
        assert resp.headers["X-Content-Type-Options"] == "nosniff"
        assert resp.headers["Cache-Control"] == "no-store"

    def test_pdf_file_name_matches_the_jinja_route(self, admin, db_conn):
        api = admin.get(f"{PDF_URL}?from=2026-06-01&to=2026-06-02")
        jinja = admin.get("/cuadre/pdf?desde=2026-06-01&hasta=2026-06-02")
        assert jinja.status_code == 200
        assert api.headers["Content-Disposition"] == jinja.headers["Content-Disposition"]
