"""Integration tests for the removed /records pages: GET /records and GET
/records/<id> (the Next.js /orders list and its panel), the order edit page
with its save and delete (the /orders panel, on PUT and DELETE
/api/orders/<id>) and the search by file /records/search-pdf (the
*Buscar por archivo* panel of /orders, on POST /api/plate-lookups). No Flask
route is left under /records.

Needs both an authenticated client and a real Postgres connection
(`db_conn`/`clean_db`) -- see tests/web/_helpers.py's module
docstring for the full separate-connection-per-checkout caveat."""

from __future__ import annotations

from datetime import date

from app.web.app import app
from tests.web._helpers import _insert_order


class TestRemovedPages:
    """The list, the old detail URL and the edit page moved to the Next.js
    /orders screen; nginx answers the old URLs with redirects, Flask no longer
    serves them."""

    def test_the_list_is_gone(self, authenticated_client):
        assert authenticated_client.get("/records").status_code in (404, 405)

    def test_the_old_detail_url_is_gone(self, authenticated_client, db_conn):
        order_id = _insert_order(db_conn, order_number="2600", order_date=date(2026, 1, 1),
                                    requested_by="PEDRO")
        db_conn.commit()
        assert authenticated_client.get(f"/records/{order_id}").status_code in (404, 405)

    def test_the_edit_page_its_save_and_the_delete_are_gone(self, authenticated_client, db_conn):
        order_id = _insert_order(db_conn, order_number="2601", order_date=date(2026, 1, 1),
                                    requested_by="PEDRO")
        db_conn.commit()
        assert authenticated_client.get(f"/records/{order_id}/edit").status_code in (404, 405)
        assert authenticated_client.post(f"/records/{order_id}/save", data={}).status_code in (404, 405)
        assert authenticated_client.post("/records/delete", data={"order_id": str(order_id)}).status_code in (404, 405)

    def test_the_search_by_file_is_gone(self, authenticated_client):
        assert authenticated_client.get("/records/search-pdf").status_code == 404
        assert authenticated_client.post("/records/search-pdf", data={}).status_code == 404

    def test_no_flask_route_is_left_under_records(self):
        assert [rule.rule for rule in app.url_map.iter_rules() if rule.rule.startswith("/records")] == []
