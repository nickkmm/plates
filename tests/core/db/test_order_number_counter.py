from __future__ import annotations

from collections.abc import Iterator
from concurrent.futures import Future, ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeoutError

import pytest

from app.inventory import repository as inventory_repository
from app.orders import repository as orders_repository
from app.orders import service
from app.shared import db

CUSTOMERS = {"CARLOS CONTADOR": "1000000011", "DIANA CONTADORA": "1000000012"}
FIRST, SECOND = CUSTOMERS
BLOCKED_SECONDS = 0.5
RELEASED_SECONDS = 15


class _AbandonedSave(Exception):
    pass


def _delete_test_orders() -> None:
    names = list(CUSTOMERS)
    with db.get_conn() as conn:
        conn.execute(
            "DELETE FROM plates WHERE order_id IN (SELECT id FROM production_orders WHERE requested_by = ANY(%s))",
            (names,),
        )
        conn.execute("DELETE FROM production_orders WHERE requested_by = ANY(%s)", (names,))
        conn.execute("DELETE FROM customers WHERE name = ANY(%s)", (names,))
        conn.execute("DELETE FROM order_number_counter")
        inventory_repository.recalc_inventory(conn)


@pytest.fixture
def committed_counter(_db_ready: bool, monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    if not _db_ready:
        pytest.skip("the test database isn't reachable")
    monkeypatch.setenv("SIIGO_TRANSFERS_ENABLED", "1")
    _delete_test_orders()
    with db.get_conn() as conn:
        assert orders_repository.create_order_number_counter(conn, 4000)
    try:
        yield
    finally:
        _delete_test_orders()


def _create(conn, customer: str) -> str:
    draft = service.OrderDraft(
        order_date="2026-01-01", requested_by=customer, payment_method="EFECTIVO",
        customer=service.DraftCustomer(document_type="CÉDULA", document_number=CUSTOMERS[customer]),
        lines=[service.DraftLine(line_type="reposicion", plate_type="CARRO PARTICULAR", quantity="1", city="CALI")],
    )
    return service.create_order(conn, draft, created_by=None).order_number


def _save(customer: str) -> str:
    with db.get_conn() as conn:
        return _create(conn, customer)


def _assert_waiting(save: Future[str]) -> None:
    with pytest.raises(FutureTimeoutError):
        save.result(timeout=BLOCKED_SECONDS)


def test_two_saves_at_once_get_consecutive_numbers(committed_counter):
    with ThreadPoolExecutor(max_workers=1) as executor:
        with db.get_conn() as conn:
            first = _create(conn, FIRST)
            second = executor.submit(_save, SECOND)
            _assert_waiting(second)
        assert (first, second.result(timeout=RELEASED_SECONDS)) == ("4001", "4002")


def test_a_waiting_save_takes_the_number_of_the_one_rolled_back(committed_counter):
    with ThreadPoolExecutor(max_workers=1) as executor:
        with pytest.raises(_AbandonedSave), db.get_conn() as conn:
            assert _create(conn, FIRST) == "4001"
            second = executor.submit(_save, SECOND)
            _assert_waiting(second)
            raise _AbandonedSave
        assert second.result(timeout=RELEASED_SECONDS) == "4001"


def test_a_rolled_back_save_consumes_no_number(committed_counter):
    with pytest.raises(_AbandonedSave), db.get_conn() as conn:
        assert _create(conn, FIRST) == "4001"
        raise _AbandonedSave
    assert _save(FIRST) == "4001"
