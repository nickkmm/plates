"""Integration tests for the JSON users API (app/auth/users_api.py).

The contract under test:
- GET /api/users lists every user; POST /api/users creates one; GET and
  PATCH /api/users/<id> read one and change its roles or active flag; PUT
  /api/users/<id>/password sets its password. The rules and messages are
  app/auth/service.py's, the same as the /usuarios screen.
- A role change, a deactivation and a password change revoke the user's
  refresh tokens; a PATCH that changes nothing doesn't.
- Every endpoint needs users.manage; the writes need X-Requested-With.
- Every answer is JSON with Cache-Control: no-store and never carries the
  password hash.

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

import logging

import pytest
from werkzeug.security import generate_password_hash

from app.auth import repository
from app.web.app import app as flask_app
from tests.api._helpers import XHR, api_login, api_post
from tests.conftest import (
    PRODUCCION_PASSWORD,
    PRODUCCION_USERNAME,
    PUNTO_VENTA_USERNAME,
    TEST_PASSWORD,
    TEST_USERNAME,
)

LIST_URL = "/api/users"
USER_KEYS = {"id", "username", "roles", "active", "created_at"}
NEW_PASSWORD = "nuevaclave123"


def _url(user_id: int) -> str:
    return f"{LIST_URL}/{user_id}"


def _password_url(user_id: int) -> str:
    return f"{LIST_URL}/{user_id}/password"


def _create(client, body, headers=XHR):
    return client.post(LIST_URL, json=body, headers=headers)


def _patch(client, user_id: int, body, headers=XHR):
    return client.patch(_url(user_id), json=body, headers=headers)


def _put_password(client, user_id: int, body, headers=XHR):
    return client.put(_password_url(user_id), json=body, headers=headers)


def _new_body(**overrides) -> dict:
    body = {
        "username": "cajero.nuevo", "password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD,
        "roles": ["point_of_sale"],
    }
    body.update(overrides)
    return body


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status
    assert resp.content_type == "application/json"
    assert resp.headers["Cache-Control"] == "no-store"
    error = resp.get_json()["error"]
    assert error["code"] == code
    assert error["message"]
    return error


def _user(db_conn, username: str) -> repository.UserRecord:
    user = repository.get_user_by_username(db_conn, username)
    assert user is not None
    return user


def _usernames(db_conn) -> list[str]:
    return [u.username for u in repository.list_users(db_conn)]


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


class TestList:
    def test_lists_every_user_by_id(self, admin, db_conn):
        repository.update_user(db_conn, _user(db_conn, PUNTO_VENTA_USERNAME).id, active=False)
        resp = admin.get(LIST_URL)
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        items = resp.get_json()["items"]
        assert [item["username"] for item in items] == [TEST_USERNAME, PRODUCCION_USERNAME, PUNTO_VENTA_USERNAME]
        assert all(set(item) == USER_KEYS for item in items)
        assert [item["id"] for item in items] == sorted(item["id"] for item in items)
        assert items[0]["roles"] == ["admin"]
        assert [item["active"] for item in items] == [True, True, False]
        assert all(isinstance(item["created_at"], str) for item in items)


class TestDetail:
    def test_returns_the_user(self, admin, db_conn):
        target = _user(db_conn, PRODUCCION_USERNAME)
        resp = admin.get(_url(target.id))
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == USER_KEYS
        assert (body["id"], body["username"], body["roles"], body["active"]) == (
            target.id, PRODUCCION_USERNAME, ["production"], True,
        )

    def test_unknown_id_is_404(self, admin):
        _assert_error(admin.get(_url(999999)), 404, "not_found")


class TestCreate:
    def test_creates_a_user_who_can_sign_in(self, admin, db_conn):
        resp = _create(admin, _new_body(username="  cajero.nuevo ", roles=["point_of_sale", "production"]))
        assert resp.status_code == 201
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == USER_KEYS
        new_user = _user(db_conn, "cajero.nuevo")
        assert body["id"] == new_user.id
        assert body["username"] == "cajero.nuevo"
        assert body["roles"] == ["point_of_sale", "production"]
        assert body["active"] is True
        assert new_user.roles == ["point_of_sale", "production"]

        login = api_login(flask_app.test_client(), "cajero.nuevo", NEW_PASSWORD)
        assert login.status_code == 200
        assert login.get_json()["user"]["username"] == "cajero.nuevo"

    @pytest.mark.parametrize(
        ("overrides", "field", "message"),
        [
            ({"username": "ab"}, "username", "El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo."),
            ({"username": "con espacio"}, "username", "El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo."),
            ({"roles": []}, "roles", "Elige al menos un rol."),
            ({"roles": ["superuser"]}, "roles", "Elige un rol válido."),
            ({"password": "corta", "password_confirm": "corta"}, "password", "La contraseña debe tener al menos 10 caracteres."),
            ({"password_confirm": "otraclave123"}, "password_confirm", "Las contraseñas no coinciden."),
        ],
    )
    def test_invalid_field_is_400_and_nothing_written(self, admin, db_conn, overrides, field, message):
        before = _usernames(db_conn)
        error = _assert_error(_create(admin, _new_body(**overrides)), 400, "invalid_fields")
        assert error["fields"] == {field: message}
        assert _usernames(db_conn) == before

    def test_existing_username_is_409(self, admin, db_conn):
        before = _usernames(db_conn)
        error = _assert_error(_create(admin, _new_body(username=PRODUCCION_USERNAME)), 409, "username_exists")
        assert error["message"] == "Ese usuario ya existe."
        assert _usernames(db_conn) == before
        assert _user(db_conn, PRODUCCION_USERNAME).roles == ["production"]

    @pytest.mark.parametrize(
        "body",
        [
            ["cajero.nuevo"],
            "texto",
            {**_new_body(), "username": 3},
            {**_new_body(), "roles": "point_of_sale"},
            {**_new_body(), "active": True},
            {"username": "cajero.nuevo", "password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD},
        ],
    )
    def test_bad_body_is_400_invalid_body(self, admin, db_conn, body):
        before = _usernames(db_conn)
        _assert_error(_create(admin, body), 400, "invalid_body")
        assert _usernames(db_conn) == before

    def test_non_json_body_is_400_invalid_body(self, admin):
        resp = admin.post(LIST_URL, data="username=x", content_type="application/x-www-form-urlencoded", headers=XHR)
        _assert_error(resp, 400, "invalid_body")


class TestUpdate:
    def test_changes_the_roles_and_active_flag(self, admin, db_conn):
        target = _user(db_conn, PRODUCCION_USERNAME)
        resp = _patch(admin, target.id, {"roles": ["production", "point_of_sale"], "active": False})
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert set(body) == USER_KEYS
        assert (body["roles"], body["active"]) == (["point_of_sale", "production"], False)
        after = _user(db_conn, PRODUCCION_USERNAME)
        assert (after.roles, after.active) == (["point_of_sale", "production"], False)

    def test_two_roles_give_the_union_at_the_next_login(self, admin, db_conn):
        target = _user(db_conn, PRODUCCION_USERNAME)
        assert _patch(admin, target.id, {"roles": ["production", "point_of_sale"]}).status_code == 200
        user = _signed_in_client(admin, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        assert user.get("/records/search-pdf").status_code == 200
        assert user.get("/api/orders/cities").status_code == 200
        assert user.get(LIST_URL).status_code == 403

    def test_an_omitted_key_keeps_the_stored_value(self, admin, db_conn):
        target = _user(db_conn, PRODUCCION_USERNAME)
        assert _patch(admin, target.id, {"active": False}).status_code == 200
        assert _user(db_conn, PRODUCCION_USERNAME).roles == ["production"]
        assert _patch(admin, target.id, {"roles": ["point_of_sale"]}).status_code == 200
        after = _user(db_conn, PRODUCCION_USERNAME)
        assert (after.roles, after.active) == (["point_of_sale"], False)

    def test_an_empty_body_changes_nothing(self, admin, db_conn):
        target = _user(db_conn, PRODUCCION_USERNAME)
        resp = _patch(admin, target.id, {})
        assert resp.status_code == 200
        assert (resp.get_json()["roles"], resp.get_json()["active"]) == (["production"], True)

    @pytest.mark.parametrize(
        ("roles", "message"), [([], "Elige al menos un rol."), (["superuser"], "Elige un rol válido.")]
    )
    def test_bad_roles_are_400_invalid_fields(self, admin, db_conn, roles, message):
        target = _user(db_conn, PRODUCCION_USERNAME)
        error = _assert_error(_patch(admin, target.id, {"roles": roles}), 400, "invalid_fields")
        assert error["fields"] == {"roles": message}
        assert _user(db_conn, PRODUCCION_USERNAME).roles == ["production"]

    @pytest.mark.parametrize(
        "body",
        [{"active": "no"}, {"rol": ["admin"]}, {"roles": None}, {"active": None}, {"roles": "admin"}, ["admin"]],
    )
    def test_bad_body_is_400_invalid_body(self, admin, db_conn, body):
        target = _user(db_conn, PRODUCCION_USERNAME)
        _assert_error(_patch(admin, target.id, body), 400, "invalid_body")
        after = _user(db_conn, PRODUCCION_USERNAME)
        assert (after.roles, after.active) == (["production"], True)

    def test_admin_cannot_deactivate_themselves(self, admin, db_conn):
        me = _user(db_conn, TEST_USERNAME)
        error = _assert_error(_patch(admin, me.id, {"active": False}), 409, "cannot_deactivate_self")
        assert error["message"] == "No puedes desactivar tu propio usuario."
        assert _user(db_conn, TEST_USERNAME).active

    def test_admin_cannot_remove_their_own_admin_role(self, admin, db_conn):
        me = _user(db_conn, TEST_USERNAME)
        error = _assert_error(_patch(admin, me.id, {"roles": ["production"]}), 409, "cannot_remove_own_admin")
        assert error["message"] == "No puedes quitarte el rol de administrador."
        assert _user(db_conn, TEST_USERNAME).roles == ["admin"]

    def test_last_active_admin(self, client, db_conn):
        repository.create_user(
            db_conn, username="otro.admin", password_hash=generate_password_hash("otroclave123"), roles=["admin"],
        )
        db_conn.commit()
        other_admin = _signed_in_client(client, "otro.admin", "otroclave123")
        # The access token keeps users.manage, but the seeded admin is now the
        # only active admin, so the self rules don't apply and the count does.
        repository.update_user(db_conn, _user(db_conn, "otro.admin").id, active=False)
        db_conn.commit()
        seeded = _user(db_conn, TEST_USERNAME)
        for body in ({"active": False}, {"roles": ["production"]}):
            error = _assert_error(_patch(other_admin, seeded.id, body), 409, "last_active_admin")
            assert error["message"] == "Debe quedar al menos un administrador activo."
        after = _user(db_conn, TEST_USERNAME)
        assert (after.roles, after.active) == (["admin"], True)

    def test_unknown_id_is_404(self, admin):
        _assert_error(_patch(admin, 999999, {"active": False}), 404, "not_found")


class TestPassword:
    def test_sets_the_password(self, admin, db_conn):
        target = _user(db_conn, PRODUCCION_USERNAME)
        resp = _put_password(admin, target.id, {"password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD})
        assert resp.status_code == 204
        assert resp.get_data() == b""
        assert resp.headers["Cache-Control"] == "no-store"
        assert api_login(flask_app.test_client(), PRODUCCION_USERNAME, NEW_PASSWORD).status_code == 200
        assert api_login(flask_app.test_client(), PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 401

    @pytest.mark.parametrize(
        ("password", "confirm", "field", "message"),
        [
            ("corta", "corta", "password", "La contraseña debe tener al menos 10 caracteres."),
            (NEW_PASSWORD, "otraclave123", "password_confirm", "Las contraseñas no coinciden."),
        ],
    )
    def test_invalid_password_is_400(self, admin, db_conn, password, confirm, field, message):
        target = _user(db_conn, PRODUCCION_USERNAME)
        before = target.password_hash
        error = _assert_error(
            _put_password(admin, target.id, {"password": password, "password_confirm": confirm}), 400, "invalid_fields"
        )
        assert error["fields"] == {field: message}
        assert _user(db_conn, PRODUCCION_USERNAME).password_hash == before

    @pytest.mark.parametrize(
        "body", [{"password": NEW_PASSWORD}, {"password": 1234567890, "password_confirm": 1234567890}, "texto",
                 {"password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD, "otro": 1}],
    )
    def test_bad_body_is_400_invalid_body(self, admin, db_conn, body):
        target = _user(db_conn, PRODUCCION_USERNAME)
        _assert_error(_put_password(admin, target.id, body), 400, "invalid_body")
        assert _user(db_conn, PRODUCCION_USERNAME).password_hash == target.password_hash

    def test_unknown_id_is_404(self, admin):
        body = {"password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD}
        _assert_error(_put_password(admin, 999999, body), 404, "not_found")


class TestRevocation:
    @pytest.mark.parametrize(
        "change",
        [
            lambda admin, user_id: _patch(admin, user_id, {"roles": ["point_of_sale"]}),
            lambda admin, user_id: _patch(admin, user_id, {"active": False}),
            lambda admin, user_id: _put_password(
                admin, user_id, {"password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD}
            ),
        ],
        ids=["role_change", "deactivation", "password"],
    )
    def test_change_ends_the_users_refresh(self, admin, db_conn, change):
        target_client = _signed_in_client(admin, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        resp = change(admin, _user(db_conn, PRODUCCION_USERNAME).id)
        assert resp.status_code in (200, 204)
        _assert_error(_refresh(target_client), 401, "not_authenticated")

    @pytest.mark.parametrize("body", [{}, {"roles": ["production"], "active": True}])
    def test_patch_that_changes_nothing_keeps_the_refresh(self, admin, db_conn, body):
        target_client = _signed_in_client(admin, PRODUCCION_USERNAME, PRODUCCION_PASSWORD)
        assert _patch(admin, _user(db_conn, PRODUCCION_USERNAME).id, body).status_code == 200
        assert _refresh(target_client).status_code == 200


class TestNoHash:
    def test_no_response_carries_a_password_hash(self, admin, db_conn):
        target = _user(db_conn, PRODUCCION_USERNAME)
        responses = [
            admin.get(LIST_URL),
            admin.get(_url(target.id)),
            admin.get(_url(999999)),
            _create(admin, _new_body()),
            _create(admin, _new_body()),
            _create(admin, _new_body(username="ab")),
            _create(admin, "texto"),
            _patch(admin, target.id, {"roles": ["production", "point_of_sale"]}),
            _patch(admin, target.id, {"roles": []}),
            _patch(admin, _user(db_conn, TEST_USERNAME).id, {"active": False}),
            _put_password(admin, target.id, {"password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD}),
            _put_password(admin, target.id, {"password": "corta", "password_confirm": "corta"}),
        ]
        assert [r.status_code for r in responses] == [200, 200, 404, 201, 409, 400, 400, 200, 400, 409, 204, 400]
        hashes = [u.password_hash for u in repository.list_users(db_conn)]
        for resp in responses:
            text = resp.get_data(as_text=True)
            assert "password_hash" not in text
            assert not any(h in text for h in hashes)


class TestLogging:
    def test_writes_are_logged_like_the_usuarios_screen(self, admin, db_conn, caplog):
        caplog.set_level(logging.INFO)
        assert _create(admin, _new_body(roles=["production", "point_of_sale"])).status_code == 201
        new_id = _user(db_conn, "cajero.nuevo").id
        assert _patch(admin, new_id, {"roles": ["point_of_sale"]}).status_code == 200
        body = {"password": "otraclave123", "password_confirm": "otraclave123"}
        assert _put_password(admin, new_id, body).status_code == 204

        log = "\n".join(r.getMessage() for r in caplog.records)
        assert "user created: by=testuser user=cajero.nuevo roles=point_of_sale,production" in log
        assert "user updated: by=testuser user=cajero.nuevo roles=point_of_sale" in log
        assert "user password reset: by=testuser user=cajero.nuevo roles=point_of_sale" in log
        assert NEW_PASSWORD not in log
        assert "otraclave123" not in log


class TestAccess:
    def _requests(self, client, user_id: int):
        body = {"password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD}
        return {
            "list": client.get(LIST_URL),
            "create": _create(client, _new_body()),
            "detail": client.get(_url(user_id)),
            "patch": _patch(client, user_id, {"active": False}),
            "password": _put_password(client, user_id, body),
        }

    def test_without_a_token_every_endpoint_is_401(self, client, db_conn):
        for resp in self._requests(client, _user(db_conn, PRODUCCION_USERNAME).id).values():
            _assert_error(resp, 401, "not_authenticated")

    def test_production_gets_403_everywhere(self, production, db_conn):
        target = _user(db_conn, PUNTO_VENTA_USERNAME)
        for resp in self._requests(production, target.id).values():
            _assert_error(resp, 403, "forbidden")
        after = _user(db_conn, PUNTO_VENTA_USERNAME)
        assert (after.active, after.password_hash) == (True, target.password_hash)
        assert "cajero.nuevo" not in _usernames(db_conn)

    def test_writes_without_x_requested_with_are_403_and_change_nothing(self, admin, db_conn):
        target = _user(db_conn, PRODUCCION_USERNAME)
        body = {"password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD}
        for resp in (
            _create(admin, _new_body(), headers={}),
            _patch(admin, target.id, {"active": False}, headers={}),
            _put_password(admin, target.id, body, headers={}),
        ):
            _assert_error(resp, 403, "missing_requested_with")
        after = _user(db_conn, PRODUCCION_USERNAME)
        assert (after.active, after.password_hash) == (True, target.password_hash)
        assert "cajero.nuevo" not in _usernames(db_conn)
