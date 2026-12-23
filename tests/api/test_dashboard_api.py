"""Integration tests for the JSON dashboard API (app/dashboard/api.py).

The contract under test:
- GET /api/dashboard answers any signed-in user, with only the blocks and KPIs
  their permissions open: the others are absent, never null. 401 without a
  token. Every answer carries Cache-Control: no-store.
- "Today" is the Colombia day; plates_by_day groups by when a plate was entered.
- cash_today matches GET /api/cash-summary for today.
- The number of SQL statements does not depend on how much data there is.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

import psycopg
import pytest

from app.auth import repository as auth_repository
from app.declarations import repository as declarations_repository
from app.orders import repository as orders_repository
from app.pricing import repository as pricing_repository
from app.production import repository as production_repository
from app.shared.timezones import BOGOTA_TZ, utc_now
from tests.api._helpers import api_login
from tests.api.test_customer_pedidos_api import _attend, _line, _return, _sent_pedido
from tests.api.test_portal_pedidos_api import people  # noqa: F401
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)
from tests.core.db._helpers import make_row

URL = "/api/dashboard"
BLOCKS = {"kpis", "production", "plates_by_day", "attention", "blanks", "activity"}
KPIS = {"orders_today", "plates_to_deliver", "overdue_deliveries", "cash_today"}


def _today() -> date:
    return datetime.now(BOGOTA_TZ).date()


def _days_ago(days: int) -> date:
    return _today() - timedelta(days=days)


def _get(client) -> dict:
    resp = client.get(URL)
    assert resp.status_code == 200, resp.get_json()
    assert resp.headers["Cache-Control"] == "no-store"
    return resp.get_json()


def _user_id(db_conn, username: str = TEST_USERNAME) -> int:
    user = auth_repository.get_user_by_username(db_conn, username)
    assert user is not None
    return user.id


def _order(
    db_conn, number: str = "4127", *, order_date: date | None = None, delivery_date: date | None = None,
    status: str = "pending", created_by: int | None = None, plates: tuple[dict, ...] = ({},),
) -> int:
    order_date = order_date or _today()
    header = make_row(order_number=number, order_date=order_date, delivery_date=delivery_date)
    order_id = orders_repository.insert_order(db_conn, row=header, customer_id=None, created_by=created_by)
    for plate in plates:
        orders_repository.insert_plate(
            db_conn, order_id=order_id, row=make_row(order_number=number, order_date=order_date, **plate),
            is_possible_duplicate=False,
        )
    db_conn.execute("UPDATE production_orders SET production_status = %s WHERE id = %s", (status, order_id))
    return order_id


def _plates_entered(db_conn, order_id: int, moment: datetime) -> None:
    db_conn.execute("UPDATE plates SET created_at = %s WHERE order_id = %s", (moment, order_id))


def _event(
    db_conn, order_id: int, from_status: str, to_status: str, *, at: datetime | None = None,
    user_id: int | None = None,
) -> None:
    db_conn.execute(
        "INSERT INTO production_order_events (order_id, from_status, to_status, user_id, created_at) "
        "VALUES (%s, %s, %s, %s, %s)",
        (order_id, from_status, to_status, user_id, at or utc_now()),
    )


def _declaration(db_conn, status: str = "pending_review") -> int:
    return declarations_repository.insert_declaration(
        db_conn, acting_as="PROPIETARIO", status=status, submitted_data={"declarant": {"name": "ANA PÉREZ"}},
    )


def _stock(db_conn, category: str, available: int) -> None:
    db_conn.execute(
        "UPDATE inventory_categories SET prepared = %s, consumed = 100 WHERE category = %s",
        (100 + available, category),
    )


def _full_stock(db_conn) -> None:
    for category in ("CARRO PARTICULAR", "MOTO PARTICULAR", "PÚBLICO"):
        _stock(db_conn, category, 500)


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def production(client, clean_db):
    assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
    return client


@pytest.fixture
def user_with(client, db_conn):
    """Sign in a user whose only role holds exactly the given permissions."""

    def sign_in(*permissions: str):
        auth_repository.create_role(
            db_conn, name="custom_role", label="Personalizado", permissions=list(permissions)
        )
        auth_repository.set_user_roles(db_conn, _user_id(db_conn, PUNTO_VENTA_USERNAME), ["custom_role"])
        db_conn.commit()
        assert api_login(client, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD).status_code == 200
        return client

    return sign_in


@pytest.fixture
def something_everywhere(db_conn, people):  # noqa: F811
    """One event of every source and one thing to attend to of every kind."""
    order_id = _order(db_conn, delivery_date=_days_ago(1), status="in_progress", created_by=_user_id(db_conn))
    _event(db_conn, order_id, "pending", "in_progress", user_id=_user_id(db_conn))
    db_conn.execute("UPDATE plates SET is_possible_duplicate = true WHERE order_id = %s", (order_id,))
    _declaration(db_conn)
    _sent_pedido(db_conn, people, [_line("NEW222")])
    pricing_repository.set_price(db_conn, "MOTO PARTICULAR", Decimal(95000), TEST_USERNAME)
    db_conn.commit()


@pytest.mark.usefixtures("something_everywhere")
class TestPermissions:
    def test_an_admin_gets_every_block_and_kpi(self, admin):
        body = _get(admin)
        assert set(body) == BLOCKS
        assert set(body["kpis"]) == KPIS
        assert {item["kind"] for item in body["attention"]} == {
            "overdue_deliveries", "declarations_to_review", "customer_pedidos_to_attend", "possible_duplicates",
            "low_blanks",
        }
        assert {item["href"].rstrip("0123456789") for item in body["activity"]} == {
            "/orders?order=", "/production?order=", "/declarations?declaration=", "/customer-pedidos?pedido=", "/prices",
        }

    def test_customer_pedidos_review_opens_only_the_pedidos_waiting(self, user_with):
        body = _get(user_with("customer_pedidos.review"))
        assert set(body) == {"attention", "activity"}
        assert [item["kind"] for item in body["attention"]] == ["customer_pedidos_to_attend"]
        assert [item["href"].rstrip("0123456789") for item in body["activity"]] == ["/customer-pedidos?pedido="]

    def test_the_production_codes_open_only_production_data(self, user_with):
        body = _get(user_with("production.view", "production.manage", "production.deliver"))
        assert set(body) == {"kpis", "production", "attention", "activity"}
        assert set(body["kpis"]) == {"orders_today", "plates_to_deliver", "overdue_deliveries"}
        assert [item["kind"] for item in body["attention"]] == ["overdue_deliveries"]
        assert [item["text"] for item in body["activity"]] == ["pasó el pedido 4127 a En realización"]

    def test_the_seeded_production_role_also_gets_what_records_view_opens(self, production):
        body = _get(production)
        assert set(body) == {"kpis", "production", "plates_by_day", "attention", "activity"}
        assert set(body["kpis"]) == {"orders_today", "plates_to_deliver", "overdue_deliveries"}
        assert [item["kind"] for item in body["attention"]] == ["overdue_deliveries"]
        assert {item["text"] for item in body["activity"]} == {
            "pasó el pedido 4127 a En realización", "guardó el pedido 4127",
        }

    def test_cash_summary_only_gets_only_todays_cash(self, user_with):
        body = _get(user_with("cash_summary.view"))
        assert body == {"kpis": {"cash_today": {"total": 0, "orders": 1}}}

    def test_inventory_only_gets_the_stock_and_its_attention_items(self, user_with):
        body = _get(user_with("inventory.manage"))
        assert set(body) == {"blanks", "attention"}
        assert {item["kind"] for item in body["attention"]} == {"low_blanks"}

    def test_a_user_with_no_matching_permission_gets_an_empty_object(self, user_with):
        assert _get(user_with("orders.capture")) == {}

    def test_no_token_is_401(self, client):
        resp = client.get(URL)
        assert resp.status_code == 401
        assert resp.content_type == "application/json"
        assert resp.headers["Cache-Control"] == "no-store"
        assert resp.get_json()["error"]["code"] == "not_authenticated"


class TestOrderKpis:
    def test_orders_today_and_the_difference_with_yesterday(self, admin, db_conn):
        _order(db_conn, "1")
        _order(db_conn, "2", plates=())
        _order(db_conn, "3", plates=({"is_voided": True},))
        for number in ("4", "5", "6"):
            _order(db_conn, number, order_date=_days_ago(1))
        _order(db_conn, "7", order_date=_days_ago(2))
        db_conn.commit()
        assert _get(admin)["kpis"]["orders_today"] == {"count": 2, "difference": -1}

    def test_plates_to_deliver_add_up_the_live_quantities_of_undelivered_orders(self, admin, db_conn):
        _order(db_conn, "1", plates=({"quantity": 3}, {"quantity": 5, "is_voided": True}))
        _order(db_conn, "2", status="ready", plates=({"quantity": 2}, {"quantity": 7, "is_plate_annulled": True}))
        _order(db_conn, "3", plates=({"quantity": 4, "is_plate_annulled": True},))
        _order(db_conn, "4", status="delivered", plates=({"quantity": 9},))
        db_conn.commit()
        assert _get(admin)["kpis"]["plates_to_deliver"] == {"plates": 5, "orders": 2}

    def test_overdue_counts_only_undelivered_orders_dated_before_today(self, admin, db_conn):
        _order(db_conn, "late", delivery_date=_days_ago(1))
        _order(db_conn, "today", delivery_date=_today())
        _order(db_conn, "undated")
        _order(db_conn, "delivered", delivery_date=_days_ago(1), status="delivered")
        _order(db_conn, "voided", delivery_date=_days_ago(1), plates=({"is_voided": True},))
        db_conn.commit()
        body = _get(admin)
        assert body["kpis"]["overdue_deliveries"] == {"count": 1}
        assert body["attention"][0] == {
            "kind": "overdue_deliveries", "count": 1, "href": "/production?overdue=true",
            "category": None, "available": None,
        }


class TestProduction:
    def test_counts_each_column_and_only_todays_deliveries(self, admin, db_conn):
        midnight = datetime.combine(_today(), time.min, tzinfo=BOGOTA_TZ).astimezone(UTC).replace(tzinfo=None)
        for number, status in (("1", "pending"), ("2", "pending"), ("3", "in_progress"), ("4", "ready")):
            _order(db_conn, number, status=status)
        _event(db_conn, _order(db_conn, "5", status="delivered"), "ready", "delivered", at=midnight)
        _event(
            db_conn, _order(db_conn, "6", status="delivered"), "ready", "delivered",
            at=midnight - timedelta(seconds=1),
        )
        _order(db_conn, "7", plates=({"is_voided": True},))
        db_conn.commit()
        assert _get(admin)["production"] == {"pending": 2, "in_progress": 1, "ready": 1, "delivered_today": 1}


class TestPlatesByDay:
    def test_fourteen_consecutive_days_ending_today_zeros_included(self, admin):
        days = _get(admin)["plates_by_day"]
        assert days == [{"date": _days_ago(13 - n).isoformat(), "count": 0} for n in range(14)]

    def test_groups_live_quantities_by_the_colombia_day_they_were_entered(self, admin, db_conn):
        # 03:00 UTC is 22:00 of the day before in Colombia; 05:00 is midnight.
        entered = datetime.combine(_days_ago(3), time(3))
        night = _order(db_conn, "1", order_date=_days_ago(40), plates=(
            {"quantity": 4}, {"quantity": 2}, {"quantity": 8, "is_voided": True},
            {"quantity": 16, "is_plate_annulled": True},
        ))
        _plates_entered(db_conn, night, entered)
        _plates_entered(db_conn, _order(db_conn, "2", plates=({"quantity": 5},)), entered + timedelta(hours=2))
        _plates_entered(db_conn, _order(db_conn, "3"), datetime.combine(_days_ago(13), time(4, 59)))
        db_conn.commit()
        counts = {day["date"]: day["count"] for day in _get(admin)["plates_by_day"]}
        assert counts.pop(_days_ago(4).isoformat()) == 6
        assert counts.pop(_days_ago(3).isoformat()) == 5
        assert set(counts.values()) == {0}


class TestCashToday:
    def test_equals_the_cash_summary_of_today(self, admin, db_conn):
        _order(db_conn, "1", plates=(
            {"unit_price": Decimal("95000.50"), "quantity": 2}, {"unit_price": None},
            {"unit_price": Decimal(1000), "is_voided": True},
        ))
        _order(db_conn, "2", plates=({"unit_price": None},))
        _order(db_conn, "3", plates=({"unit_price": Decimal(7000), "is_plate_annulled": True},))
        _order(db_conn, "4", plates=({"unit_price": Decimal(7000), "is_voided": True},))
        _order(db_conn, "5", order_date=_days_ago(1), plates=({"unit_price": Decimal(7000)},))
        db_conn.commit()
        cash = _get(admin)["kpis"]["cash_today"]
        assert cash == {"total": 190001, "orders": 2}
        assert cash["total"] == admin.get("/api/cash-summary").get_json()["total"]


class TestAttentionAndBlanks:
    def test_nothing_to_attend_to_is_an_empty_list(self, admin, db_conn):
        _full_stock(db_conn)
        _declaration(db_conn, status="approved")
        db_conn.commit()
        assert _get(admin)["attention"] == []

    def test_declarations_and_duplicates_are_counted_and_linked(self, admin, db_conn):
        _full_stock(db_conn)
        _declaration(db_conn)
        _declaration(db_conn)
        order_id = _order(db_conn)
        db_conn.execute("UPDATE plates SET is_possible_duplicate = true WHERE order_id = %s", (order_id,))
        db_conn.commit()
        unset = {"category": None, "available": None}
        assert _get(admin)["attention"] == [
            {"kind": "declarations_to_review", "count": 2, "href": "/declarations", **unset},
            {"kind": "possible_duplicates", "count": 1, "href": "/orders/duplicates", **unset},
        ]

    def test_only_the_customer_pedidos_waiting_are_counted(self, admin, db_conn, people):  # noqa: F811
        _full_stock(db_conn)
        waiting, returned, attended, second = (
            _sent_pedido(db_conn, people, [_line("NEW222")]) for _ in range(4)
        )
        assert _return(admin, returned, status="returned", return_note="Corrige la placa").status_code == 200
        assert _attend(admin, attended).status_code == 201
        body = _get(admin)
        assert body["attention"] == [{
            "kind": "customer_pedidos_to_attend", "count": 2, "href": "/customer-pedidos",
            "category": None, "available": None,
        }]
        sent = {item["href"]: item for item in body["activity"] if item["href"].startswith("/customer-pedidos")}
        assert set(sent) == {f"/customer-pedidos?pedido={waiting}", f"/customer-pedidos?pedido={second}"}
        number = admin.get(f"/api/customer-pedidos/{waiting}").get_json()["number"]
        item = sent[f"/customer-pedidos?pedido={waiting}"]
        assert (item["actor"], item["text"]) == (None, f"Pedido de cliente {number} recibido")
        assert datetime.fromisoformat(item["at"]).utcoffset() == timedelta(0)

    def test_a_category_is_low_only_strictly_under_its_threshold(self, admin, db_conn):
        _stock(db_conn, "CARRO PARTICULAR", 50)
        _stock(db_conn, "MOTO PARTICULAR", 49)
        _stock(db_conn, "PÚBLICO", -3)
        db_conn.commit()
        body = _get(admin)
        assert body["blanks"] == [
            {"category": "CARRO PARTICULAR", "available": 50, "threshold": 50},
            {"category": "MOTO PARTICULAR", "available": 49, "threshold": 50},
            {"category": "PÚBLICO", "available": -3, "threshold": 50},
        ]
        low = {"kind": "low_blanks", "count": None, "href": "/inventory"}
        assert body["attention"] == [
            {**low, "category": "MOTO PARTICULAR", "available": 49},
            {**low, "category": "PÚBLICO", "available": -3},
        ]


class TestActivity:
    def test_every_source_with_and_without_an_actor(self, admin, db_conn):
        user_id = _user_id(db_conn)
        db_conn.execute("SET LOCAL TIME ZONE 'UTC'")
        known = _order(db_conn, "4127", status="ready", created_by=user_id)
        unknown = _order(db_conn, "4128", status="in_progress")
        _event(db_conn, known, "in_progress", "ready", user_id=user_id)
        _event(db_conn, unknown, "pending", "in_progress")
        _event(db_conn, known, "ready", "in_progress", user_id=user_id)
        _event(db_conn, unknown, "ready", "in_progress")
        declaration_id = _declaration(db_conn)
        pricing_repository.set_price(db_conn, "MOTO PARTICULAR", Decimal(95000), TEST_USERNAME)
        pricing_repository.set_price(db_conn, "REMOLQUE", Decimal(95000), None)
        db_conn.commit()

        items = _get(admin)["activity"]

        assert {(item["actor"], item["text"], item["href"]) for item in items} == {
            (TEST_USERNAME, "guardó el pedido 4127", f"/orders?order={known}"),
            (None, "Pedido 4128 guardado", f"/orders?order={unknown}"),
            (TEST_USERNAME, "pasó el pedido 4127 a Lista para entregar", f"/production?order={known}"),
            (None, "Pedido 4128 pasó a En realización", f"/production?order={unknown}"),
            (TEST_USERNAME, "devolvió el pedido 4127 a En realización", f"/production?order={known}"),
            (None, "Pedido 4128 volvió a En realización", f"/production?order={unknown}"),
            (None, f"Declaración #{declaration_id} recibida", f"/declarations?declaration={declaration_id}"),
            (TEST_USERNAME, "cambió el precio de MOTO PARTICULAR", "/prices"),
            (None, "Precio de REMOLQUE cambiado", "/prices"),
        }
        assert all(datetime.fromisoformat(item["at"]).utcoffset() == timedelta(0) for item in items)

    def test_keeps_the_ten_newest_of_all_the_sources_newest_first(self, admin, db_conn):
        start = datetime(2026, 11, 26, 12)
        for n in range(12):
            order_id = _order(db_conn, str(n))
            db_conn.execute(
                "UPDATE production_orders SET created_at = %s WHERE id = %s", (start + timedelta(hours=2 * n), order_id)
            )
            _event(db_conn, order_id, "pending", "in_progress", at=start + timedelta(hours=2 * n + 1))
        undated = _order(db_conn, "undated")
        db_conn.execute("UPDATE production_orders SET created_at = NULL WHERE id = %s", (undated,))
        db_conn.commit()
        items = _get(admin)["activity"]
        assert [item["text"] for item in items] == [
            text for n in range(11, 6, -1)
            for text in (f"Pedido {n} pasó a En realización", f"Pedido {n} guardado")
        ]
        assert [item["at"] for item in items] == sorted((item["at"] for item in items), reverse=True)


class TestQueryCount:
    def test_is_constant_as_the_data_grows_and_at_most_twenty_one(self, admin, db_conn, monkeypatch):
        statements: list[str] = []
        execute = psycopg.Cursor.execute

        def counting(self, query, *args, **kwargs):
            # The savepoints belong to the clean_db fixture, not to the app.
            if "SAVEPOINT" not in str(query):
                statements.append(str(query))
            return execute(self, query, *args, **kwargs)

        def measure() -> int:
            with monkeypatch.context() as patch:
                patch.setattr(psycopg.Cursor, "execute", counting)
                statements.clear()
                _get(admin)
                return len(statements)

        def add_orders(count: int) -> None:
            for n in range(count):
                order_id = _order(db_conn, f"{count}-{n}", delivery_date=_days_ago(1), created_by=_user_id(db_conn))
                assert production_repository.set_production_status(
                    db_conn, order_id, from_status="pending", to_status="in_progress", user_id=None,
                )
            db_conn.commit()

        add_orders(1)
        with_one = measure()
        add_orders(49)
        with_fifty = measure()
        assert with_one == with_fifty
        assert 0 < with_one <= 21
