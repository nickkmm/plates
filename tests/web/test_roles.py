"""Cross-cutting role-based access tests -- deliberately NOT bucketed into
a single blueprint file like the other tests/web/test_*.py files above.
TestProduccionRole and TestPuntoVentaRole each assert one role's access
across MULTIPLE blueprints at once (records/orders/plates/inventory) in
the same test class, so a single-blueprint destination would be wrong
for them -- they get their own file instead.

Needs both an authenticated client and a real Postgres connection
(`db_conn`/`clean_db`) -- see tests/web/_helpers.py's module
docstring for the full separate-connection-per-checkout caveat."""

from __future__ import annotations

import io
from urllib.parse import urlparse

from tests.api._helpers import XHR
from tests.pdf_fixtures import build_pedido_pdf
from tests.web._helpers import log_in


class TestProduccionRole:
    """The read-only 'production' role (see app.shared.auth.permission_required) --
    started as a full-access role and was demoted to read-only once real
    usage showed it should only ever look things up (see
    auth.FULL_ACCESS_ROLES) -- may only reach the small consult-only
    allowlist -- /records/search-pdf -- and must be default-denied
    (403) everywhere else that writes or otherwise isn't a pure lookup.
    These tests never touch the DB for the 403 assertions: the role check in
    login_required/consulta_allowed runs before any view body, so an
    empty/garbage POST body is enough to prove the request never reached the
    handler.
    """

    def test_the_search_by_file_returns_200(self, produccion_client):
        assert produccion_client.get("/records/search-pdf").status_code == 200

    def test_creating_an_order_is_forbidden(self, produccion_client):
        resp = produccion_client.post("/api/orders", json={"payment_method": "OTROS"}, headers=XHR)
        assert resp.status_code == 403

    def test_drafting_an_order_is_forbidden(self, produccion_client):
        resp = produccion_client.post("/api/order-drafts", json={"declaration_id": 1}, headers=XHR)
        assert resp.status_code == 403

    def test_duplicates_review_is_forbidden(self, produccion_client):
        resp = produccion_client.get("/api/plates?possible_duplicate=true")
        assert resp.status_code == 403

    def test_duplicates_review_edit_is_forbidden(self, produccion_client):
        resp = produccion_client.patch("/api/plates/1", json={}, headers=XHR)
        assert resp.status_code == 403

    def test_inventory_is_forbidden(self, produccion_client):
        resp = produccion_client.get("/api/inventory")
        assert resp.status_code == 403

    def test_blank_preparation_is_forbidden(self, produccion_client):
        resp = produccion_client.post("/api/blank-preparations", json={}, headers=XHR)
        assert resp.status_code == 403

    def test_nav_hides_full_access_only_links(self, produccion_client):
        resp = produccion_client.get("/records/search-pdf")
        html = resp.data.decode()
        assert 'href="/orders/new"' not in html
        assert 'href="/orders/duplicates"' not in html
        assert 'href="/inventory"' not in html
        assert 'href="/prices"' not in html
        assert 'href="/customers"' not in html

    def test_admin_client_is_unaffected_full_access_regression_guard(
        self, authenticated_client, clean_db
    ):
        """The existing admin-role fixture must still get through everywhere
        -- the role gate must not accidentally narrow full access."""
        assert authenticated_client.get("/api/orders/cities").status_code == 200
        assert authenticated_client.get("/api/plates?possible_duplicate=true").status_code == 200
        assert authenticated_client.get("/api/inventory").status_code == 200
        assert authenticated_client.get("/records/search-pdf").status_code == 200



