"""Integration tests for app/orders/routes/ingest.py -- POST /ingest (order
header + plate-line capture): duplicate-plate and duplicate-order-number
warnings, the required payment_method field, customer capture/
autocomplete, per-line reason/vehicle_brand/unit_price persistence, and
the sticky-header round trip when a submission bounces back with an
error.

Needs both an authenticated client and a real Postgres connection
(`db_conn`/`clean_db`) -- see tests/web/test_review.py's module
docstring for the full separate-connection-per-checkout caveat."""

from __future__ import annotations

import logging
from datetime import date
from decimal import Decimal

import pytest
from psycopg.rows import tuple_row

from app.customers import repository as customers_repository
from app.declarations import repository as declarations_repository
from app.declarations import service as decl
from app.orders import repository as orders_repository
from app.pricing import repository as pricing_repository
from app.production import repository as production_repository
from app.shared import db
from tests.core.test_declarations import (
    TODAY,
    _card,
    _fabricate,
    _gcard,
    _gestor_input,
    _input,
    _reviewer_id,
)
from tests.web._helpers import _insert_order, make_row

# Every POST /ingest that should get past the customer-document check sends
# these (the route refuses an order without the customer's document type and
# number).
_DOC = {"customer_document_type": "CÉDULA", "customer_document_number": "1000000001"}


class TestIngestPostRoute:
    def test_valid_single_plate_submission_inserts_and_shows_summary(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3000", "order_date": "2026-01-01",
            "requested_by": "PEDRO",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["AAA111"], "plate_to": [""], "quantity": ["1"],
            "city": ["BOGOTA"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT order_number, requested_by FROM production_orders")
            assert cur.fetchall() == [("3000", "PEDRO")]
            cur.execute("SELECT plate_number, plate_type, quantity, city FROM plates")
            assert cur.fetchall() == [("AAA111", "CARRO PARTICULAR", 1, "BOGOTA")]

    def test_successful_submission_is_logged(self, authenticated_client, clean_db, caplog):
        with caplog.at_level(logging.INFO):
            authenticated_client.post("/ingest", data={
                **_DOC,
                "payment_method": "OTROS",
                "order_number": "3001", "order_date": "2026-01-01",
                "requested_by": "PEDRO",
                "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
                "plate_number": ["AAA112"], "plate_to": [""], "quantity": ["1"],
                "city": ["BOGOTA"],
            })
        assert any(
            r.message == "order created: user=testuser order_number=3001 plates=1"
            for r in caplog.records
        )

    def test_two_lines_in_one_order_keep_their_own_cities(self, authenticated_client, clean_db):
        """The regression test for the original bug: city is per plate, so two
        lines of one order must NOT collapse onto the first line's city."""
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3010", "order_date": "2026-01-01",
            "requested_by": "PEDRO",
            "line_type": ["placa", "placa"],
            "plate_type": ["CARRO PARTICULAR", "CARRO PARTICULAR"],
            "plate_number": ["AAA111", "BBB222"], "plate_to": ["", ""],
            "quantity": ["1", "1"],
            "city": ["CALI", "PASTO"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders")
            assert cur.fetchone() == (1,)  # still ONE order
            cur.execute("SELECT plate_number, city FROM plates ORDER BY id")
            assert cur.fetchall() == [("AAA111", "CALI"), ("BBB222", "PASTO")]

    def test_city_is_saved_per_line_including_colombia_for_nationwide_types(
        self, authenticated_client, clean_db
    ):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3011", "order_date": "2026-01-01",
            "requested_by": "PEDRO",
            "line_type": ["placa", "placa"],
            "plate_type": ["MOTO PARTICULAR", "CARRO PARTICULAR"],
            "plate_number": ["ABC12D", "BBB222"], "plate_to": ["", ""],
            "quantity": ["1", "1"],
            "city": ["COLOMBIA", "BOGOTA"],
        })
        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT plate_number, city FROM plates ORDER BY id")
            assert cur.fetchall() == [("ABC12D", "COLOMBIA"), ("BBB222", "BOGOTA")]

    @pytest.mark.parametrize("plate_type", ["MOTO PARTICULAR", "CARRO PARTICULAR", "REMOLQUE"])
    @pytest.mark.parametrize("line_type", ["placa", "rango", "reposicion", "placa_anulada", "muestra"])
    def test_a_blank_city_is_rejected_on_every_line_type_and_nothing_is_saved(
        self, authenticated_client, clean_db, plate_type, line_type
    ):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3013", "order_date": "2026-01-01", "requested_by": "PEDRO",
            "line_type": [line_type], "plate_type": [plate_type],
            "plate_number": ["AAA111"], "plate_to": ["AAA112"], "quantity": ["1"],
            "city": [""],
        })
        assert resp.status_code == 200
        assert "Línea 1: elige la ciudad" in resp.get_data(as_text=True)
        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '3013'")
            assert cur.fetchone()[0] == 0

    def test_the_error_names_the_line_that_has_no_city(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3014", "order_date": "2026-01-01", "requested_by": "PEDRO",
            "line_type": ["placa", "placa"], "plate_type": ["CARRO PARTICULAR", "CARRO PARTICULAR"],
            "plate_number": ["AAA111", "AAA112"], "plate_to": ["", ""], "quantity": ["1", "1"],
            "city": ["CALI", "  "],
        })
        assert "Línea 2: elige la ciudad" in resp.get_data(as_text=True)

    def test_a_voided_order_line_does_not_need_a_city(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3015", "order_date": "2026-01-01", "requested_by": "PEDRO",
            "line_type": ["anulada_orden"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["0"], "city": [""],
        })
        assert b"Registrado" in resp.data

    def test_a_post_that_omits_the_city_field_entirely_is_rejected(
        self, authenticated_client, clean_db
    ):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3012", "order_date": "2026-01-01",
            "requested_by": "PEDRO",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["AAA111"], "plate_to": [""], "quantity": ["1"],
        })
        assert "Línea 1: elige la ciudad" in resp.get_data(as_text=True)
        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM plates")
            assert cur.fetchone()[0] == 0

    def test_the_form_marks_every_city_input_as_required(self, authenticated_client, clean_db):
        html = authenticated_client.get("/ingest").get_data(as_text=True)
        assert 'name="city" list="cities" required' in html
        assert "function prefillCity" in html

    def test_rango_line_type_inserts_desde_hasta(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3001", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["rango"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["AAA100"], "plate_to": ["AAA105"], "quantity": ["6"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT plate_number, plate_to FROM plates")
            assert cur.fetchall() == [("AAA100", "AAA105")]

    def test_no_plate_lines_shows_error_and_inserts_nothing(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3002", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": [], "plate_type": [], "plate_number": [], "plate_to": [], "quantity": [],
        })
        assert resp.status_code == 200
        assert b"Agrega al menos una placa" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders")
            assert cur.fetchone()[0] == 0

    def test_requested_by_with_digits_is_rejected(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3003", "order_date": "2026-01-01",
            "requested_by": "PEDRO123", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"Revisa ese campo" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders")
            assert cur.fetchone()[0] == 0

    def test_future_order_date_is_rejected(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3004", "order_date": "2999-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"futura" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders")
            assert cur.fetchone()[0] == 0

    def test_rango_missing_hasta_is_rejected(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3005", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["rango"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["AAA100"], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"desde" in resp.data and b"hasta" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders")
            assert cur.fetchone()[0] == 0

    def test_reposicion_line_type_flags_batch_replacement_with_no_plate_number(
        self, authenticated_client, clean_db
    ):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3006", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["reposicion"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["50"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute(
                "SELECT plate_number, plate_to, is_batch_replacement, is_voided FROM plates"
            )
            assert cur.fetchall() == [(None, None, True, False)]

    def test_anulada_orden_line_type_flags_voided_with_no_plate_number(
        self, authenticated_client, clean_db
    ):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3007", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["anulada_orden"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute(
                "SELECT plate_number, plate_to, is_batch_replacement, is_voided FROM plates"
            )
            assert cur.fetchall() == [(None, None, False, True)]

    def test_muestra_line_type_defaults_plate_number_when_blank(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3008", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["muestra"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT plate_number, plate_to FROM plates")
            assert cur.fetchall() == [("MUESTRA", None)]

    def test_placa_anulada_line_type_flags_plate_annulled_and_validates_format(
        self, authenticated_client, clean_db
    ):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3009", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa_anulada"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["AAA200"], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT plate_number, plate_to, is_plate_annulled FROM plates")
            assert cur.fetchall() == [("AAA200", None, True)]

    def test_placa_anulada_with_blank_plate_number_skips_validation(self, authenticated_client, clean_db):
        """placa_anulada records a lost blank as waste -- the specific plate
        identifier is sometimes simply unknown, so (unlike 'rango') a blank
        plate_number here is valid and skips validate_plate() entirely."""
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3012", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa_anulada"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT plate_number, is_plate_annulled FROM plates")
            assert cur.fetchall() == [(None, True)]

    def test_placa_line_type_with_blank_plate_number_skips_validation(self, authenticated_client, clean_db):
        """The 'placa' (single) branch only calls validate_plate() when a
        plate_number was actually given -- an intentionally blank plate is
        valid (e.g. a line whose plate is genuinely unknown yet)."""
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3010", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT plate_number FROM plates")
            assert cur.fetchall() == [(None,)]

    def test_line_with_blank_plate_type_is_skipped_entirely(self, authenticated_client, clean_db):
        """A row with no plate_type selected (e.g. a leftover empty line in
        the form) is dropped before validation/insert -- only the other,
        properly-filled line in the same submission gets inserted."""
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "3011", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": ["BOGOTA", "BOGOTA"],
            "line_type": ["placa", "placa"], "plate_type": ["", "CARRO PARTICULAR"],
            "plate_number": ["", "AAA300"], "plate_to": ["", ""], "quantity": ["1", "1"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT plate_number FROM plates")
            assert cur.fetchall() == [("AAA300",)]  # only the filled-in line landed



class TestIngestDuplicateWarning:
    def test_plate_already_in_db_blocks_save_and_shows_warning_with_link(
        self, authenticated_client, clean_db
    ):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "4000", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["DUP001"], "plate_to": [""], "quantity": ["1"],
        })
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "4001", "order_date": "2026-01-02",
            "requested_by": "MARIA", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["DUP001"], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"ya existen" in resp.data
        assert b"4000" in resp.data  # points to the order where it already exists
        assert b'value="MARIA"' in resp.data  # typed header data preserved

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '4001'")
            assert cur.fetchone()[0] == 0  # second order was NOT saved

    def test_confirm_duplicate_forces_the_save_through(self, authenticated_client, clean_db):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "4002", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["DUP002"], "plate_to": [""], "quantity": ["1"],
        })
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "4003", "order_date": "2026-01-02",
            "requested_by": "MARIA", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["DUP002"], "plate_to": [""], "quantity": ["1"],
            "confirm_duplicate": "1",
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute(
                "SELECT is_possible_duplicate FROM plates p "
                "JOIN production_orders o ON o.id = p.order_id WHERE o.order_number = '4003'"
            )
            assert cur.fetchall() == [(True,)]  # saved, and still flagged for the review queue

    def test_plate_repeated_within_the_same_submission_blocks_save(
        self, authenticated_client, clean_db
    ):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "4004", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": ["BOGOTA", "BOGOTA"],
            "line_type": ["placa", "placa"], "plate_type": ["CARRO PARTICULAR", "CARRO PARTICULAR"],
            "plate_number": ["DUP003", "DUP003"], "plate_to": ["", ""], "quantity": ["1", "1"],
        })
        assert resp.status_code == 200
        assert b"ya existen" in resp.data
        assert "mismo envío".encode() in resp.data  # no prior order to link to, just a same-batch repeat

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '4004'")
            assert cur.fetchone()[0] == 0



