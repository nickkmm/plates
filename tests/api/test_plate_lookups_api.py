"""Integration tests for POST /api/plate-lookups (app/orders/drafts_api.py).

The contract under test: an uploaded pedido answers 200 with one item per
distinct real plate, in document order, and the live orders that hold it,
each once and with its production status. The bad files and the access rules
are in test_order_drafts_api.py, for both endpoints.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from datetime import date

import pytest
from psycopg.rows import tuple_row

from app.production import repository as production_repository
from tests.api._helpers import api_login, api_post
from tests.api.test_order_drafts_api import LOOKUPS, _upload
from tests.api.test_orders_api import _order
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME
from tests.pdf_fixtures import build_pdf_without_table, build_pedido_pdf, build_pedido_xlsx


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


def _items(client, data: bytes) -> list[dict]:
    resp = _upload(client, data, url=LOOKUPS)
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    assert set(resp.get_json()) == {"items"}
    return resp.get_json()["items"]


def _plates(*plates: str) -> list[dict[str, str]]:
    return [{"item": str(i), "placa": plate, "tipo": "PARTICULAR"} for i, plate in enumerate(plates, start=1)]


def _found(items: list[dict]) -> dict[str, list[int]]:
    return {item["plate_number"]: [order["id"] for order in item["orders"]] for item in items}


def _row_counts(db_conn) -> tuple[int, int]:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("SELECT count(*) FROM production_orders")
        orders = cur.fetchone()[0]
        cur.execute("SELECT count(*) FROM plates")
        return orders, cur.fetchone()[0]


@pytest.mark.parametrize("build", [build_pedido_pdf, build_pedido_xlsx])
def test_zero_one_and_several_orders(admin, db_conn, build):
    first = _order(db_conn, "1", requested_by="ANA", order_date=date(2026, 1, 1),
                   plates=({"plate_number": "AAA111"}, {"plate_number": "BBB222"}))
    second = _order(db_conn, "2", requested_by="LUIS", order_date=date(2026, 1, 2),
                    plates=({"plate_number": "BBB222"},))
    production_repository.set_production_status(
        db_conn, second, from_status="pending", to_status="in_progress", user_id=None,
    )
    ana = {"id": first, "order_number": "1", "order_date": "2026-01-01", "customer": "ANA",
           "production_status": "pending"}
    luis = {"id": second, "order_number": "2", "order_date": "2026-01-02", "customer": "LUIS",
            "production_status": "in_progress"}
    assert _items(admin, build(lines=_plates("CCC333", "BBB222", "AAA111"))) == [
        {"plate_number": "CCC333", "orders": []},
        {"plate_number": "BBB222", "orders": [ana, luis]},
        {"plate_number": "AAA111", "orders": [ana]},
    ]


def test_a_range_looks_up_both_ends_and_a_repeated_plate_once(admin, db_conn):
    order_id = _order(db_conn, plates=({"plate_number": "RNG009"},))
    items = _items(admin, build_pedido_pdf(lines=[
        {"item": "1", "rango_ini": "RNG001", "rango_fin": "RNG009", "cant": "9", "tipo": "PARTICULAR"},
        *_plates("RNG001", "rng 009", "AAA111", "AAA111"),
    ]))
    assert _found(items) == {"RNG001": [], "RNG009": [order_id], "AAA111": []}
    assert [item["plate_number"] for item in items] == ["RNG001", "RNG009", "AAA111"]


def test_an_order_holding_the_plate_twice_is_listed_once(admin, db_conn):
    order_id = _order(db_conn, plates=({"plate_number": "AAA111"}, {"plate_number": "AAA111"}))
    assert _found(_items(admin, build_pedido_pdf(lines=_plates("AAA111")))) == {"AAA111": [order_id]}


def test_a_voided_plate_does_not_match(admin, db_conn):
    _order(db_conn, plates=({"plate_number": "AAA111", "is_voided": True},))
    assert _found(_items(admin, build_pedido_pdf(lines=_plates("AAA111")))) == {"AAA111": []}


def test_a_pedido_with_only_samples_has_no_items(admin):
    assert _items(admin, build_pedido_pdf(lines=_plates("MUESTRA"))) == []


def test_an_unreadable_header_does_not_matter(admin):
    data = build_pedido_pdf(order_number="", client="", order_date="POR CONFIRMAR", lines=_plates("AAA111"))
    assert _found(_items(admin, data)) == {"AAA111": []}


def test_a_body_that_is_not_multipart_has_no_file(admin):
    for kwargs in ({}, {"json": {"file": "x"}}, {"data": build_pedido_pdf(), "content_type": "application/pdf"}):
        resp = api_post(admin, LOOKUPS, **kwargs)
        assert resp.status_code == 400
        assert resp.get_json()["error"]["code"] == "invalid_file"


@pytest.mark.parametrize("build", [build_pedido_pdf, build_pedido_xlsx])
def test_saves_nothing_even_when_a_plate_already_exists(admin, db_conn, monkeypatch, build):
    """A consult: the ingestion never runs, and no row is added or changed."""

    def boom(*args, **kwargs):
        raise AssertionError("process_rows must never run from a plate lookup")

    monkeypatch.setattr("app.orders.service.process_rows", boom)
    order_id = _order(db_conn, plates=({"plate_number": "ABC12D"},))
    before = _row_counts(db_conn)
    assert _found(_items(admin, build(lines=_plates("ABC12D", "NEW001")))) == {"ABC12D": [order_id], "NEW001": []}
    assert _row_counts(db_conn) == before


@pytest.mark.parametrize("data", [
    b"esto no es un PDF", b"", build_pdf_without_table(), build_pedido_pdf(lines=[{"item": "1"}]),
], ids=["text", "empty", "not-a-pedido", "no-lines"])
def test_a_file_that_is_not_a_pedido_answers_invalid_file(admin, data):
    resp = _upload(admin, data, url=LOOKUPS, filename="notas.txt")
    assert resp.status_code == 400
    assert resp.get_json()["error"]["code"] == "invalid_file"


def test_the_production_role_may_look_up(client, clean_db):
    assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
    assert _found(_items(client, build_pedido_pdf(lines=_plates("AAA111")))) == {"AAA111": []}


def test_a_multi_megabyte_pedido_is_not_refused_for_its_size(admin):
    # Pedido PDFs reach ~4 MB; the 12 MB body cap must not reject them.
    blob = b"%PDF-1.4\n" + b"q" * (4 * 1024 * 1024)
    assert _upload(admin, blob, url=LOOKUPS).status_code != 413
