from __future__ import annotations

from datetime import date

from app.customers import repository as customers_repository
from app.normalize_stored_data import normalize_stored_data
from tests.api.test_orders_api import _order


def _value(conn, table: str, column: str, row_id: int):
    return conn.execute(f"SELECT {column} AS value FROM {table} WHERE id = %s", (row_id,)).fetchone()["value"]


def _changes(conn) -> int:
    return conn.execute("SELECT count(*) AS total FROM data_normalization_changes").fetchone()["total"]


def _plate_city(conn, order_id: int) -> str | None:
    return conn.execute("SELECT city FROM plates WHERE order_id = %s", (order_id,)).fetchone()["city"]


def test_rewrites_the_stored_values_and_keeps_the_old_ones(db_conn):
    order_id = _order(db_conn, "PEDIDO 1001", plates=({"plate_number": "ABC123", "city": "palmira - valle"},))
    customer_id = customers_repository.resolve_or_create_customer(
        db_conn, "ANA", type="CLIENTE", document_type="CÉDULA", document_number="1.000.001", phone="300 123 4567",
        municipality="tulua",
    )
    assert not normalize_stored_data(db_conn)
    assert _value(db_conn, "production_orders", "order_number", order_id) == "1001"
    assert _plate_city(db_conn, order_id) == "PALMIRA"
    customer = customers_repository.get_customer(db_conn, customer_id)
    assert customer is not None
    assert (customer.document_number, customer.phone, customer.municipality) == ("1000001", "3001234567", "TULUÁ")
    change = db_conn.execute(
        "SELECT old_value, new_value FROM data_normalization_changes WHERE column_name = 'order_number'"
    ).fetchone()
    assert (change["old_value"], change["new_value"]) == ("PEDIDO 1001", "1001")


def test_a_second_run_changes_nothing(db_conn):
    _order(db_conn, "NT 1001", plates=({"plate_number": "ABC123", "city": "bogota"},))
    normalize_stored_data(db_conn)
    before = _changes(db_conn)
    assert before > 0
    normalize_stored_data(db_conn)
    assert _changes(db_conn) == before


def test_what_it_cannot_resolve_stays_and_is_counted(db_conn):
    order_id = _order(db_conn, "PEDIDO", plates=({"plate_number": "ABC123", "city": "CIUDAD FALSA"},))
    unresolved = normalize_stored_data(db_conn)
    assert unresolved == {"production_orders.order_number": 1, "plates.city": 1}
    assert _value(db_conn, "production_orders", "order_number", order_id) == "PEDIDO"
    assert _plate_city(db_conn, order_id) == "CIUDAD FALSA"


def test_text_that_is_no_city_is_cleared(db_conn):
    order_id = _order(db_conn, "1001", plates=({"plate_number": "ABC123", "city": "XYZ98A"},))
    normalize_stored_data(db_conn)
    assert _plate_city(db_conn, order_id) is None


def test_an_order_without_customer_is_linked_and_takes_its_name(db_conn):
    order_id = _order(db_conn, "1001", requested_by="PEDRO")
    db_conn.execute("UPDATE production_orders SET customer_id = NULL WHERE id = %s", (order_id,))
    normalize_stored_data(db_conn)
    customer = customers_repository.get_customer(db_conn, _value(db_conn, "production_orders", "customer_id", order_id))
    assert customer is not None
    assert customer.name == _value(db_conn, "production_orders", "requested_by", order_id) == "PEDRO"


def test_the_mistyped_year_is_fixed(db_conn):
    order_id = _order(db_conn, "1001", order_date=date(9, 8, 19))
    normalize_stored_data(db_conn)
    assert _value(db_conn, "production_orders", "order_date", order_id) == date(2026, 8, 19)