class TestIngestOrderDuplicateWarning:
    """The order-number collision check (orders_repository.find_orders_by_number) runs
    BEFORE the plate-number dup check in ingest_post -- a reposición
    placeholder order has plate_number=NULL, so it would otherwise sail
    straight through the plate check and silently create a second
    production_orders row under the same order_number (see
    app.orders.service.replace_order's docstring for the real WCY449/pedido
    1030 case)."""

    def test_colliding_order_number_blocks_save_and_shows_warning(
        self, authenticated_client, clean_db
    ):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5000", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["reposicion"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["50"],
        })
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5000", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["WCY449"], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"ya existe" in resp.data
        assert b'value="PEDRO"' in resp.data  # typed header data preserved

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '5000'")
            assert cur.fetchone()[0] == 1  # still just the original placeholder order
            cur.execute(
                "SELECT count(*) FROM plates p JOIN production_orders o ON o.id = p.order_id "
                "WHERE o.order_number = '5000'"
            )
            assert cur.fetchone()[0] == 1  # the new plate line was NOT saved

    def test_confirm_order_duplicate_saves_as_a_genuinely_new_second_order(
        self, authenticated_client, clean_db
    ):
        """Today's (bad, but explicitly chosen) behavior, fully preserved:
        confirming creates a SECOND production_orders row sharing the number."""
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5001", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["reposicion"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["50"],
        })
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5001", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["WCY450"], "plate_to": [""], "quantity": ["1"],
            "confirm_order_duplicate": "1",
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '5001'")
            assert cur.fetchone()[0] == 2  # two orders now share this number
            cur.execute(
                "SELECT count(*) FROM plates p JOIN production_orders o ON o.id = p.order_id "
                "WHERE o.order_number = '5001'"
            )
            assert cur.fetchone()[0] == 2  # both the old reposición row and the new plate exist

    def test_replace_order_fuses_a_single_existing_order_into_one(
        self, authenticated_client, clean_db
    ):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5002", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["reposicion"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": [""], "plate_to": [""], "quantity": ["50"],
        })
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5002", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["WCY451"], "plate_to": [""], "quantity": ["1"],
            "replace_order": "1",
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '5002'")
            assert cur.fetchone()[0] == 1  # exactly one order, not two
            cur.execute(
                "SELECT p.plate_number FROM plates p JOIN production_orders o ON o.id = p.order_id "
                "WHERE o.order_number = '5002'"
            )
            assert cur.fetchall() == [("WCY451",)]  # only the newly submitted plate remains

    def test_replace_order_fuses_two_pre_existing_colliding_orders_into_one(
        self, authenticated_client, db_conn
    ):
        """Proves the fuse behavior when the collision is already 2 orders
        deep (order_number has no unique constraint, so this really happens
        -- see WCY449/pedido 1030)."""
        first_id = _insert_order(db_conn, order_number="5003", order_date=date(2026, 1, 1),
                                    requested_by="PEDRO")
        orders_repository.insert_plate(db_conn, order_id=first_id,
                         row=make_row(order_number="5003", plate_type="CARRO PARTICULAR",
                                      is_batch_replacement=True, quantity=30),
                         is_possible_duplicate=False)
        second_id = _insert_order(db_conn, order_number="5003", order_date=date(2026, 1, 2),
                                     requested_by="PEDRO")
        orders_repository.insert_plate(db_conn, order_id=second_id,
                         row=make_row(order_number="5003", plate_type="CARRO PARTICULAR",
                                      plate_number="OLD999"),
                         is_possible_duplicate=False)
        db_conn.commit()

        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5003", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": ["BOGOTA", "BOGOTA"],
            "line_type": ["placa", "placa"],
            "plate_type": ["CARRO PARTICULAR", "CARRO PARTICULAR"],
            "plate_number": ["NEW100", "NEW101"], "plate_to": ["", ""], "quantity": ["1", "1"],
            "replace_order": "1",
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data

        with db_conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '5003'")
            assert cur.fetchone()[0] == 1  # both pre-existing orders fused into one
            cur.execute(
                "SELECT p.plate_number FROM plates p JOIN production_orders o ON o.id = p.order_id "
                "WHERE o.order_number = '5003' ORDER BY p.plate_number"
            )
            assert cur.fetchall() == [("NEW100",), ("NEW101",)]
            cur.execute("SELECT count(*) FROM plates WHERE plate_number = 'OLD999'")
            assert cur.fetchone()[0] == 0  # the old plate from the second fused order is gone too

    def test_replace_order_refuses_an_order_delivered_with_a_signature(self, authenticated_client, db_conn):
        """The guard runs before anything is deleted and the whole request
        rolls back: no new customer, the old order and plate still there,
        and the form comes back as typed."""
        old_id = _insert_order(db_conn, order_number="5005", order_date=date(2026, 1, 1),
                                  requested_by="PEDRO")
        orders_repository.insert_plate(db_conn, order_id=old_id,
                         row=make_row(order_number="5005", plate_type="CARRO PARTICULAR",
                                      plate_number="OLD500"),
                         is_possible_duplicate=False)
        production_repository.insert_delivery(
            db_conn, old_id, received_by_name="ANA", received_by_document=None,
            signature_key="firma.png", user_id=None,
        )
        db_conn.commit()

        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5005", "order_date": "2026-01-01",
            "requested_by": "CLIENTE NUEVO SAS", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["NEW500"], "plate_to": [""], "quantity": ["1"],
            "replace_order": "1",
        })
        assert resp.status_code == 200
        html = resp.data.decode()
        assert "Este pedido ya se entregó con firma; no se puede eliminar." in html
        assert "Error:" not in html
        assert "Registrado" not in html
        assert "NEW500" in html and "CLIENTE NUEVO SAS" in html  # the form is kept

        with db_conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT id FROM production_orders WHERE order_number = '5005'")
            assert cur.fetchall() == [(old_id,)]
            cur.execute("SELECT plate_number FROM plates WHERE order_id = %s", (old_id,))
            assert cur.fetchall() == [("OLD500",)]
            cur.execute("SELECT count(*) FROM plates WHERE plate_number = 'NEW500'")
            assert cur.fetchone()[0] == 0
            cur.execute("SELECT count(*) FROM customers WHERE name ILIKE 'CLIENTE NUEVO%'")
            assert cur.fetchone()[0] == 0

    def test_no_collision_path_is_completely_unaffected(self, authenticated_client, clean_db):
        """Regression coverage: an ordinary, no-collision /ingest submission
        must save immediately, with no order-duplicate warning at all."""
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "5004", "order_date": "2026-01-01",
            "requested_by": "PEDRO", "city": "BOGOTA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["FRE599"], "plate_to": [""], "quantity": ["1"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data
        assert b"ya existe" not in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '5004'")
            assert cur.fetchone()[0] == 1
            cur.execute("SELECT plate_number FROM plates WHERE order_id = ("
                        "SELECT id FROM production_orders WHERE order_number = '5004')")
            assert cur.fetchall() == [("FRE599",)]



