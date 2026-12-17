"""Integration tests for the retired Flask production detail and the
production-status badge on the order screen.

Contract under test:
- no Flask URL starts with /produccion: the order detail is the panel of the
  Next.js /production screen (nginx redirects /produccion/<id> to
  /production?order=<id>), and its old photo URLs answer 404 from Flask.
- the record detail shows the order's production status and links to the
  order panel.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from app.orders import repository as orders_repository
from app.production import repository as production_repository
from app.web.app import app as flask_app
from tests.declaration_fixtures import _approved, _attend
from tests.web._helpers import make_row


def _order(db_conn, order_number: str = "8001", plate_number: str = "ABC123") -> int:
    row = make_row(
        order_number=order_number, order_date=date(2026, 9, 3), requested_by="TRANSITOS SAS",
        plate_number=plate_number, unit_price=Decimal("1954000"), payment_method="EFECTIVO",
    )
    order_id = orders_repository.insert_order(db_conn, row=row, customer_id=None, created_by=None)
    orders_repository.insert_plate(db_conn, order_id=order_id, row=row, is_possible_duplicate=False)
    return order_id


class TestRetiredDetail:
    def test_no_flask_url_starts_with_produccion(self):
        assert [rule.rule for rule in flask_app.url_map.iter_rules() if rule.rule.startswith("/produccion")] == []

    def test_the_detail_and_its_photo_urls_are_404(self, produccion_client, db_conn):
        order_id = _order(db_conn)
        declaration_id = _approved(db_conn)
        base = f"/produccion/{order_id}"
        for url in (
            base, f"{base}/declarations/{declaration_id}/file/id_front",
            f"{base}/declarations/{declaration_id}/cards/1/photo/front",
        ):
            assert produccion_client.get(url).status_code == 404, url

    def test_the_board_and_its_step_routes_are_not_served(self, produccion_client, db_conn):
        order_id = _order(db_conn)
        assert produccion_client.get("/produccion").status_code == 404
        for action in ("advance", "undo"):
            resp = produccion_client.post(f"/produccion/{order_id}/{action}", data={"expected_status": "pending"})
            assert resp.status_code in (404, 405)
        assert production_repository.get_production_status(db_conn, order_id) == "pending"


class TestBadges:
    def _attended_in_progress(self, db_conn) -> tuple[int, int]:
        declaration_id = _approved(db_conn)
        order_id = _attend(db_conn, declaration_id)
        assert production_repository.set_production_status(
            db_conn, order_id, from_status="pending", to_status="in_progress", user_id=None,
        )
        return declaration_id, order_id

    def test_record_detail_shows_the_status_and_links_to_the_board(self, authenticated_client, db_conn):
        _, order_id = self._attended_in_progress(db_conn)
        html = authenticated_client.get(f"/records/{order_id}/edit").data.decode()
        assert "Estado en producción:" in html and "En realización" in html
        assert f'href="/production?order={order_id}"' in html and "Ver en Producción" in html

    def test_record_detail_read_only_view_shows_the_status(self, produccion_client, db_conn):
        _, order_id = self._attended_in_progress(db_conn)
        html = produccion_client.get(f"/records/{order_id}/edit").data.decode()
        assert "Estado en producción:" in html and "prod-in_progress" in html
        assert f'href="/production?order={order_id}"' in html
