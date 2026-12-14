"""Integration tests for the JSON roles and permissions API
(app/auth/roles_api.py).

The contract under test:
- GET /api/permissions lists the catalog by code and label, in
  repository.list_permissions order.
- GET /api/roles lists every role by name and label, with whether it is a
  system role, its user count and its permission count (the catalog size
  for admin), in repository.list_roles order (system roles first, then by
  label), custom roles included, and nothing else about a role.
- POST /api/roles creates a custom role; GET, PATCH and DELETE
  /api/roles/<name> read, change and delete one. The rules and messages are
  app/auth/service.py's, plus: an
  unknown permission code is refused, admin is read-only and a system
  role's label can't change.
- Changing a role's permission set revokes its holders' refresh tokens; a
  label-only change or an empty PATCH doesn't.
- Every endpoint needs users.manage: 401 without a token, 403 for
  production; the writes need X-Requested-With.
- Every answer carries Cache-Control: no-store.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import logging

import psycopg
import pytest

from app.auth import repository
from app.auth.permissions import PERMISSION_CODES
from app.web.app import app as flask_app
from tests.api._helpers import XHR, api_login, api_post
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_PASSWORD,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)

URL = "/api/roles"
PERMISSIONS_URL = "/api/permissions"
DETAIL_KEYS = {"name", "label", "is_system", "user_count", "permissions"}


def _url(name: str) -> str:
    return f"{URL}/{name}"


def _create(client, body, headers=XHR):
    return client.post(URL, json=body, headers=headers)


def _patch(client, name: str, body, headers=XHR):
    return client.patch(_url(name), json=body, headers=headers)


def _delete(client, name: str, headers=XHR):
    return client.delete(_url(name), headers=headers)


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"
    error = resp.get_json()["error"]
    assert error["code"] == code
    assert error["message"]
    return error


def _assert_field(resp, field: str, message: str) -> None:
    assert _assert_error(resp, 400, "invalid_fields")["fields"] == {field: message}


def _bodega(db_conn, permissions=("inventory.manage",)) -> str:
    repository.create_role(db_conn, name="custom_bodega", label="Bodega", permissions=list(permissions))
    db_conn.commit()
    return "custom_bodega"


def _user_id(db_conn, username: str) -> int:
    user = repository.get_user_by_username(db_conn, username)
    assert user is not None
    return user.id


def _signed_in_client(client, username: str, password: str):
    """Another test client (its own cookies), signed in as that user. Takes
    the `client` fixture so the test config (CSRF on, COOKIE_SECURE off) is set."""
    other = flask_app.test_client()
    assert api_login(other, username, password).status_code == 200
    return other


def _refresh(client):
    return api_post(client, "/api/auth/refresh")


@pytest.fixture
def admin(client, clean_db):
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
    return client


@pytest.fixture
def production(client, clean_db):
    assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
    return client


@pytest.fixture
def holder(admin, db_conn):
    """custom_bodega, held only by puntoventauser, who is signed in on a
    second client. Returns (role name, that client)."""
    name = _bodega(db_conn)
    repository.set_user_roles(db_conn, _user_id(db_conn, PUNTO_VENTA_USERNAME), [name])
    db_conn.commit()
    return name, _signed_in_client(admin, PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD)


class TestPermissions:
    def test_lists_the_catalog_in_display_order(self, admin, db_conn):
        resp = admin.get(PERMISSIONS_URL)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        items = resp.get_json()["items"]
        assert items == [{"code": p.code, "label": p.label} for p in repository.list_permissions(db_conn)]
        assert len(items) == len(PERMISSION_CODES)
        assert items[0] == {"code": "orders.capture", "label": "Registrar y editar órdenes"}


class TestList:
    def test_lists_every_role_with_its_label_in_list_roles_order(self, client, db_conn):
        _bodega(db_conn)
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200

        resp = client.get(URL)
        assert resp.status_code == 200
        items = resp.get_json()["items"]
        assert [(item["name"], item["label"]) for item in items] == [
            (r.name, r.label) for r in repository.list_roles(db_conn)
        ]
        assert ("custom_bodega", "Bodega") in [(item["name"], item["label"]) for item in items]
        assert ("production", "Producción") in [(item["name"], item["label"]) for item in items]

    def test_each_role_has_its_system_flag_and_counts(self, admin, db_conn):
        _bodega(db_conn, permissions=("inventory.manage", "records.view"))
        repository.set_user_roles(db_conn, _user_id(db_conn, PUNTO_VENTA_USERNAME), ["custom_bodega"])
        db_conn.commit()

        items = {item["name"]: item for item in admin.get(URL).get_json()["items"]}
        assert items["custom_bodega"] == {
            "name": "custom_bodega", "label": "Bodega", "is_system": False, "user_count": 1, "permission_count": 2,
        }
        assert items["admin"]["is_system"] is True
        assert items["admin"]["permission_count"] == len(PERMISSION_CODES)

    def test_each_role_has_only_its_list_fields(self, client, clean_db):
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        items = client.get(URL).get_json()["items"]
        assert items
        assert all(
            set(item) == {"name", "label", "is_system", "user_count", "permission_count"} for item in items
        )

    def test_answer_is_not_cached(self, client, clean_db):
        assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200
        assert client.get(URL).headers["Cache-Control"] == "no-store"


class TestDetail:
    def test_system_role(self, admin, db_conn):
        role = repository.get_role(db_conn, "production")
        assert role is not None
        resp = admin.get(_url("production"))
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        assert resp.get_json() == {
            "name": "production", "label": "Producción", "is_system": True, "user_count": role.user_count,
            "permissions": sorted(role.permissions),
        }
        assert role.user_count == 1
        assert role.permissions

    def test_admin_has_every_catalog_code(self, admin, db_conn):
        with db_conn.cursor() as cur:
            cur.execute("DELETE FROM role_permissions WHERE role = 'admin' AND permission = 'records.view'")
        db_conn.commit()
        body = admin.get(_url("admin")).get_json()
        assert body["permissions"] == sorted(PERMISSION_CODES)
        assert body["is_system"] is True

    def test_custom_role(self, admin, db_conn):
        _bodega(db_conn, ["users.manage", "inventory.manage"])
        assert admin.get(_url("custom_bodega")).get_json() == {
            "name": "custom_bodega", "label": "Bodega", "is_system": False, "user_count": 0,
            "permissions": ["inventory.manage", "users.manage"],
        }

    def test_unknown_name_is_404(self, admin):
        _assert_error(admin.get(_url("nope")), 404, "not_found")


class TestCreate:
    def test_creates_a_custom_role(self, admin, db_conn):
        resp = _create(admin, {"label": "  Bodega ", "permissions": ["inventory.manage", "inventory.manage"]})
        assert resp.status_code == 201
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == DETAIL_KEYS
        assert body["name"].startswith("custom_")
        assert (body["label"], body["is_system"], body["user_count"], body["permissions"]) == (
            "Bodega", False, 0, ["inventory.manage"],
        )
        stored = repository.get_role(db_conn, body["name"])
        assert stored is not None
        assert (stored.label, stored.is_system) == ("Bodega", False)
        assert stored.permissions == ["inventory.manage"]

    def test_permissions_are_sorted(self, admin):
        resp = _create(admin, {"label": "Bodega", "permissions": ["users.manage", "inventory.manage"]})
        assert resp.get_json()["permissions"] == ["inventory.manage", "users.manage"]

    @pytest.mark.parametrize("label", ["", "   ", "x" * 61])
    def test_bad_label(self, admin, db_conn, label):
        resp = _create(admin, {"label": label, "permissions": ["inventory.manage"]})
        _assert_field(resp, "label", "Escribe el nombre del rol.")
        assert len(repository.list_roles(db_conn)) == 3

    def test_no_permission(self, admin):
        resp = _create(admin, {"label": "Bodega", "permissions": []})
        _assert_field(resp, "permissions", "Marca al menos un permiso.")

    def test_unknown_permission_writes_nothing(self, admin, db_conn):
        before = repository.list_roles(db_conn)
        resp = _create(admin, {"label": "Bodega", "permissions": ["inventory.manage", "nope.code"]})
        _assert_field(resp, "permissions", "Elige un permiso válido.")
        assert repository.list_roles(db_conn) == before

    def test_unknown_permission_is_checked_before_the_label(self, admin):
        resp = _create(admin, {"label": "", "permissions": ["nope.code"]})
        _assert_field(resp, "permissions", "Elige un permiso válido.")

    @pytest.mark.parametrize("label", ["producción", "PRODUCCION", "punto de venta"])
    def test_duplicate_label_ignoring_case_and_accents(self, admin, label):
        resp = _create(admin, {"label": label, "permissions": ["inventory.manage"]})
        assert _assert_error(resp, 409, "role_label_exists")["message"] == "Ya existe un rol con ese nombre."

    @pytest.mark.parametrize(
        "body",
        [
            "texto",
            ["Bodega"],
            {"permissions": ["inventory.manage"]},
            {"label": "Bodega"},
            {"label": 5, "permissions": ["inventory.manage"]},
            {"label": "Bodega", "permissions": "inventory.manage"},
            {"label": "Bodega", "permissions": ["inventory.manage"], "extra": 1},
            {"label": None, "permissions": ["inventory.manage"]},
        ],
        ids=[
            "string", "list", "no_label", "no_permissions", "label_type", "permissions_type", "unknown_key",
            "null",
        ],
    )
    def test_invalid_body(self, admin, db_conn, body):
        error = _assert_error(_create(admin, body), 400, "invalid_body")
        assert error["message"] == "No pudimos leer los datos del rol. Recarga la página e intenta de nuevo."
        assert len(repository.list_roles(db_conn)) == 3

    def test_unique_violation_is_409(self, admin, monkeypatch):
        def _raise(*args, **kwargs):
            raise psycopg.errors.UniqueViolation()

        monkeypatch.setattr(repository, "create_role", _raise)
        resp = _create(admin, {"label": "Bodega", "permissions": ["inventory.manage"]})
        _assert_error(resp, 409, "role_label_exists")


class TestUpdate:
    def test_admin_is_read_only(self, admin, db_conn):
        before = repository.get_role(db_conn, "admin")
        for body in ({}, {"permissions": ["records.view"]}, {"label": "Jefe"}):
            error = _assert_error(_patch(admin, "admin", body), 409, "admin_role_read_only")
            assert error["message"] == (
                "El rol de administrador siempre tiene todos los permisos y no se puede cambiar."
            )
        assert repository.get_role(db_conn, "admin") == before

    def test_system_role_permissions_change(self, admin, db_conn):
        resp = _patch(admin, "production", {"permissions": ["records.view", "production.manage"]})
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert body["permissions"] == ["production.manage", "records.view"]
        assert body["label"] == "Producción"
        stored = repository.get_role(db_conn, "production")
        assert stored is not None
        assert stored.permissions == ["production.manage", "records.view"]

    def test_system_role_label_cannot_change(self, admin, db_conn):
        before = repository.get_role(db_conn, "production")
        resp = _patch(admin, "production", {"label": "Taller", "permissions": ["records.view"]})
        _assert_field(resp, "label", "No se puede cambiar el nombre de un rol del sistema.")
        assert repository.get_role(db_conn, "production") == before

    def test_system_role_accepts_its_own_label(self, admin):
        resp = _patch(admin, "production", {"label": "Producción", "permissions": ["records.view"]})
        assert resp.status_code == 200
        assert resp.get_json()["permissions"] == ["records.view"]

    def test_custom_role_changes_label_and_permissions(self, admin, db_conn):
        _bodega(db_conn)
        resp = _patch(admin, "custom_bodega", {"label": " Almacén ", "permissions": ["users.manage"]})
        assert resp.status_code == 200
        assert resp.get_json() == {
            "name": "custom_bodega", "label": "Almacén", "is_system": False, "user_count": 0,
            "permissions": ["users.manage"],
        }

    def test_omitted_keys_keep_their_value(self, admin, db_conn):
        _bodega(db_conn)
        body = _patch(admin, "custom_bodega", {"label": "Almacén"}).get_json()
        assert body["permissions"] == ["inventory.manage"]
        body = _patch(admin, "custom_bodega", {"permissions": ["users.manage"]}).get_json()
        assert body["label"] == "Almacén"
        body = _patch(admin, "custom_bodega", {}).get_json()
        assert (body["label"], body["permissions"]) == ("Almacén", ["users.manage"])

    def test_unknown_name_is_404(self, admin):
        _assert_error(_patch(admin, "nope", {"label": ""}), 404, "not_found")

    @pytest.mark.parametrize("label", ["", "x" * 61])
    def test_bad_label(self, admin, db_conn, label):
        _bodega(db_conn)
        _assert_field(_patch(admin, "custom_bodega", {"label": label}), "label", "Escribe el nombre del rol.")

    def test_no_permission(self, admin, db_conn):
        _bodega(db_conn)
        resp = _patch(admin, "custom_bodega", {"permissions": []})
        _assert_field(resp, "permissions", "Marca al menos un permiso.")

    def test_unknown_permission_writes_nothing(self, admin, db_conn):
        _bodega(db_conn)
        resp = _patch(admin, "custom_bodega", {"label": "Almacén", "permissions": ["nope.code"]})
        _assert_field(resp, "permissions", "Elige un permiso válido.")
        stored = repository.get_role(db_conn, "custom_bodega")
        assert stored is not None
        assert (stored.label, stored.permissions) == ("Bodega", ["inventory.manage"])

    def test_duplicate_label(self, admin, db_conn):
        _bodega(db_conn)
        resp = _patch(admin, "custom_bodega", {"label": "producción"})
        assert _assert_error(resp, 409, "role_label_exists")["message"] == "Ya existe un rol con ese nombre."

    def test_own_label_in_another_case_is_not_a_duplicate(self, admin, db_conn):
        _bodega(db_conn)
        assert _patch(admin, "custom_bodega", {"label": "BODEGA"}).get_json()["label"] == "BODEGA"

    @pytest.mark.parametrize(
        "body",
        ["texto", ["Bodega"], {"label": 5}, {"permissions": "users.manage"}, {"extra": 1}, {"label": None},
         {"permissions": None}],
        ids=[
            "string", "list", "label_type", "permissions_type", "unknown_key", "null_label",
            "null_permissions",
        ],
    )
    def test_invalid_body(self, admin, db_conn, body):
        _bodega(db_conn)
        _assert_error(_patch(admin, "custom_bodega", body), 400, "invalid_body")


class TestDelete:
    def test_deletes_an_unused_custom_role(self, admin, db_conn):
        _bodega(db_conn)
        resp = _delete(admin, "custom_bodega")
        assert resp.status_code == 204
        assert resp.get_data() == b""
        assert resp.headers["Cache-Control"] == "no-store"
        assert repository.get_role(db_conn, "custom_bodega") is None

    def test_system_role(self, admin, db_conn):
        error = _assert_error(_delete(admin, "production"), 409, "system_role")
        assert error["message"] == "No se puede eliminar un rol del sistema."
        assert repository.get_role(db_conn, "production") is not None

    def test_role_in_use(self, admin, db_conn):
        _bodega(db_conn)
        repository.assign_role(db_conn, _user_id(db_conn, PUNTO_VENTA_USERNAME), "custom_bodega")
        db_conn.commit()
        error = _assert_error(_delete(admin, "custom_bodega"), 409, "role_in_use")
        assert error["message"] == "No se puede eliminar un rol con usuarios asignados."
        assert repository.get_role(db_conn, "custom_bodega") is not None

    def test_foreign_key_violation_is_role_in_use(self, admin, db_conn, monkeypatch):
        _bodega(db_conn)

        def _raise(*args, **kwargs):
            raise psycopg.errors.ForeignKeyViolation()

        monkeypatch.setattr(repository, "delete_role", _raise)
        _assert_error(_delete(admin, "custom_bodega"), 409, "role_in_use")

    def test_unknown_name_is_404(self, admin):
        _assert_error(_delete(admin, "nope"), 404, "not_found")


class TestRevocation:
    def test_permission_change_ends_the_holders_refresh(self, admin, holder):
        name, target_client = holder
        assert _refresh(target_client).status_code == 200
        assert _patch(admin, name, {"permissions": ["records.view", "users.manage"]}).status_code == 200
        _assert_error(_refresh(target_client), 401, "not_authenticated")
        resp = api_login(flask_app.test_client(), PUNTO_VENTA_USERNAME, PUNTO_VENTA_PASSWORD)
        assert resp.status_code == 200
        assert sorted(resp.get_json()["permissions"]) == ["records.view", "users.manage"]

    @pytest.mark.parametrize(
        "body", [{}, {"label": "Almacén"}, {"permissions": ["inventory.manage", "inventory.manage"]}],
        ids=["empty", "label_only", "same_permissions"],
    )
    def test_patch_that_keeps_the_permissions_keeps_the_refresh(self, admin, holder, body):
        name, target_client = holder
        assert _patch(admin, name, body).status_code == 200
        assert _refresh(target_client).status_code == 200

    def test_other_users_keep_their_refresh(self, admin, holder):
        name, _ = holder
        other = _signed_in_client(admin, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        assert _patch(admin, name, {"permissions": ["users.manage"]}).status_code == 200
        assert _refresh(other).status_code == 200


class TestLogging:
    def test_writes_are_logged_like_the_roles_screen(self, admin, caplog):
        caplog.set_level(logging.INFO)
        name = _create(admin, {"label": "Bodega", "permissions": ["inventory.manage"]}).get_json()["name"]
        assert _patch(admin, name, {"label": "Almacén"}).status_code == 200
        assert _delete(admin, name).status_code == 204

        log = "\n".join(r.getMessage() for r in caplog.records)
        assert f"role created: by=testuser role={name}" in log
        assert f"role updated: by=testuser role={name}" in log
        assert f"role deleted: by=testuser role={name}" in log


class TestAccess:
    def _requests(self, client, name: str):
        return {
            "permissions": client.get(PERMISSIONS_URL),
            "list": client.get(URL),
            "create": _create(client, {"label": "Otra", "permissions": ["records.view"]}),
            "detail": client.get(_url(name)),
            "patch": _patch(client, name, {"permissions": ["records.view"]}),
            "delete": _delete(client, name),
        }

    def test_without_a_token_every_endpoint_is_401(self, client, db_conn):
        name = _bodega(db_conn)
        for key, resp in self._requests(client, name).items():
            assert resp.status_code == 401, key
            _assert_error(resp, 401, "not_authenticated")

    def test_production_gets_403_everywhere(self, production, db_conn):
        name = _bodega(db_conn)
        before = repository.list_roles(db_conn)
        for key, resp in self._requests(production, name).items():
            assert resp.status_code == 403, key
            _assert_error(resp, 403, "forbidden")
        assert repository.list_roles(db_conn) == before

    def test_writes_without_requested_with_are_403(self, admin, db_conn):
        name = _bodega(db_conn)
        before = repository.list_roles(db_conn)
        for resp in (
            _create(admin, {"label": "Otra", "permissions": ["records.view"]}, headers={}),
            _patch(admin, name, {"permissions": ["records.view"]}, headers={}),
            _delete(admin, name, headers={}),
        ):
            _assert_error(resp, 403, "missing_requested_with")
        assert repository.list_roles(db_conn) == before