class TestIngestPaymentMethodRequired:
    def test_blank_payment_method_is_rejected_and_saves_nothing(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "order_number": "6500", "order_date": "2026-01-01", "requested_by": "PEDRO",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["PAY100"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
        })
        assert resp.status_code == 200
        assert b"Elige una forma de pago." in resp.data

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '6500'")
            assert cur.fetchone()[0] == 0

    def test_otros_is_accepted_for_genuinely_unknown_cases(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "OTROS",
            "order_number": "6501", "order_date": "2026-01-01", "requested_by": "PEDRO",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["PAY101"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
        })
        assert resp.status_code == 200
        assert b"Registrado" in resp.data



class TestIngestCustomerCapture:
    def test_new_customer_attributes_are_persisted(self, authenticated_client, clean_db):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "EFECTIVO",
            "order_number": "6600", "order_date": "2026-01-01", "requested_by": "CLIENTE UNO",
            "customer_type": "CLIENTE", "customer_document_type": "CÉDULA",
            "customer_document_number": "999", "customer_document_relation": "DUEÑO",
            "customer_phone": "3001112222", "customer_email": "uno@x.com",
            "customer_address": "CALLE 10 # 20-30", "customer_neighborhood": "CENTRO",
            "customer_municipality": "CALI",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["CUS100"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
        })
        with db.get_conn() as conn:
            customer = customers_repository.get_customer_by_name(conn, "CLIENTE UNO")
        assert customer is not None
        assert customer.type == "CLIENTE"
        assert customer.document_type == "CÉDULA"
        assert customer.document_number == "999"
        assert customer.document_relation == "DUEÑO"
        assert customer.phone == "3001112222"
        assert customer.email == "uno@x.com"
        assert customer.address == "CALLE 10 # 20-30"
        assert customer.neighborhood == "CENTRO"
        assert customer.municipality == "CALI"

    def test_gestor_is_saved_with_person_fields_but_no_document_relation(
        self, authenticated_client, clean_db
    ):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "EFECTIVO",
            "order_number": "6604", "order_date": "2026-01-01", "requested_by": "GESTOR UNO",
            "customer_type": "GESTOR", "customer_document_type": "CÉDULA DE EXTRANJERÍA",
            "customer_document_number": "E123", "customer_document_relation": "DUEÑO",
            "customer_address": "AV 3", "customer_neighborhood": "NORTE",
            "customer_municipality": "PALMIRA",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["CUS104"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
        })
        with db.get_conn() as conn:
            customer = customers_repository.get_customer_by_name(conn, "GESTOR UNO")
        assert customer is not None
        assert customer.type == "GESTOR"
        assert customer.document_type == "CÉDULA DE EXTRANJERÍA"
        assert customer.document_relation is None
        assert (customer.address, customer.neighborhood, customer.municipality) == (
            "AV 3", "NORTE", "PALMIRA",
        )

    def test_document_relation_is_forced_null_unless_cliente(self, authenticated_client, clean_db):
        """Server-side enforcement: even if a raw POST carries a
        document_relation, it must never be stored unless the customer type
        is genuinely CLIENTE -- the HTML disables the field for anything
        else, but the server never trusts that alone."""
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "EFECTIVO",
            "order_number": "6601", "order_date": "2026-01-01", "requested_by": "CLIENTE DOS",
            "customer_type": "EMPRESA", "customer_document_type": "NIT",
            "customer_document_relation": "DUEÑO",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["CUS101"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
        })
        with db.get_conn() as conn:
            customer = customers_repository.get_customer_by_name(conn, "CLIENTE DOS")
        assert customer is not None
        assert customer.document_type == "NIT"
        assert customer.document_relation is None

    @pytest.mark.parametrize("customer_type", ["EMPRESA", "TRÁNSITO"])
    def test_person_fields_are_forced_null_for_empresa_and_transito(
        self, authenticated_client, clean_db, customer_type
    ):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "EFECTIVO",
            "order_number": "6602", "order_date": "2026-01-01", "requested_by": "CLIENTE TRES",
            "customer_type": customer_type, "customer_phone": "300",
            "customer_document_relation": "POSEEDOR", "customer_address": "CALLE VIEJA",
            "customer_neighborhood": "BARRIO VIEJO", "customer_municipality": "CALI",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["CUS102"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
        })
        with db.get_conn() as conn:
            customer = customers_repository.get_customer_by_name(conn, "CLIENTE TRES")
        assert customer is not None
        assert customer.type == customer_type
        assert customer.phone == "300"  # still kept
        assert customer.document_relation is None
        assert customer.address is None
        assert customer.neighborhood is None
        assert customer.municipality is None

    def test_existing_customer_matched_by_requested_by_is_not_overwritten(
        self, authenticated_client, clean_db
    ):
        with db.get_conn() as conn:
            customers_repository.resolve_or_create_customer(conn, "CLIENTE CUATRO", type="EMPRESA", phone="111")
            conn.commit()
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "EFECTIVO",
            "order_number": "6603", "order_date": "2026-01-01", "requested_by": "CLIENTE CUATRO",
            "customer_type": "CLIENTE", "customer_phone": "999",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["CUS103"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
        })
        with db.get_conn() as conn:
            customer = customers_repository.get_customer_by_name(conn, "CLIENTE CUATRO")
        assert customer is not None
        assert customer.type == "EMPRESA"
        assert customer.phone == "111"



