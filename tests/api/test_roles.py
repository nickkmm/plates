"""Cross-cutting role-based access tests. TestProduccionRole and
TestPuntoVentaRole each assert one role's access across several APIs at once
(orders/plates/inventory) in the same test class, so they get their own file
instead of one API's.

Needs both an authenticated client and a real Postgres connection
(`db_conn`/`clean_db`) -- see tests/api/_helpers.py's module
docstring for the full separate-connection-per-checkout caveat."""

from __future__ import annotations

import io

from tests.api._helpers import XHR, log_in, permissions
from tests.pdf_fixtures import build_pedido_pdf

ADMIN_ONLY = {"duplicates.review", "inventory.manage", "pricing.manage", "customers.manage"}


class TestProduccionRole:
    """The read-only 'production' role (see app.shared.auth.permission_required)
    may only reach the small consult-only allowlist -- the orders reads under
    records.view -- and must be default-denied (403) everywhere else that
    writes or otherwise isn't a pure lookup. These tests never touch the DB
    for the 403 assertions: the permission check runs before any view body,
    so an empty/garbage body is enough to prove the request never reached
    the handler.
    """

    def test_the_orders_list_returns_200(self, produccion_client):
        assert produccion_client.get("/api/orders").status_code == 200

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

    def test_has_no_full_access_only_permission(self, produccion_client):
        assert not permissions(produccion_client) & (ADMIN_ONLY | {"orders.capture", "declarations.review"})

    def test_admin_client_is_unaffected_full_access_regression_guard(
        self, authenticated_client, clean_db
    ):
        """The existing admin-role fixture must still get through everywhere
        -- the role gate must not accidentally narrow full access."""
        assert authenticated_client.get("/api/orders/cities").status_code == 200
        assert authenticated_client.get("/api/plates?possible_duplicate=true").status_code == 200
        assert authenticated_client.get("/api/inventory").status_code == 200
        assert authenticated_client.get("/api/orders").status_code == 200
        assert {"duplicates.review", "declarations.review"} <= permissions(authenticated_client)


class TestPuntoVentaRole:
    """'point_of_sale' is narrower than admin, but wide enough to actually
    run the POS capture flow: POST /api/orders, POST /api/order-drafts and
    PUT /api/orders/<id> need orders.capture. Everything admin-only (review,
    inventory, order delete) must still 403 it, same as production."""

    def test_may_open_the_point_of_sale_and_the_declarations(self, client, punto_venta_credentials):
        username, password = punto_venta_credentials
        assert log_in(client, username, password).status_code == 200
        assert {"orders.capture", "declarations.review"} <= permissions(client)

    def test_has_no_admin_only_permission(self, punto_venta_client, clean_db):
        assert not permissions(punto_venta_client) & ADMIN_ONLY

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
