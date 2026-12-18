"""Integration tests for GET and POST /records/search-pdf.

The contract under test: uploading a pedido PDF here is CONSULT ONLY. Unlike
POST /api/order-drafts (which leads toward saving), this route may never
insert/update/delete anything in the database, regardless of what the PDF
contains -- it only checks each plate the PDF mentions against the existing
`plates` table and reports whether it's already there.
"""

from __future__ import annotations

import io
from datetime import date
from urllib.parse import urlparse

from psycopg.rows import tuple_row
from werkzeug.security import generate_password_hash

from app.auth import repository as auth_repository
from app.orders import repository as orders_repository
from app.shared.models import ExtractedRow
from tests.pdf_fixtures import build_pdf_without_table, build_pedido_pdf, build_pedido_xlsx
from tests.web._helpers import log_in


def upload(client, data: bytes, filename: str = "pedido.pdf"):
    return client.post(
        "/records/search-pdf",
        data={"file": (io.BytesIO(data), filename)},
        content_type="multipart/form-data",
    )


def make_row(**overrides: object) -> ExtractedRow:
    defaults: dict[str, object] = {
        "order_number": "1",
        "order_date": date(2026, 1, 1),
        "requested_by": "PEDRO",
        "plate_type": "CARRO PARTICULAR",
    }
    defaults.update(overrides)
    return ExtractedRow(**defaults)


def _insert_order(conn, *, order_number: str, order_date, requested_by: str) -> int:
    """Back-compat shim for this file's "just need an order header to exist"
    setup calls -- see the identical helper (and its full rationale) in
    tests/core/db/_helpers.py."""
    return orders_repository.insert_order(
        conn,
        row=ExtractedRow(order_number=order_number, order_date=order_date, requested_by=requested_by,
                          plate_type="MOTO PARTICULAR"),
        customer_id=None,
        created_by=None,
    )


def row_counts(conn) -> tuple[int, int]:
    with conn.cursor(row_factory=tuple_row) as cur:
        cur.execute("SELECT count(*) FROM production_orders")
        orders = cur.fetchone()[0]
        cur.execute("SELECT count(*) FROM plates")
        plates = cur.fetchone()[0]
        return orders, plates


class TestAuth:
    def test_requires_login(self, client):
        resp = upload(client, build_pedido_pdf())
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"

        resp = client.get("/records/search-pdf")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"

    def test_get_needs_records_view(self, client, db_conn):
        auth_repository.create_role(db_conn, name="stock_only", label="Bodega", permissions=["inventory.manage"])
        auth_repository.create_user(db_conn, username="stockonly", roles=["stock_only"],
                                    password_hash=generate_password_hash("stockonly-pass"))
        db_conn.commit()
        log_in(client, "stockonly", "stockonly-pass")
        assert client.get("/records/search-pdf").status_code == 403


class TestUploadForm:
    def test_get_renders_the_empty_upload_form(self, authenticated_client):
        resp = authenticated_client.get("/records/search-pdf")
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert 'action="/records/search-pdf"' in html
        assert 'enctype="multipart/form-data"' in html
        assert 'name="file"' in html and 'name="csrf_token"' in html
        assert 'href="/orders"' in html
        assert "Ya existe" not in html and 'class="error"' not in html

    def test_the_nav_marks_pedidos_as_the_current_screen(self, authenticated_client):
        html = authenticated_client.get("/records/search-pdf").get_data(as_text=True)
        assert '<a href="/orders" class="on">Pedidos</a>' in html


class TestNoPlatesMessage:
    """«El archivo no tiene placas para verificar.» is about a file that was
    read: never shown before an upload or beside an upload error."""

    MESSAGE = "El archivo no tiene placas para verificar."

    def test_the_empty_form_does_not_say_it(self, authenticated_client):
        resp = authenticated_client.get("/records/search-pdf")
        assert resp.status_code == 200
        assert self.MESSAGE not in resp.get_data(as_text=True)

    def test_no_file_chosen_shows_only_its_own_error(self, authenticated_client):
        resp = authenticated_client.post("/records/search-pdf", data={}, content_type="multipart/form-data")
        assert resp.status_code == 400
        html = resp.get_data(as_text=True)
        assert 'class="error"' in html and self.MESSAGE not in html

    def test_an_unreadable_file_shows_only_its_own_error(self, authenticated_client):
        resp = upload(authenticated_client, build_pdf_without_table())
        assert resp.status_code == 400
        html = resp.get_data(as_text=True)
        assert 'class="error"' in html and self.MESSAGE not in html

    def test_a_pedido_without_real_plates_still_says_it(self, authenticated_client, monkeypatch):
        monkeypatch.setattr("app.orders.routes.records.lookup_plates", lambda conn, pedido: [])
        resp = upload(authenticated_client, build_pedido_pdf())
        assert resp.status_code == 200
        assert self.MESSAGE in resp.get_data(as_text=True)