class TestIngestCustomerFieldset:
    def test_form_has_person_fields_and_no_transit_license(self, authenticated_client, clean_db):
        html = authenticated_client.get("/ingest").data.decode()
        for name in ("customer_address", "customer_neighborhood", "customer_municipality"):
            assert f'name="{name}"' in html
        assert "customer_transit_license" not in html
        assert "Licencia de tránsito" not in html
        for ct in ("TRÁNSITO", "EMPRESA", "GESTOR", "CLIENTE"):
            assert f'<option value="{ct}"' in html
        assert 'value="PERSONA NATURAL"' not in html

    def test_embedded_customer_lookup_carries_person_fields(self, authenticated_client, clean_db):
        with db.get_conn() as conn:
            customers_repository.resolve_or_create_customer(
                conn, "LOOKUP UNO", type="CLIENTE", address="CALLE 1", neighborhood="CENTRO",
                municipality="CALI",
            )
            conn.commit()
        html = authenticated_client.get("/ingest").data.decode()
        assert '"address": "CALLE 1"' in html
        assert '"neighborhood": "CENTRO"' in html
        assert '"municipality": "CALI"' in html
        assert "transit_license" not in html


class TestIngestPlateLineFieldsPersist:
    def test_reason_vehicle_brand_unit_price_are_saved(self, authenticated_client, clean_db):
        authenticated_client.post("/ingest", data={
            **_DOC,
            "payment_method": "EFECTIVO",
            "order_number": "6700", "order_date": "2026-01-01", "requested_by": "PEDRO",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["LIN100"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
            "reason": ["DETERIORO"], "vehicle_brand": ["TOYOTA"], "unit_price": ["180000"],
        })
        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute(
                "SELECT reason, vehicle_brand, unit_price FROM plates WHERE plate_number = 'LIN100'"
            )
            assert cur.fetchone() == ("DETERIORO", "TOYOTA", Decimal("180000"))



class TestIngestStickyRoundTrip:
    """Item 5 of the Fase 3 plan: every new POS field (order-level, cliente,
    and per-line) must survive a duplicate-order bounce via the shared
    _sticky_header_from_form/_sticky_lines_from_form helpers."""

    def test_every_new_field_survives_a_duplicate_order_bounce(self, authenticated_client, clean_db):
        payload = {
            "order_number": "6800", "order_date": "2026-01-01",
            "requested_by": "CLIENTE ABC",
            "receipt_type": "FACTURA", "receipt_number": "FAC-1",
            "customer_type": "CLIENTE", "customer_document_type": "CÉDULA",
            "customer_document_number": "111", "customer_document_relation": "DUEÑO",
            "customer_phone": "3000000000", "customer_email": "abc@x.com",
            "customer_address": "CALLE 8 # 9-10", "customer_neighborhood": "LA FLORA",
            "customer_municipality": "YUMBO",
            "payment_method": "TRANSFERENCIA",
            "tracking_number": "GUIA-1", "client_order_number": "PED-1",
            "delivery_date": "2026-01-10", "payment_date": "2026-01-02",
            "dispatched_by": "ANA", "received_by": "LUIS", "notes": "obs",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["AAA900"], "plate_to": [""], "quantity": ["3"],
            "city": ["CALI"], "reason": ["DETERIORO"], "vehicle_brand": ["MAZDA"],
            "unit_price": ["150000"],
        }
        first = authenticated_client.post("/ingest", data=payload)
        assert b"Registrado" in first.data

        resp = authenticated_client.post("/ingest", data=payload)  # same order_number -> bounce
        assert resp.status_code == 200
        assert b"ya existe" in resp.data
        html = resp.data.decode()

        for expected in [
            'value="6800"', 'value="CLIENTE ABC"', 'value="FAC-1"',
            'value="111"', 'value="3000000000"', 'value="abc@x.com"',
            'value="CALLE 8 # 9-10"', 'value="LA FLORA"', 'value="YUMBO"', 'value="GUIA-1"', 'value="PED-1"',
            'value="2026-01-10"', 'value="2026-01-02"', 'value="ANA"', 'value="LUIS"',
            'value="obs"', 'value="AAA900"', 'value="CALI"', 'value="MAZDA"', 'value="150000"',
        ]:
            assert expected in html, f"missing round-tripped field: {expected}"

        assert '<option value="FACTURA" selected>' in html
        assert '<option value="TRANSFERENCIA" selected>' in html
        assert '<option value="CLIENTE" selected>' in html
        assert '<option value="CÉDULA" selected>' in html
        assert '<option value="DUEÑO" selected>' in html
        assert '<option value="DETERIORO" selected>' in html

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders WHERE order_number = '6800'")
            assert cur.fetchone()[0] == 1  # second post was NOT saved


# --- orders created from a declaration (/ingest?declaration_id=N) ----------

def _approved_declaration(db_conn, inp) -> int:
    """Submit `inp` (always stored as pending_review) and have the point of
    sale approve it, which creates/links the customers and ownership cards."""
    declaration_id = decl.submit_declaration(db_conn, inp, today=TODAY).declaration_id
    decl.approve_declaration(db_conn, declaration_id, _reviewer_id(db_conn))
    assert declarations_repository.get_declaration(db_conn, declaration_id).status == "approved"
    return declaration_id


def _two_card_declaration(db_conn, *, gestor: bool = False, notarized: bool = True) -> int:
    """An approved declaration with two ownership cards: a CARRO
    PARTICULAR (ABC123, 2 plates, DETERIORO) and a MOTO PARTICULAR (KWD91G,
    PÉRDIDA). The PÉRDIDA card gates the order behind the notarized copy, so
    by default it is already marked received (`notarized=False` leaves it
    pending, to test the gate)."""
    specs = [
        ("ABC123", "LIC-1", {"reason": "DETERIORO", "plate_quantity": 2, "vehicle_brand": "MAZDA"}),
        ("KWD91G", "LIC-2", {"reason": "PÉRDIDA", "vehicle_type": "MOTO PARTICULAR",
                             "vehicle_brand": "HONDA"}),
    ]
    if gestor:
        inp = _gestor_input(cards=[_gcard(plate, licence, **kw) for plate, licence, kw in specs])
    else:
        inp = _input(cards=[_card(plate_number=plate, transit_license=licence, **kw)
                            for plate, licence, kw in specs])
    declaration_id = _approved_declaration(db_conn, inp)
    if notarized:
        declarations_repository.set_declaration_notarized_received(db_conn, declaration_id, received_by=None)
    return declaration_id


def _declaration_form(declaration_id: int | None, **overrides) -> dict:
    """The POST body the pre-filled form would send for _two_card_declaration."""
    data: dict = {
        "order_number": "7000", "order_date": "2026-01-01", "requested_by": "MARIA LOPEZ",
        "payment_method": "EFECTIVO",
        "line_type": ["placa", "placa"], "plate_type": ["CARRO PARTICULAR", "MOTO PARTICULAR"],
        "plate_number": ["ABC123", "KWD91G"], "plate_to": ["", ""], "quantity": ["2", "1"],
        "city": ["CALI", "COLOMBIA"],
        **_DOC,
    }
    if declaration_id is not None:
        data["declaration_id"] = str(declaration_id)
    data.update(overrides)
    return data


def _production_order_id(db_conn, declaration_id: int) -> int | None:
    declaration = declarations_repository.get_declaration(db_conn, declaration_id)
    assert declaration is not None
    return declaration.production_order_id


def _order_ids(db_conn, order_number: str) -> list[int]:
    return [o.id for o in orders_repository.find_orders_by_number(db_conn, order_number)]


def _hidden(declaration_id: int) -> str:
    return f'<input type="hidden" name="declaration_id" value="{declaration_id}">'


class TestIngestFromDeclaration:
    def test_get_prefills_header_customer_and_one_line_per_card(self, authenticated_client, db_conn):
        pricing_repository.set_price(db_conn, "CARRO PARTICULAR", Decimal("180000"), "t")
        declaration_id = _two_card_declaration(db_conn)

        resp = authenticated_client.get(f"/ingest?declaration_id={declaration_id}")
        assert resp.status_code == 200
        html = resp.data.decode()
        assert f"declaración #{declaration_id}" in html
        assert f'href="/declarations?declaration={declaration_id}"' in html
        assert "todavía no se guardó nada" in html
        assert _hidden(declaration_id) in html
        # header: customer record of the declarant, order number / payment blank
        assert 'value="MARIA LOPEZ"' in html
        assert 'name="order_number" value=""' in html
        assert 'value="1020304050"' in html and 'value="3001112233"' in html
        assert 'value="maria@example.com"' in html and 'value="CRA 1 # 2-3"' in html
        assert 'value="CENTRO"' in html and 'value="MEDELLÍN"' in html
        assert '<option value="" selected>— elegí —</option>' in html
        # lines, in card order
        assert html.index('value="ABC123"') < html.index('value="KWD91G"')
        assert '<option value="CARRO PARTICULAR" selected>' in html
        assert '<option value="MOTO PARTICULAR" selected>' in html
        assert '<option value="DETERIORO" selected>' in html
        assert '<option value="PÉRDIDA" selected>' in html
        assert 'name="quantity" value="2"' in html
        assert 'value="MAZDA"' in html and 'value="HONDA"' in html
        assert 'name="unit_price" step="1" min="0" value="180000' in html  # CARRO tariff
        assert html.count('name="unit_price" step="1" min="0" value=""') == 1  # MOTO: no tariff
        # the city of each line is the card's "matriculado en" (MEDELLÍN in the fixture)
        assert html.count('name="city" list="cities" value="MEDELLÍN"') == 2
        assert "Completa la ciudad" not in html

        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute("SELECT count(*) FROM production_orders")
            assert cur.fetchone()[0] == 0  # the GET saved nothing

    def test_get_asks_for_the_city_when_the_card_has_no_registered_in(self, authenticated_client, db_conn):
        inp = _input(cards=[_card(plate_number="ABC123", transit_license="LIC-1", registered_in="")])
        declaration_id = _approved_declaration(db_conn, inp)
        html = authenticated_client.get(f"/ingest?declaration_id={declaration_id}").data.decode()
        assert 'name="city" list="cities" value=""' in html
        # CARRO PARTICULAR is city-specific -> notice on line 1
        assert "Completa la ciudad de la(s) línea(s) 1:" in html

    def test_get_for_a_gestor_declaration_uses_the_gestor_customer(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn, gestor=True)
        html = authenticated_client.get(f"/ingest?declaration_id={declaration_id}").data.decode()
        assert 'value="GESTORIA SUR"' in html
        assert 'value="900123456"' in html
        assert '<option value="GESTOR" selected>' in html
        assert 'name="requested_by" id="requestedBy" list="requesters" value="GESTORIA SUR"' in html

    def test_unknown_or_malformed_id_is_404(self, authenticated_client, clean_db):
        assert authenticated_client.get("/ingest?declaration_id=999999").status_code == 404
        assert authenticated_client.get("/ingest?declaration_id=abc").status_code == 404
        assert authenticated_client.get("/ingest?declaration_id=99999999999999").status_code == 404

    def test_pending_declaration_renders_the_plain_form_with_an_error(self, authenticated_client, db_conn):
        # a clean declaration is pending too: nothing is approved until staff do it
        declaration_id = decl.submit_declaration(db_conn, _input(), today=TODAY).declaration_id
        resp = authenticated_client.get(f"/ingest?declaration_id={declaration_id}")
        html = resp.data.decode()
        assert resp.status_code == 200
        assert "pendiente de revisión" in html
        assert 'name="declaration_id"' not in html
        assert 'value="ABC123"' not in html

    def test_a_never_approved_declaration_is_refused_by_get_and_post(self, authenticated_client, db_conn):
        """As submitted (no flags, nothing wrong with it) a declaration stays
        pending_review: /ingest must refuse it until the point of sale approves."""
        result = decl.submit_declaration(db_conn, _input(), today=TODAY)
        assert result.status == "pending_review" and result.flags == []
        declaration_id = result.declaration_id

        get_html = authenticated_client.get(f"/ingest?declaration_id={declaration_id}").data.decode()
        assert "pendiente de revisión" in get_html
        assert 'name="declaration_id"' not in get_html
        assert 'value="ABC123"' not in get_html

        resp = authenticated_client.post("/ingest", data=_declaration_form(declaration_id))
        post_html = resp.data.decode()
        assert resp.status_code == 200
        assert "pendiente de revisión" in post_html
        assert "Registrado" not in post_html
        assert 'value="7000"' in post_html
        assert _order_ids(db_conn, "7000") == []
        assert _production_order_id(db_conn, declaration_id) is None

    def test_rejected_declaration_renders_the_plain_form_with_an_error(self, authenticated_client, db_conn):
        declaration_id = decl.submit_declaration(db_conn, _input(), today=TODAY).declaration_id
        decl.reject_declaration(db_conn, declaration_id, _reviewer_id(db_conn), "no corresponde")
        html = authenticated_client.get(f"/ingest?declaration_id={declaration_id}").data.decode()
        assert "fue rechazada" in html
        assert 'name="declaration_id"' not in html

    def test_attended_declaration_says_which_order_and_links_it(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        order_id = _insert_order(db_conn, order_number="5555", order_date=date(2026, 1, 1),
                                 requested_by="MARIA LOPEZ")
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        html = authenticated_client.get(f"/ingest?declaration_id={declaration_id}").data.decode()
        assert f"declaración #{declaration_id} ya fue atendida por la orden 5555" in html
        assert f'href="/orders?order={order_id}"' in html
        assert 'name="declaration_id"' not in html
        assert 'value="ABC123"' not in html

    def test_loss_declaration_without_notarized_copy_renders_the_plain_form_with_an_error(
        self, authenticated_client, db_conn,
    ):
        declaration_id = _two_card_declaration(db_conn, notarized=False)
        resp = authenticated_client.get(f"/ingest?declaration_id={declaration_id}")
        html = resp.data.decode()
        assert resp.status_code == 200
        assert "falta la autenticación notarial" in html
        assert 'name="declaration_id"' not in html
        assert 'value="ABC123"' not in html

    def test_loss_declaration_is_usable_once_the_notarized_copy_is_received(
        self, authenticated_client, db_conn,
    ):
        declaration_id = _two_card_declaration(db_conn, notarized=False)
        declarations_repository.set_declaration_notarized_received(db_conn, declaration_id, received_by=None)
        html = authenticated_client.get(f"/ingest?declaration_id={declaration_id}").data.decode()
        assert _hidden(declaration_id) in html
        assert "falta la autenticación notarial" not in html

    def test_loss_declaration_with_undone_notarization_is_refused_again(
        self, authenticated_client, db_conn,
    ):
        declaration_id = _two_card_declaration(db_conn)
        declarations_repository.set_declaration_notarized_received(db_conn, declaration_id, received_by=None, received=False)
        html = authenticated_client.get(f"/ingest?declaration_id={declaration_id}").data.decode()
        assert "falta la autenticación notarial" in html and 'name="declaration_id"' not in html

    def test_post_refuses_a_loss_declaration_without_notarized_copy(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn, notarized=False)
        resp = authenticated_client.post("/ingest", data=_declaration_form(declaration_id))
        html = resp.data.decode()
        assert resp.status_code == 200
        assert "Registrado" not in html
        assert "falta la autenticación notarial" in html
        assert 'value="7000"' in html  # what was typed is given back
        assert _order_ids(db_conn, "7000") == []
        assert _production_order_id(db_conn, declaration_id) is None

    def test_deterioration_only_declaration_is_never_gated(self, authenticated_client, db_conn):
        declaration_id = _approved_declaration(
            db_conn, _input(cards=[_card(plate_number="ABC123", transit_license="LIC-1")]),
        )
        html = authenticated_client.get(f"/ingest?declaration_id={declaration_id}").data.decode()
        assert _hidden(declaration_id) in html
        assert "autenticación notarial" not in html

    def test_plain_get_has_no_declaration_field(self, authenticated_client, clean_db):
        html = authenticated_client.get("/ingest").data.decode()
        assert 'name="declaration_id"' not in html

    def test_post_saves_the_order_and_marks_the_declaration_attended(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        resp = authenticated_client.post("/ingest", data=_declaration_form(declaration_id))
        assert resp.status_code == 200
        html = resp.data.decode()
        assert "Registrado" in html
        assert f"declaración #{declaration_id}" in html and "quedó marcada como atendida" in html
        assert f'href="/declarations?declaration={declaration_id}"' in html
        assert 'name="declaration_id"' not in html  # blank form again
        order_ids = _order_ids(db_conn, "7000")
        assert len(order_ids) == 1
        assert _production_order_id(db_conn, declaration_id) == order_ids[0]

    def test_declaration_plates_that_already_exist_are_not_blocked(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        _fabricate(db_conn, "ABC123", date(2025, 1, 1))
        resp = authenticated_client.post("/ingest", data=_declaration_form(declaration_id))
        html = resp.data.decode()
        assert "Registrado" in html
        assert "ya existen" not in html
        assert _production_order_id(db_conn, declaration_id) is not None

    def test_a_declaration_plate_typed_twice_still_blocks(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        data = _declaration_form(declaration_id, plate_number=["ABC123", "ABC123"],
                                 plate_type=["CARRO PARTICULAR", "CARRO PARTICULAR"], city=["CALI", "CALI"])
        html = authenticated_client.post("/ingest", data=data).data.decode()
        assert "ya existen" in html
        assert _order_ids(db_conn, "7000") == []
        assert _production_order_id(db_conn, declaration_id) is None

    def test_other_duplicate_plates_still_block_and_keep_the_declaration_id(
        self, authenticated_client, db_conn,
    ):
        declaration_id = _two_card_declaration(db_conn)
        _fabricate(db_conn, "ABC123", date(2025, 1, 1))   # exempt: the declaration's own plate
        _fabricate(db_conn, "ZZZ999", date(2025, 1, 1))   # not part of the declaration
        data = _declaration_form(
            declaration_id, plate_number=["ABC123", "ZZZ999"],
            plate_type=["CARRO PARTICULAR", "CARRO PARTICULAR"], city=["CALI", "CALI"],
        )
        html = authenticated_client.post("/ingest", data=data).data.decode()
        assert "ya existen" in html
        assert "<strong>ZZZ999</strong>" in html
        assert "<strong>ABC123</strong>" not in html
        # the sticky data (and the hidden field) survive the warning page
        assert _hidden(declaration_id) in html
        assert 'value="7000"' in html
        assert _order_ids(db_conn, "7000") == []
        assert _production_order_id(db_conn, declaration_id) is None

        # confirming the remaining duplicate saves and links
        data["confirm_duplicate"] = "1"
        authenticated_client.post("/ingest", data=data)
        assert _production_order_id(db_conn, declaration_id) == _order_ids(db_conn, "7000")[0]

    def test_duplicate_order_number_warning_keeps_the_declaration_id(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        _insert_order(db_conn, order_number="7000", order_date=date(2026, 1, 1), requested_by="OTRO")
        html = authenticated_client.post("/ingest", data=_declaration_form(declaration_id)).data.decode()
        assert "ya existe" in html
        assert _hidden(declaration_id) in html
        assert _production_order_id(db_conn, declaration_id) is None

    def test_confirm_order_duplicate_links_the_new_order_not_the_old_one(
        self, authenticated_client, db_conn,
    ):
        declaration_id = _two_card_declaration(db_conn)
        old_id = _insert_order(db_conn, order_number="7000", order_date=date(2026, 1, 1),
                               requested_by="OTRO")
        authenticated_client.post(
            "/ingest", data=_declaration_form(declaration_id, confirm_order_duplicate="1"),
        )
        linked = _production_order_id(db_conn, declaration_id)
        assert linked is not None and linked != old_id
        assert sorted(_order_ids(db_conn, "7000")) == sorted([old_id, linked])

    def test_replace_path_links_the_replacement_order(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        old_id = _insert_order(db_conn, order_number="7000", order_date=date(2026, 1, 1),
                               requested_by="OTRO")
        resp = authenticated_client.post(
            "/ingest", data=_declaration_form(declaration_id, replace_order="1"),
        )
        assert "quedó marcada como atendida" in resp.data.decode()
        order_ids = _order_ids(db_conn, "7000")
        assert len(order_ids) == 1 and order_ids[0] != old_id
        assert _production_order_id(db_conn, declaration_id) == order_ids[0]

    @pytest.mark.parametrize("setup", ["unknown", "pending", "rejected", "attended"])
    def test_post_refuses_a_declaration_that_is_not_usable(self, authenticated_client, db_conn, setup):
        if setup == "unknown":
            declaration_id = 987654
        elif setup == "attended":
            declaration_id = _two_card_declaration(db_conn)
            other = _insert_order(db_conn, order_number="5555", order_date=date(2026, 1, 1),
                                  requested_by="MARIA LOPEZ")
            declarations_repository.set_declaration_production_order(db_conn, declaration_id, other)
        else:
            declaration_id = decl.submit_declaration(db_conn, _input(), today=TODAY).declaration_id
            if setup == "rejected":
                decl.reject_declaration(db_conn, declaration_id, _reviewer_id(db_conn), "no")

        resp = authenticated_client.post("/ingest", data=_declaration_form(declaration_id))
        html = resp.data.decode()
        assert resp.status_code == 200
        assert "Registrado" not in html
        assert 'class="error"' in html
        assert 'value="7000"' in html  # what was typed is given back
        assert _order_ids(db_conn, "7000") == []

    def test_a_validation_error_keeps_the_form_and_the_hidden_field(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        resp = authenticated_client.post(
            "/ingest", data=_declaration_form(declaration_id, payment_method=""),
        )
        html = resp.data.decode()
        assert "forma de pago" in html
        assert _hidden(declaration_id) in html
        assert 'value="ABC123"' in html and 'value="KWD91G"' in html
        assert _production_order_id(db_conn, declaration_id) is None

    def test_post_without_declaration_id_is_unchanged(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        _fabricate(db_conn, "ABC123", date(2025, 1, 1))
        html = authenticated_client.post("/ingest", data=_declaration_form(None)).data.decode()
        assert "ya existen" in html  # no exemption without the declaration
        assert "quedó marcada como atendida" not in html
        assert 'name="declaration_id"' not in html
        assert _production_order_id(db_conn, declaration_id) is None

        ok = authenticated_client.post("/ingest", data=_declaration_form(None, confirm_duplicate="1"))
        assert "Registrado" in ok.data.decode()
        assert _production_order_id(db_conn, declaration_id) is None

    def test_a_reprinted_plate_is_still_flagged_for_the_review_queue(self, authenticated_client, db_conn):
        """Documented behaviour: the exemption only lifts the pre-save block;
        process_rows still marks the reprint is_possible_duplicate."""
        declaration_id = _two_card_declaration(db_conn)
        _fabricate(db_conn, "ABC123", date(2025, 1, 1))
        html = authenticated_client.post("/ingest", data=_declaration_form(declaration_id)).data.decode()
        assert "Posibles duplicados: 1" in html
        with db_conn.cursor(row_factory=tuple_row) as cur:
            cur.execute(
                "SELECT count(*) FROM plates p JOIN production_orders o ON o.id = p.order_id "
                "WHERE o.order_number = '7000' AND p.is_possible_duplicate"
            )
            assert cur.fetchone()[0] == 1


def _counts() -> tuple[int, int, int]:
    with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
        cur.execute(
            "SELECT (SELECT count(*) FROM production_orders), (SELECT count(*) FROM plates), "
            "(SELECT count(*) FROM customers)"
        )
        row = cur.fetchone()
    assert row is not None
    return row


_TYPE_MSG = "Elige el tipo de documento del cliente."
_NUMBER_MSG = "Escribe el número de documento del cliente."


class TestIngestCustomerDocumentRequired:
    """POST /ingest refuses an order until the customer's document type and
    number are both filled in, before any duplicate check or write."""

    def _form(self, **overrides) -> dict:
        data: dict = {
            "payment_method": "EFECTIVO",
            "order_number": "8100", "order_date": "2026-01-01", "requested_by": "CLIENTE DOC",
            "customer_phone": "3105551234",
            "line_type": ["placa"], "plate_type": ["CARRO PARTICULAR"],
            "plate_number": ["DOC100"], "plate_to": [""], "quantity": ["1"], "city": ["BOGOTA"],
        }
        data.update(overrides)
        return data

    @pytest.mark.parametrize(("document", "shown", "hidden"), [
        ({}, [_TYPE_MSG, _NUMBER_MSG], []),
        ({"customer_document_number": "123"}, [_TYPE_MSG], [_NUMBER_MSG]),
        ({"customer_document_type": "CÉDULA", "customer_document_number": "  "}, [_NUMBER_MSG], [_TYPE_MSG]),
        ({"customer_document_type": "PASAPORTE", "customer_document_number": "123"}, [_TYPE_MSG], [_NUMBER_MSG]),
    ], ids=["both_missing", "type_missing", "number_missing", "invalid_type"])
    def test_a_missing_document_field_refuses_the_save(
        self, authenticated_client, clean_db, document, shown, hidden,
    ):
        resp = authenticated_client.post("/ingest", data=self._form(**document))
        assert resp.status_code == 200
        html = resp.data.decode()
        assert "Completa el tipo y el número de documento del cliente antes de guardar." in html
        for message in shown:
            assert message in html
        for message in hidden:
            assert message not in html
        assert "Registrado" not in html
        assert _counts() == (0, 0, 0)

    def test_a_refusal_gives_the_form_back_as_typed(self, authenticated_client, clean_db):
        html = authenticated_client.post(
            "/ingest", data=self._form(customer_document_type="NIT"),
        ).data.decode()
        for expected in ('value="8100"', 'value="CLIENTE DOC"', 'value="DOC100"', 'value="3105551234"'):
            assert expected in html
        assert '<option value="NIT" selected>' in html
        assert 'id="documentNumberError"' in html
        # The first invalid control takes the focus, so the error under it is seen.
        assert 'aria-describedby="documentNumberError" autofocus' in html
        assert "autofocus" not in html.split('id="documentType"')[1].split(">")[0]
        assert _counts() == (0, 0, 0)

    def test_messages_use_tu_not_voseo(self, authenticated_client, clean_db):
        html = authenticated_client.post("/ingest", data=self._form()).data.decode()
        for message in (_TYPE_MSG, _NUMBER_MSG, "Completa el tipo y el número de documento del cliente antes de guardar."):
            assert message in html
        for voseo in ("Elegí el tipo", "Escribí el número", "Completá el tipo", "completalos"):
            assert voseo not in html

    def test_replace_order_with_a_missing_field_leaves_the_existing_order(self, authenticated_client, clean_db):
        authenticated_client.post("/ingest", data=self._form(**_DOC))
        before = _counts()
        assert before == (1, 1, 1)
        resp = authenticated_client.post("/ingest", data=self._form(
            customer_document_type="CÉDULA", plate_number=["DOC999"], replace_order="1",
        ))
        assert _NUMBER_MSG in resp.data.decode()
        assert _counts() == before
        with db.get_conn() as conn, conn.cursor(row_factory=tuple_row) as cur:
            cur.execute(
                "SELECT p.plate_number FROM plates p JOIN production_orders o ON o.id = p.order_id "
                "WHERE o.order_number = '8100'"
            )
            assert cur.fetchall() == [("DOC100",)]

    def test_existing_customer_with_a_type_but_no_number_is_refused_without_one(
        self, authenticated_client, clean_db,
    ):
        with db.get_conn() as conn:
            customers_repository.resolve_or_create_customer(conn, "CLIENTE DOC", document_type="CÉDULA")
            conn.commit()
        html = authenticated_client.post(
            "/ingest", data=self._form(customer_document_type="CÉDULA"),
        ).data.decode()
        assert _NUMBER_MSG in html
        assert _counts() == (0, 0, 1)

    def test_existing_customer_with_a_type_gets_the_typed_number(self, authenticated_client, clean_db):
        with db.get_conn() as conn:
            customers_repository.resolve_or_create_customer(conn, "CLIENTE DOC", document_type="CÉDULA")
            conn.commit()
        resp = authenticated_client.post("/ingest", data=self._form(
            customer_document_type="CÉDULA", customer_document_number="1032456789",
        ))
        assert b"Registrado" in resp.data
        with db.get_conn() as conn:
            customer = customers_repository.get_customer_by_name(conn, "CLIENTE DOC")
        assert customer is not None
        assert (customer.document_type, customer.document_number) == ("CÉDULA", "1032456789")
        assert _counts() == (1, 1, 1)

    def test_new_customer_saves_with_both_fields(self, authenticated_client, clean_db):
        resp = authenticated_client.post("/ingest", data=self._form(
            customer_document_type="CÉDULA", customer_document_number="123",
        ))
        assert b"Registrado" in resp.data
        with db.get_conn() as conn:
            customer = customers_repository.get_customer_by_name(conn, "CLIENTE DOC")
        assert customer is not None
        assert (customer.document_type, customer.document_number) == ("CÉDULA", "123")

    def test_declaration_backed_post_without_a_number_is_refused(self, authenticated_client, db_conn):
        declaration_id = _two_card_declaration(db_conn)
        html = authenticated_client.post(
            "/ingest", data=_declaration_form(declaration_id, customer_document_number=""),
        ).data.decode()
        assert _NUMBER_MSG in html
        assert _hidden(declaration_id) in html
        assert _order_ids(db_conn, "7000") == []
        assert _production_order_id(db_conn, declaration_id) is None

    def test_page_has_the_locked_number_mirror(self, authenticated_client, clean_db):
        html = authenticated_client.get("/ingest").data.decode()
        assert '<input type="hidden" name="customer_document_number" id="documentNumberLocked" disabled>' in html
        assert "_lockSelectWithMirror('documentNumber', 'documentNumberLocked', match.document_number)" in html
