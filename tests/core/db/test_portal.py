"""Integration tests for app/portal/repository.py. Needs a real Postgres
connection (see tests/conftest.py's `db_conn`/`clean_db`)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import psycopg
import pytest
from psycopg.rows import tuple_row

from app.orders import service as orders_service
from app.orders.pdf_extract import ParsedLine
from app.portal import repository, service
from tests.core.db._helpers import _insert_order

_LINE = ParsedLine(line_type="placa", plate_type="CARRO PARTICULAR", plate_number="ABC123", city="BOGOTÁ")
_RANGE = ParsedLine(line_type="rango", plate_type="", plate_number="ABC100", plate_to="ABC109", quantity=10)


@dataclass
class _People:
    """Customer A with two users, customer B with one, and a staff user."""

    customer_a: int
    customer_b: int
    ana: int
    alberto: int
    beto: int
    staff: int


@pytest.fixture
def people(db_conn) -> _People:
    with db_conn.cursor(row_factory=tuple_row) as cur:
        customers = []
        for name in ("GESTORIA A", "GESTORIA B"):
            cur.execute("INSERT INTO customers (name, type) VALUES (%s, 'GESTOR') RETURNING id", (name,))
            customers.append(cur.fetchone()[0])
        users = []
        for username in ("ana", "alberto", "beto", "staff"):
            cur.execute("INSERT INTO users (username, password_hash) VALUES (%s, 'h') RETURNING id", (username,))
            users.append(cur.fetchone()[0])
    return _People(*customers, *users)


def _open(db_conn, people: _People, lines: tuple[ParsedLine, ...] = (_LINE,)) -> int:
    """Ana's open pedido with the given lines."""
    pedido_id = repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.ana)
    assert repository.add_lines(
        db_conn, pedido_id, customer_id=people.customer_a, user_id=people.ana, lines=lines,
    ) is True
    return pedido_id


def _submit(db_conn, people: _People, pedido_id: int) -> bool:
    return repository.submit_pedido(db_conn, pedido_id, customer_id=people.customer_a, user_id=people.ana)


def _submitted(db_conn, people: _People) -> int:
    pedido_id = _open(db_conn, people)
    assert _submit(db_conn, people, pedido_id) is True
    return pedido_id


def _order(db_conn, order_number: str = "1") -> int:
    return _insert_order(db_conn, order_number=order_number, order_date=date(2026, 1, 1), requested_by="PEDRO")


def _in_state(db_conn, people: _People, state: str) -> int:
    """Ana's pedido, with one line, in any of the four states."""
    if state == "open":
        return _open(db_conn, people)
    pedido_id = _submitted(db_conn, people)
    if state == "returned":
        assert repository.return_pedido(db_conn, pedido_id, returned_by=people.staff, return_note="Falta la ciudad")
    elif state == "attended":
        assert repository.attend_pedido(
            db_conn, pedido_id, production_order_id=_order(db_conn), attended_by=people.staff,
        )
    return pedido_id


def _rows(db_conn, pedido_id: int) -> tuple[tuple, list[tuple]]:
    """The pedido row and its lines, read without the repository."""
    with db_conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("SELECT * FROM customer_pedidos WHERE id = %s", (pedido_id,))
        pedido = cur.fetchone()
        assert pedido is not None
        cur.execute("SELECT * FROM customer_pedido_lines WHERE customer_pedido_id = %s ORDER BY id", (pedido_id,))
        return pedido, cur.fetchall()


def _line_id(db_conn, pedido_id: int) -> int:
    return _rows(db_conn, pedido_id)[1][0][0]


def _get(db_conn, people: _People, pedido_id: int) -> repository.CustomerPedidoRecord:
    pedido = repository.get_pedido(db_conn, pedido_id, customer_id=people.customer_a, user_id=people.ana)
    assert pedido is not None
    return pedido


