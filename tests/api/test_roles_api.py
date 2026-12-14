"""Integration tests for the JSON roles API (app/auth/roles_api.py).

The contract under test:
- GET /api/roles lists every role by name and label, in
  repository.list_roles order (system roles first, then by label), custom
  roles included, and nothing else about a role.
- It needs users.manage: 401 without a token, 403 for production.
- Every answer carries Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from app.auth import repository
from tests.api._helpers import api_login
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME

URL = "/api/roles"


def _assert_error(resp, status: int, code: str) -> None:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"
    assert resp.get_json()["error"]["code"] == code


class TestList:
    def test_lists_every_role_with_its_label_in_list_roles_order(self, client, db_conn):
        repository.create_role(db_conn, name="custom_bodega", label="Bodega", permissions=["inventory.manage"])
        db_conn.commit()
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200

        resp = client.get(URL)
        assert resp.status_code == 200
        items = resp.get_json()["items"]
        assert items == [{"name": r.name, "label": r.label} for r in repository.list_roles(db_conn)]
        assert {"name": "custom_bodega", "label": "Bodega"} in items
        assert {"name": "production", "label": "Producción"} in items

    def test_each_role_has_only_name_and_label(self, client, clean_db):
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        items = client.get(URL).get_json()["items"]
        assert items
        assert all(set(item) == {"name", "label"} for item in items)

    def test_answer_is_not_cached(self, client, clean_db):
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        assert client.get(URL).headers["Cache-Control"] == "no-store"


class TestAccess:
    def test_without_a_token_is_401(self, client, clean_db):
        _assert_error(client.get(URL), 401, "not_authenticated")

    def test_production_gets_403(self, client, clean_db):
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
        _assert_error(client.get(URL), 403, "forbidden")
