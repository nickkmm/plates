from __future__ import annotations

from datetime import date

import pytest

from app.orders import cutover
from app.orders import repository as orders_repository
from tests.core.db._helpers import _insert_order


def _stored_order(conn, order_number: str) -> None:
    _insert_order(conn, order_number=order_number, order_date=date(2026, 1, 1), requested_by="ANA")
    conn.commit()


@pytest.mark.parametrize(("values", "expected"), [
    ([], (0, "")),
    (["598", "NT 895", "77"], (895, "NT 895")),
    (["1001-1002"], (1002, "1001-1002")),
    (["900123456", "12"], (12, "12")),
    (["SIN NUMERO"], (0, "")),
])
def test_the_highest_number_reads_every_run_of_digits(values, expected):
    assert cutover.highest_order_number(values) == expected


class TestLastNumber:
    def test_creates_the_counter_once(self, db_conn, capsys):
        assert cutover.main(["--last-number", "3900"]) == 0
        assert "the next order gets 3901" in capsys.readouterr().out
        assert cutover.main(["--last-number", "4000"]) == 1
        assert "already exists" in capsys.readouterr().err
        assert orders_repository.last_order_number(db_conn) == 3900

    def test_refuses_a_number_below_a_stored_one(self, db_conn, capsys):
        _stored_order(db_conn, "NT 895")
        assert cutover.main(["--last-number", "894"]) == 1
        assert "'NT 895'" in capsys.readouterr().err
        assert orders_repository.last_order_number(db_conn) is None
        assert cutover.main(["--last-number", "895"]) == 0

    @pytest.mark.parametrize("number", ["0", "-5", "999999"])
    def test_refuses_a_number_out_of_range(self, db_conn, number):
        assert cutover.main([f"--last-number={number}"]) == 1
        assert orders_repository.last_order_number(db_conn) is None


class TestAdvanceTo:
    @pytest.fixture
    def counter(self, db_conn):
        assert orders_repository.create_order_number_counter(db_conn, 3900)
        db_conn.commit()

    def test_moves_forward(self, db_conn, counter):
        assert cutover.main(["--advance-to", "3950"]) == 0
        assert orders_repository.last_order_number(db_conn) == 3950

    @pytest.mark.parametrize("number", ["3900", "3899"])
    def test_never_moves_back(self, db_conn, counter, capsys, number):
        assert cutover.main(["--advance-to", number]) == 1
        assert "only moves forward" in capsys.readouterr().err
        assert orders_repository.last_order_number(db_conn) == 3900

    def test_refuses_with_the_flag_on(self, db_conn, counter, monkeypatch, capsys):
        monkeypatch.setenv("SIIGO_TRANSFERS_ENABLED", "1")
        assert cutover.main(["--advance-to", "3950"]) == 1
        assert "SIIGO_TRANSFERS_ENABLED" in capsys.readouterr().err
        assert orders_repository.last_order_number(db_conn) == 3900

    def test_refuses_a_number_below_a_stored_one(self, db_conn, counter):
        _stored_order(db_conn, "3980")
        assert cutover.main(["--advance-to", "3950"]) == 1
        assert orders_repository.last_order_number(db_conn) == 3900

    def test_refuses_without_a_counter(self, db_conn, capsys):
        assert cutover.main(["--advance-to", "3950"]) == 1
        assert "--last-number" in capsys.readouterr().err


@pytest.mark.parametrize("arguments", [[], ["--last-number", "1", "--advance-to", "2"], ["--last-number", "x"]])
def test_takes_exactly_one_numeric_option(arguments):
    with pytest.raises(SystemExit):
        cutover.main(arguments)