def _writes(db_conn, pedido_id: int, *, customer_id: int, user_id: int) -> dict[str, bool]:
    """Every customer-side write on the pedido and its first line, each as
    that user, in a savepoint that is undone: {function: changed}."""
    who = {"customer_id": customer_id, "user_id": user_id}
    line_id = _line_id(db_conn, pedido_id)
    calls = {
        "update_payment_method": lambda: repository.update_payment_method(
            db_conn, pedido_id, **who, payment_method="EFECTIVO"),
        "add_lines": lambda: repository.add_lines(db_conn, pedido_id, **who, lines=[_LINE]),
        "update_line": lambda: repository.update_line(db_conn, line_id, **who, line=_RANGE),
        "delete_line": lambda: repository.delete_line(db_conn, line_id, **who),
        "submit_pedido": lambda: repository.submit_pedido(db_conn, pedido_id, **who),
        "delete_open_pedido": lambda: repository.delete_open_pedido(db_conn, pedido_id, **who),
    }
    results = {}
    for name, call in calls.items():
        before = _rows(db_conn, pedido_id)
        with db_conn.cursor() as cur:
            cur.execute("SAVEPOINT one_write")
            results[name] = call()
            if not results[name]:
                assert _rows(db_conn, pedido_id) == before, name
            cur.execute("ROLLBACK TO SAVEPOINT one_write")
    return results


_WRITES = {
    "update_payment_method", "add_lines", "update_line", "delete_line", "submit_pedido", "delete_open_pedido",
}


class TestDatabaseRules:
    def test_one_open_pedido_per_user(self, db_conn, people):
        pedido_id = _open(db_conn, people)
        with db_conn.cursor() as cur:
            cur.execute("SAVEPOINT second_open")
            with pytest.raises(psycopg.errors.UniqueViolation):
                repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.ana)
            cur.execute("ROLLBACK TO SAVEPOINT second_open")
        repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.alberto)
        assert _submit(db_conn, people, pedido_id) is True
        repository.create_open_pedido(db_conn, customer_id=people.customer_a, user_id=people.ana)

    def test_a_repeated_number_is_rejected(self, db_conn, people):
        first = _submitted(db_conn, people)
        second = _submitted(db_conn, people)
        with db_conn.cursor() as cur, pytest.raises(psycopg.errors.UniqueViolation):
            cur.execute(
                "UPDATE customer_pedidos SET number = (SELECT number FROM customer_pedidos WHERE id = %s) "
                "WHERE id = %s", (first, second),
            )

    def test_an_order_attends_only_one_pedido(self, db_conn, people):
        first, second = _submitted(db_conn, people), _submitted(db_conn, people)
        order_id = _order(db_conn)
        assert repository.attend_pedido(db_conn, first, production_order_id=order_id, attended_by=people.staff)
        with pytest.raises(psycopg.errors.UniqueViolation):
            repository.attend_pedido(db_conn, second, production_order_id=order_id, attended_by=people.staff)

    def test_deleting_a_pedido_deletes_its_lines(self, db_conn, people):
        pedido_id = _open(db_conn, people, (_LINE, _RANGE))
        assert repository.delete_open_pedido(
            db_conn, pedido_id, customer_id=people.customer_a, user_id=people.ana,
        ) is True
        with db_conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT (SELECT count(*) FROM customer_pedidos), (SELECT count(*) FROM customer_pedido_lines)")
            assert cur.fetchone() == (0, 0)


