"""Integration tests for the read-only /produccion/<id> order detail, its
declaration photos and the production-status badge on the declaration and
order screens.

Contract under test:
- `production.view` (admin, production, point_of_sale) opens the detail and
  the declaration photos linked to the order; nothing under /produccion
  serves the signature or the notarized PDF.
- the Jinja board and its advance / undo routes are gone: the board is the
  Next.js /production screen, and the steps go through the JSON API
  (tests/api/test_production_api.py covers their rules).
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

import pytest

from app.declarations import repository as declarations_repository
from app.orders import repository as orders_repository
from app.production import repository as production_repository
from tests.web._helpers import make_row
from tests.web.test_declarations import JPEG, _approved, _attend, _with_photos

DETAIL_PREFIX = "/produccion"


@pytest.fixture
def uploads(tmp_path, monkeypatch):
    monkeypatch.setenv("UPLOADS_DIR", str(tmp_path))
    return tmp_path


def _detail(order_id: int) -> str:
    return f"{DETAIL_PREFIX}/{order_id}"


def _order(db_conn, order_number: str = "8001", plate_number: str = "ABC123") -> int:
    """An order with one priced and paid plate (the detail must hide both)."""
    row = make_row(
        order_number=order_number, order_date=date(2026, 9, 3), requested_by="TRANSITOS SAS",
        plate_number=plate_number, unit_price=Decimal("1954000"), payment_method="EFECTIVO",
        receipt_type="FACTURA", receipt_number="R-555",
    )
    order_id = orders_repository.insert_order(db_conn, row=row, customer_id=None, created_by=None)
    orders_repository.insert_plate(db_conn, order_id=order_id, row=row, is_possible_duplicate=False)
    return order_id


class TestRetiredBoard:
    def test_the_board_and_its_step_routes_are_not_served(self, produccion_client, db_conn):
        order_id = _order(db_conn)
        assert produccion_client.get("/produccion").status_code == 404
        for action in ("advance", "undo"):
            resp = produccion_client.post(f"{_detail(order_id)}/{action}", data={"expected_status": "pending"})
            assert resp.status_code in (404, 405)
        assert production_repository.get_production_status(db_conn, order_id) == "pending"

    def test_the_detail_is_read_only_and_links_back_to_the_next_board(self, produccion_client, db_conn):
        order_id = _order(db_conn)
        resp = produccion_client.get(_detail(order_id))
        assert resp.status_code == 200
        html = resp.data.decode()
        assert "/advance" not in html and "/undo" not in html
        assert 'name="expected_status"' not in html
        for label in ("Empezar realización", "Marcar lista para entregar", "Marcar entregada",
                      "Deshacer último cambio"):
            assert label not in html
        assert '<a class="back" href="/production">' in html

    def test_the_history_lists_each_step(self, produccion_client, db_conn):
        order_id = _order(db_conn)
        assert "Sin cambios todavía." in produccion_client.get(_detail(order_id)).data.decode()
        assert production_repository.set_production_status(
            db_conn, order_id, from_status="pending", to_status="in_progress", user_id=None,
        )
        html = produccion_client.get(_detail(order_id)).data.decode()
        assert "Por realizar → En realización" in html

    def test_unknown_order_is_404(self, produccion_client, db_conn):
        assert produccion_client.get(_detail(999999)).status_code == 404


class TestDetailAndPhotos:
    def test_detail_shows_order_plates_and_declaration_without_prices_or_private_files(
        self, produccion_client, db_conn, uploads,
    ):
        declaration_id, _card_id, _names = _with_photos(db_conn, uploads)
        order_id = _order(db_conn)
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        resp = produccion_client.get(_detail(order_id))
        assert resp.status_code == 200
        html = resp.data.decode()
        assert "Orden 8001" in html and "prod-pending" in html
        assert "Datos de la orden" in html and "TRANSITOS SAS" in html
        assert "CARRO PARTICULAR" in html and "ABC123" in html          # plate type, number and material
        assert f"Declaración #{declaration_id}" in html
        assert "MARIA LOPEZ" in html and "1020304050" in html           # declarant name and document
        assert "LIC-001" in html and "CHA1" in html                     # card transit licence and chassis
        assert f"/produccion/{order_id}/declarations/{declaration_id}/file/id_front" in html
        assert "/photo/used_plates" in html
        assert "/file/signature" not in html and "notarized_pdf" not in html
        assert "$1.954.000" not in html and "$" not in html
        assert "EFECTIVO" not in html and "R-555" not in html and "FACTURA" not in html

    def test_photo_routes_serve_only_a_declaration_linked_to_the_order(
        self, produccion_client, db_conn, uploads,
    ):
        declaration_id, card_id, _ = _with_photos(db_conn, uploads)
        other_id, other_card_id, _ = _with_photos(db_conn, uploads)
        order_id = _order(db_conn, "8001")
        other_order_id = _order(db_conn, "8002", "XYZ987")
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        declarations_repository.set_declaration_production_order(db_conn, other_id, other_order_id)
        base = f"{_detail(order_id)}/declarations/{declaration_id}"

        for url in (f"{base}/file/id_front", f"{base}/cards/{card_id}/photo/front"):
            resp = produccion_client.get(url)
            assert (resp.status_code, resp.mimetype, resp.data) == (200, "image/jpeg", JPEG)
            assert resp.headers["Cache-Control"] == "no-store"
            assert resp.headers["X-Content-Type-Options"] == "nosniff"

        other = f"{_detail(order_id)}/declarations/{other_id}"
        assert produccion_client.get(f"{other}/file/id_front").status_code == 404
        assert produccion_client.get(f"{other}/cards/{other_card_id}/photo/front").status_code == 404
        assert produccion_client.get(f"{base}/cards/{other_card_id}/photo/front").status_code == 404
        assert produccion_client.get(f"{base}/cards/{card_id}/photo/side").status_code == 404
        for kind in ("signature", "notarized_pdf", "bogus"):
            assert produccion_client.get(f"{base}/file/{kind}").status_code == 404

    def test_a_missing_photo_file_is_404(self, produccion_client, db_conn, uploads):
        declaration_id, _, names = _with_photos(db_conn, uploads)
        order_id = _order(db_conn)
        declarations_repository.set_declaration_production_order(db_conn, declaration_id, order_id)
        (uploads / names["id_front"]).unlink()
        url = f"{_detail(order_id)}/declarations/{declaration_id}/file/id_front"
        assert produccion_client.get(url).status_code == 404


class TestBadges:
    def _attended_in_progress(self, db_conn) -> tuple[int, int]:
        declaration_id = _approved(db_conn)
        order_id = _attend(db_conn, declaration_id)
        assert production_repository.set_production_status(
            db_conn, order_id, from_status="pending", to_status="in_progress", user_id=None,
        )
        return declaration_id, order_id

    def test_declarations_list_and_detail_show_the_production_status(self, authenticated_client, db_conn):
        declaration_id, _ = self._attended_in_progress(db_conn)
        html = authenticated_client.get("/declaraciones?stage=attended").data.decode()
        assert "En realización" in html and "prod-in_progress" in html
        html = authenticated_client.get(f"/declaraciones/{declaration_id}").data.decode()
        assert "Estado en producción:" in html and "En realización" in html and "prod-in_progress" in html

    def test_declarations_list_reads_the_statuses_in_one_query(self, authenticated_client, db_conn, monkeypatch):
        self._attended_in_progress(db_conn)
        second = _approved(db_conn, name="BETO ATENDIDO", plate="BBB222")
        _attend(db_conn, second, "7002")
        calls = []
        original = production_repository.production_statuses_for_orders

        def spy(conn, order_ids):
            calls.append(set(order_ids))
            return original(conn, order_ids)

        monkeypatch.setattr(production_repository, "production_statuses_for_orders", spy)
        html = authenticated_client.get("/declaraciones?stage=attended").data.decode()
        assert len(calls) == 1 and len(calls[0]) == 2
        assert "prod-in_progress" in html and "prod-pending" in html

    def test_record_detail_shows_the_status_and_links_to_the_board(self, authenticated_client, db_conn):
        _, order_id = self._attended_in_progress(db_conn)
        html = authenticated_client.get(f"/records/{order_id}/edit").data.decode()
        assert "Estado en producción:" in html and "En realización" in html
        assert f'href="/produccion/{order_id}"' in html and "Ver en Producción" in html

    def test_record_detail_read_only_view_shows_the_status(self, produccion_client, db_conn):
        _, order_id = self._attended_in_progress(db_conn)
        html = produccion_client.get(f"/records/{order_id}/edit").data.decode()
        assert "Estado en producción:" in html and "prod-in_progress" in html
        assert f'href="/produccion/{order_id}"' in html