class TestConsultOnly:
    """The payoff: this door must never write to the database."""

    def test_saves_nothing_even_with_real_plate_lines(
        self, authenticated_client, db_conn, monkeypatch
    ):
        def boom(*args, **kwargs):
            raise AssertionError("process_rows must never run from the search-pdf route")

        # records.py (where this route lives) doesn't import process_rows at all --
        # patch the canonical source in app.orders.service so this still catches a
        # future regression that reaches it via `ingestion.process_rows(...)`.
        monkeypatch.setattr("app.orders.service.process_rows", boom)

        before = row_counts(db_conn)
        resp = upload(authenticated_client, build_pedido_pdf())
        assert resp.status_code == 200
        after = row_counts(db_conn)
        assert before == after == (0, 0)

    def test_saves_nothing_even_when_a_plate_already_exists(
        self, authenticated_client, db_conn
    ):
        order_id = _insert_order(
            db_conn, order_number="EXIST-1", order_date=date(2026, 1, 1), requested_by="CLIENTE DEMO"
        )
        orders_repository.insert_plate(
            db_conn, order_id=order_id,
            row=make_row(plate_number="FND001", plate_type="CARRO PARTICULAR"),
            is_possible_duplicate=False,
        )
        db_conn.commit()

        before = row_counts(db_conn)
        resp = upload(authenticated_client, build_pedido_pdf(lines=[
            {"item": "1", "placa": "FND001", "tipo": "PARTICULAR"},
        ]))
        assert resp.status_code == 200
        assert row_counts(db_conn) == before


class TestLookupResults:
    def test_an_existing_plate_is_reported_as_found_with_a_link(
        self, authenticated_client, db_conn
    ):
        order_id = _insert_order(
            db_conn, order_number="EXIST-2", order_date=date(2026, 1, 1), requested_by="CLIENTE DEMO"
        )
        orders_repository.insert_plate(
            db_conn, order_id=order_id,
            row=make_row(plate_number="FND002", plate_type="CARRO PARTICULAR"),
            is_possible_duplicate=False,
        )
        db_conn.commit()

        resp = upload(authenticated_client, build_pedido_pdf(lines=[
            {"item": "1", "placa": "FND002", "tipo": "PARTICULAR"},
        ]))
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert "FND002" in html
        assert "Ya existe" in html
        assert f'href="/orders?order={order_id}"' in html
        assert "EXIST-2" in html

    def test_a_plate_not_in_the_db_is_reported_as_not_found(
        self, authenticated_client, clean_db
    ):
        resp = upload(authenticated_client, build_pedido_pdf(lines=[
            {"item": "1", "placa": "MISS001", "tipo": "PARTICULAR"},
        ]))
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert "MISS001" in html
        assert "No encontrada" in html
        assert "Ya existe" not in html

    def test_works_even_when_the_header_is_unreadable(
        self, authenticated_client, clean_db
    ):
        """to_rows() would raise on this (missing order_date), but this route
        never calls to_rows() -- only the plate lines matter here."""
        resp = upload(authenticated_client, build_pedido_pdf(order_date="POR CONFIRMAR"))
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert "ABC12D" in html

    def test_a_pedido_with_no_real_plate_numbers_shows_the_empty_message(
        self, authenticated_client, clean_db
    ):
        resp = upload(authenticated_client, build_pedido_pdf(lines=[
            {"item": "1", "placa": "MUESTRA", "tipo": "PARTICULAR"},
        ]))
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert "no tiene placas para verificar" in html


class TestGracefulFailure:
    def test_a_non_pdf_upload_does_not_500(self, authenticated_client):
        resp = upload(authenticated_client, b"esto no es un PDF", filename="notas.txt")
        assert resp.status_code == 400
        assert "PDF" in resp.get_data(as_text=True)

    def test_a_valid_pdf_that_is_not_a_pedido_does_not_500(self, authenticated_client):
        resp = upload(authenticated_client, build_pdf_without_table())
        assert resp.status_code == 400
        html = resp.get_data(as_text=True)
        assert "tabla" in html

    def test_submitting_without_choosing_a_file(self, authenticated_client):
        resp = authenticated_client.post(
            "/records/search-pdf", data={}, content_type="multipart/form-data"
        )
        assert resp.status_code == 400
        assert "Elegí un archivo" in resp.get_data(as_text=True)

    def test_an_empty_file_is_rejected_gracefully(self, authenticated_client):
        resp = upload(authenticated_client, b"")
        assert resp.status_code == 400
        assert resp.status_code != 500

    def test_a_pedido_with_no_lines_at_all_does_not_500(self, authenticated_client):
        resp = upload(authenticated_client, build_pedido_pdf(lines=[{"item": "1"}]))
        assert resp.status_code == 400
        assert resp.status_code != 500


class TestProduccionRoleAllowed:
    """Reconciliation guard: this route is the third member of the consult-only
    allowlist (alongside /records and /records/<id>) mentioned in
    app.shared.auth's docs -- a read-only role like 'production' must be able to
    reach it, unlike every write route."""

    def test_production_role_can_search_by_pdf(self, produccion_client):
        resp = upload(produccion_client, build_pedido_pdf())
        assert resp.status_code == 200


class TestExcelSearch:
    def test_xlsx_is_searched_like_the_pdf_and_saves_nothing(self, authenticated_client, db_conn):
        orders_repository.insert_order(
            db_conn, row=ExtractedRow(order_number="55", order_date=date(2026, 1, 1), requested_by="ANA",
                                       plate_type="MOTO PARTICULAR", plate_number="ABC12D"),
            customer_id=None, created_by=None,
        )
        before = row_counts(db_conn)
        resp = upload(authenticated_client, build_pedido_xlsx(), "pedido.xlsx")
        assert resp.status_code == 200
        html = resp.get_data(as_text=True)
        assert "ABC12D" in html and "pedido.xlsx" in html
        assert row_counts(db_conn) == before


def test_a_multi_megabyte_pedido_is_not_refused_for_its_size(authenticated_client):
    # Pedido PDFs reach ~4 MB; the global body cap must not reject them.
    blob = b"%PDF-1.4\n" + b"q" * (4 * 1024 * 1024)
    assert upload(authenticated_client, blob).status_code != 413