class TestPedidosAndLines:
    def test_the_open_pedido_and_its_lines(self, db_conn, people):
        who = {"customer_id": people.customer_a, "user_id": people.ana}
        assert repository.get_open_pedido(db_conn, **who) is None
        pedido_id = _open(db_conn, people, (_LINE, _RANGE))
        pedido = repository.get_open_pedido(db_conn, **who)
        assert pedido is not None and pedido == _get(db_conn, people, pedido_id)
        assert (pedido.id, pedido.status, pedido.number) == (pedido_id, "open", None)
        lines = repository.list_lines(db_conn, pedido_id, **who)
        assert [
            ParsedLine(line_type=line.line_type, plate_type=line.plate_type, plate_number=line.plate_number,
                       plate_to=line.plate_to, quantity=line.quantity, city=line.city)
            for line in lines
        ] == [_LINE, _RANGE]

        assert repository.update_line(db_conn, lines[0].id, **who, line=_RANGE) is True
        assert repository.delete_line(db_conn, lines[1].id, **who) is True
        assert repository.update_payment_method(db_conn, pedido_id, **who, payment_method="EFECTIVO") is True
        (line,) = repository.list_lines(db_conn, pedido_id, **who)
        assert (line.id, line.plate_to, line.quantity, line.added_at) == (
            lines[0].id, "ABC109", 10, lines[0].added_at)
        assert _get(db_conn, people, pedido_id).payment_method == "EFECTIVO"

    def test_unknown_ids_change_nothing(self, db_conn, people):
        who = {"customer_id": people.customer_a, "user_id": people.ana}
        assert repository.get_pedido(db_conn, 999999, **who) is None
        assert repository.list_lines(db_conn, 999999, **who) == []
        assert repository.add_lines(db_conn, 999999, **who, lines=[_LINE]) is False
        assert repository.update_line(db_conn, 999999, **who, line=_LINE) is False
        assert repository.delete_line(db_conn, 999999, **who) is False
        assert repository.submit_pedido(db_conn, 999999, **who) is False

    def test_sent_pedidos_newest_first_without_the_open_one(self, db_conn, people):
        first, second = _submitted(db_conn, people), _submitted(db_conn, people)
        _open(db_conn, people)
        with db_conn.cursor() as cur:
            cur.execute("UPDATE customer_pedidos SET submitted_at = now() - interval '1 day' WHERE id = %s", (second,))
        sent = repository.list_sent_pedidos(db_conn, customer_id=people.customer_a)
        assert [pedido.id for pedido in sent] == [first, second]

    def test_every_write_sets_updated_at(self, db_conn, people):
        who = {"customer_id": people.customer_a, "user_id": people.ana}
        pedido_id = _open(db_conn, people, (_LINE, _RANGE))
        first, second = (line.id for line in repository.list_lines(db_conn, pedido_id, **who))
        writes = [
            lambda: repository.update_payment_method(db_conn, pedido_id, **who, payment_method="EFECTIVO"),
            lambda: repository.add_lines(db_conn, pedido_id, **who, lines=[_LINE]),
            lambda: repository.update_line(db_conn, first, **who, line=_RANGE),
            lambda: repository.delete_line(db_conn, second, **who),
            lambda: repository.submit_pedido(db_conn, pedido_id, **who),
            lambda: repository.return_pedido(db_conn, pedido_id, returned_by=people.staff, return_note="x"),
            lambda: repository.submit_pedido(db_conn, pedido_id, **who),
            lambda: repository.attend_pedido(
                db_conn, pedido_id, production_order_id=_order(db_conn), attended_by=people.staff),
        ]
        for write in writes:
            with db_conn.cursor() as cur:
                cur.execute("UPDATE customer_pedidos SET updated_at = '2020-01-01' WHERE id = %s", (pedido_id,))
            assert write() is True
            assert _get(db_conn, people, pedido_id).updated_at.year > 2020


class TestTransitions:
    @pytest.mark.parametrize("state", service.PEDIDO_STATES)
    def test_submit(self, db_conn, people, state):
        pedido_id = _in_state(db_conn, people, state)
        before = _rows(db_conn, pedido_id)
        allowed = state in ("open", "returned")
        assert _submit(db_conn, people, pedido_id) is allowed
        if not allowed:
            assert _rows(db_conn, pedido_id) == before
            return
        pedido = _get(db_conn, people, pedido_id)
        assert (pedido.status, pedido.number, pedido.submitted_by) == ("submitted", "P-0001", people.ana)
        assert pedido.submitted_at is not None
        # A resend keeps why it came back.
        assert pedido.return_note == ("Falta la ciudad" if state == "returned" else None)

    @pytest.mark.parametrize("state", service.PEDIDO_STATES)
    def test_return(self, db_conn, people, state):
        pedido_id = _in_state(db_conn, people, state)
        before = _rows(db_conn, pedido_id)
        allowed = state == "submitted"
        assert repository.return_pedido(
            db_conn, pedido_id, returned_by=people.staff, return_note="Revisa la placa") is allowed
        if not allowed:
            assert _rows(db_conn, pedido_id) == before
            return
        pedido = _get(db_conn, people, pedido_id)
        assert (pedido.status, pedido.returned_by, pedido.return_note) == ("returned", people.staff, "Revisa la placa")
        assert pedido.returned_at is not None

    @pytest.mark.parametrize("state", service.PEDIDO_STATES)
    def test_attend(self, db_conn, people, state):
        pedido_id = _in_state(db_conn, people, state)
        before = _rows(db_conn, pedido_id)
        order_id = _order(db_conn, "2")
        allowed = state == "submitted"
        assert repository.attend_pedido(
            db_conn, pedido_id, production_order_id=order_id, attended_by=people.staff) is allowed
        if not allowed:
            assert _rows(db_conn, pedido_id) == before
            return
        pedido = _get(db_conn, people, pedido_id)
        assert (pedido.status, pedido.production_order_id, pedido.attended_by) == ("submitted", order_id, people.staff)
        assert pedido.attended_at is not None
        assert service.pedido_state(pedido.status, pedido.production_order_id) == "attended"