class TestPuntoVentaRole:
    """'point_of_sale' (Fase 2's POS_ROLES) is the Fase 3 payoff: narrower than
    admin, but wide enough to actually run the POS capture flow:
    POST /api/orders, POST /api/order-drafts and PUT /api/orders/<id> need
    orders.capture. Everything admin-only (review, inventario,
    order delete) must still 403 it, same as production."""

    def test_lands_on_the_point_of_sale_not_records(self, client, punto_venta_credentials):
        username, password = punto_venta_credentials
        assert log_in(client, username, password).status_code == 200
        resp2 = client.get("/")
        assert urlparse(resp2.headers["Location"]).path == "/orders/new"

    def test_nav_shows_registrar_but_not_admin_only_links(self, punto_venta_client, clean_db):
        resp = punto_venta_client.get("/records/search-pdf")
        html = resp.data.decode()
        assert '<a href="/orders/new" class="">Registrar</a>' in html
        assert "/ingest" not in html
        assert 'href="/orders/duplicates"' not in html
        assert 'href="/inventory"' not in html
        assert 'href="/prices"' not in html
        assert 'href="/customers"' not in html

    def test_flask_no_longer_serves_the_old_point_of_sale(self, punto_venta_client, clean_db):
        """nginx redirects /ingest and /ingest/pdf to /orders/new (deploy/nginx/routes/pos.conf)."""
        assert punto_venta_client.get("/ingest").status_code == 404
        assert punto_venta_client.get("/ingest/pdf").status_code == 404

    def test_can_draft_an_order_from_a_pedido(self, punto_venta_client, clean_db):
        resp = punto_venta_client.post(
            "/api/order-drafts", data={"file": (io.BytesIO(build_pedido_pdf()), "pedido.pdf")},
            content_type="multipart/form-data", headers=XHR,
        )
        assert resp.status_code == 200

    def test_can_save_an_order(self, punto_venta_client, clean_db):
        resp = punto_venta_client.post("/api/orders", headers=XHR, json={
            "payment_method": "EFECTIVO",
            "order_number": "7000", "order_date": "2026-01-01", "requested_by": "PEDRO",
            "customer": {"document_type": "CÉDULA", "document_number": "1000000001"},
            "lines": [{"line_type": "placa", "plate_type": "CARRO PARTICULAR", "plate_number": "PTV100",
                       "city": "BOGOTA"}],
        })
        assert resp.status_code == 201

    def test_duplicates_review_is_forbidden(self, punto_venta_client):
        assert punto_venta_client.get("/api/plates?possible_duplicate=true").status_code == 403

    def test_inventory_is_forbidden(self, punto_venta_client):
        assert punto_venta_client.get("/api/inventory").status_code == 403

    def test_blank_preparation_is_forbidden(self, punto_venta_client):
        assert punto_venta_client.post("/api/blank-preparations", json={}, headers=XHR).status_code == 403

class TestDuplicatesNav:
    """/orders/duplicates (the Next.js review) is in the menu only with
    duplicates.review."""

    def test_nav_link_shown_with_the_permission(self, authenticated_client, clean_db):
        html = authenticated_client.get("/records/search-pdf").data.decode()
        assert 'href="/orders/duplicates"' in html and ">Revisión</a>" in html

    def test_nav_link_hidden_without_it(self, produccion_client):
        assert 'href="/orders/duplicates"' not in produccion_client.get("/records/search-pdf").data.decode()

    def test_the_flask_screen_is_gone(self, authenticated_client, clean_db):
        assert authenticated_client.get("/review").status_code == 404


class TestDeclarationsNav:
    """/declarations (the Next.js screen) is for admin + point_of_sale only;
    never the read-only role, whose API calls get 403 (tests/api)."""

    def test_nav_link_hidden_for_production(self, produccion_client):
        assert 'href="/declarations"' not in produccion_client.get("/records/search-pdf").data.decode()

    def test_the_flask_screen_is_gone(self, authenticated_client, clean_db):
        assert authenticated_client.get("/declaraciones").status_code == 404

    def test_nav_link_shown_for_point_of_sale(self, punto_venta_client, clean_db):
        assert 'href="/declarations"' in punto_venta_client.get("/records/search-pdf").data.decode()

    def test_nav_link_shown_for_admin(self, authenticated_client, clean_db):
        assert 'href="/declarations"' in authenticated_client.get("/records/search-pdf").data.decode()