class TestNumbering:
    def test_first_submit_numbers_and_a_resend_keeps_it(self, db_conn, people):
        first, second = _submitted(db_conn, people), _submitted(db_conn, people)
        assert _get(db_conn, people, first).number == "P-0001"
        assert _get(db_conn, people, second).number == "P-0002"
        assert repository.return_pedido(db_conn, first, returned_by=people.staff, return_note="x")
        assert _submit(db_conn, people, first) is True
        assert _get(db_conn, people, first).number == "P-0001"
        # The resend took no number from the sequence.
        assert _get(db_conn, people, _submitted(db_conn, people)).number == "P-0003"

    def test_more_than_four_digits(self, db_conn, people):
        with db_conn.cursor() as cur:
            cur.execute("SELECT setval('customer_pedido_number_seq', 9999)")
        assert _get(db_conn, people, _submitted(db_conn, people)).number == "P-10000"


class TestCustomerIsolation:
    @pytest.mark.parametrize("state", service.PEDIDO_STATES)
    def test_another_customer_neither_reads_nor_changes_it(self, db_conn, people, state):
        pedido_id = _in_state(db_conn, people, state)
        # Also with the creator's user id: the customer alone must be enough.
        for user_id in (people.beto, people.ana):
            who = {"customer_id": people.customer_b, "user_id": user_id}
            assert repository.get_pedido(db_conn, pedido_id, **who) is None
            assert repository.get_open_pedido(db_conn, **who) is None
            assert repository.list_lines(db_conn, pedido_id, **who) == []
            assert _writes(db_conn, pedido_id, **who) == dict.fromkeys(_WRITES, False)
        assert repository.list_sent_pedidos(db_conn, customer_id=people.customer_b) == []

    def test_an_open_pedido_is_personal_until_sent(self, db_conn, people):
        alberto = {"customer_id": people.customer_a, "user_id": people.alberto}
        pedido_id = _open(db_conn, people)
        assert repository.get_pedido(db_conn, pedido_id, **alberto) is None
        assert repository.get_open_pedido(db_conn, **alberto) is None
        assert repository.list_lines(db_conn, pedido_id, **alberto) == []
        assert repository.list_sent_pedidos(db_conn, customer_id=people.customer_a) == []
        assert _writes(db_conn, pedido_id, **alberto) == dict.fromkeys(_WRITES, False)

        assert _submit(db_conn, people, pedido_id) is True
        assert repository.get_pedido(db_conn, pedido_id, **alberto) is not None
        assert len(repository.list_lines(db_conn, pedido_id, **alberto)) == 1
        assert [p.id for p in repository.list_sent_pedidos(db_conn, customer_id=people.customer_a)] == [pedido_id]


class TestFrozenOnceSent:
    @pytest.mark.parametrize(("state", "changed"), [
        ("open", _WRITES),
        ("returned", _WRITES - {"delete_open_pedido"}),
        ("submitted", set()),
        ("attended", set()),
    ])
    def test_what_the_owner_can_change(self, db_conn, people, state, changed):
        pedido_id = _in_state(db_conn, people, state)
        results = _writes(db_conn, pedido_id, customer_id=people.customer_a, user_id=people.ana)
        assert {name for name, done in results.items() if done} == changed


class TestOrderDeletion:
    def test_the_pedido_is_submitted_again_and_can_be_attended(self, db_conn, people):
        pedido_id = _submitted(db_conn, people)
        order_id = _order(db_conn)
        assert repository.attend_pedido(db_conn, pedido_id, production_order_id=order_id, attended_by=people.staff)
        orders_service.delete_order(db_conn, order_id)
        pedido = _get(db_conn, people, pedido_id)
        assert (pedido.status, pedido.production_order_id) == ("submitted", None)
        assert service.pedido_state(pedido.status, pedido.production_order_id) == "submitted"
        assert pedido.attended_by == people.staff and pedido.attended_at is not None
        other = _order(db_conn, "2")
        assert repository.attend_pedido(
            db_conn, pedido_id, production_order_id=other, attended_by=people.staff) is True
