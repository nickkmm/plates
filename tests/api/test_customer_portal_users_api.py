"""Integration tests of a customer's portal users API (issue #172):
GET/POST /api/customers/<id>/users and PATCH /api/customers/<id>/users/<user_id>
(app/customers/portal_users_api.py, writing through app/auth/portal_accounts.py).

Needs a real Postgres connection (`clean_db`/`db_conn`).
"""

from __future__ import annotations

from werkzeug.security import generate_password_hash

from app.auth import repository
from tests.api._helpers import XHR, api_login, api_post
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME

USERNAME = "muva.ops"
PASSWORD = "temporal12345"
NEW_PASSWORD = "nueva-clave-segura"
MSG_TYPE = (
    "Solo los clientes de tipo GESTOR, EMPRESA o TRÁNSITO pueden tener acceso al portal. "
    "Cambia el tipo del cliente si corresponde."
)
MSG_DOCUMENT = "Este cliente necesita tipo y número de documento antes de tener acceso al portal."


def _assert_error(resp, status: int, code: str) -> None:
    assert resp.status_code == status, resp.get_json()
    assert resp.get_json()["error"]["code"] == code


def _customer(conn, name: str = "MUVA", type: str | None = "GESTOR", document_type: str | None = "NIT",
              document_number: str | None = "900123456") -> int:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO customers (name, type, document_type, document_number) VALUES (%s, %s, %s, %s) RETURNING id",
            (name, type, document_type, document_number),
        )
        row = cur.fetchone()
        assert row is not None
    conn.commit()
    return row["id"]


def _users_url(customer_id: int) -> str:
    return f"/api/customers/{customer_id}/users"


def _create(client, customer_id: int, body=None, headers=None):
    body = {"username": USERNAME, "temporary_password": PASSWORD} if body is None else body
    return api_post(client, _users_url(customer_id), json=body, headers=headers or {})


def _patch(client, customer_id: int, user_id: int, body, headers=XHR):
    return client.patch(f"{_users_url(customer_id)}/{user_id}", json=body, headers=headers)


def _admin(client) -> None:
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200


def _user_count(conn) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) AS n FROM users")
        row = cur.fetchone()
    assert row is not None
    return int(row["n"])


def _portal_user(conn, customer_id: int, username: str) -> int:
    """A portal user written directly, without the flag."""
    user_id = repository.create_user(
        conn, username=username, password_hash=generate_password_hash(PASSWORD), roles=["customer"],
        customer_id=customer_id,
    )
    conn.commit()
    return user_id


class TestCreate:
    def test_creates_a_flagged_customer_user(self, client, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        resp = _create(client, customer_id, {"username": f"  {USERNAME} ", "temporary_password": PASSWORD})
        assert resp.status_code == 201
        body = resp.get_json()
        assert body["username"] == USERNAME
        assert body["active"] is True
        assert body["must_change_password"] is True
        assert body["last_login_at"] is None
        assert "password_hash" not in body
        assert resp.headers["Cache-Control"] == "no-store"

        user = repository.get_user_by_username(db_conn, USERNAME)
        assert user is not None
        assert user.id == body["id"]
        assert user.customer_id == customer_id
        assert user.roles == ["customer"]
        assert user.must_change_password is True

    def test_created_user_logs_in_and_changes_the_password(self, client, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        assert _create(client, customer_id).status_code == 201

        portal = client.application.test_client()
        login = api_login(portal, USERNAME, PASSWORD)
        assert login.status_code == 200
        assert login.get_json()["must_change_password"] is True
        assert portal.get("/api/orders").status_code == 403
        changed = portal.put(
            "/api/auth/me/password", json={"current_password": PASSWORD, "new_password": NEW_PASSWORD}, headers=XHR
        )
        assert changed.status_code == 200
        assert portal.get("/api/auth/me").get_json()["must_change_password"] is False

        items = client.get(_users_url(customer_id)).get_json()["items"]
        assert len(items) == 1
        assert items[0]["must_change_password"] is False
        assert items[0]["last_login_at"] is not None

    def test_ineligible_customers_are_409(self, client, db_conn):
        no_document = _customer(db_conn, "SIN DOC", type="EMPRESA", document_number=None)
        cliente = _customer(db_conn, "PERSONA", type="CLIENTE", document_type="CC", document_number="123")
        untyped = _customer(db_conn, "SIN TIPO", type=None)
        before = _user_count(db_conn)
        _admin(client)

        resp = _create(client, no_document)
        _assert_error(resp, 409, "customer_not_eligible")
        assert resp.get_json()["error"]["message"] == MSG_DOCUMENT
        for customer_id in (cliente, untyped):
            resp = _create(client, customer_id)
            _assert_error(resp, 409, "customer_not_eligible")
            assert resp.get_json()["error"]["message"] == MSG_TYPE
        # eligibility comes before the field rules
        _assert_error(_create(client, cliente, {"username": "a", "temporary_password": "x"}), 409,
                      "customer_not_eligible")
        assert _user_count(db_conn) == before

    def test_taken_usernames_are_409(self, client, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        assert _create(client, customer_id).status_code == 201
        for username in (USERNAME, TEST_USERNAME):
            resp = _create(client, customer_id, {"username": username, "temporary_password": PASSWORD})
            _assert_error(resp, 409, "username_exists")
            assert resp.get_json()["error"]["message"] == "Ese usuario ya existe."

    def test_bad_fields_are_400_invalid_fields(self, client, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        resp = _create(client, customer_id, {"username": "a", "temporary_password": PASSWORD})
        _assert_error(resp, 400, "invalid_fields")
        assert resp.get_json()["error"]["fields"] == {
            "username": "El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo."
        }
        resp = _create(client, customer_id, {"username": USERNAME, "temporary_password": "corta"})
        _assert_error(resp, 400, "invalid_fields")
        assert resp.get_json()["error"]["fields"] == {
            "temporary_password": "La contraseña debe tener al menos 10 caracteres."
        }
        assert repository.get_user_by_username(db_conn, USERNAME) is None

    def test_bad_bodies_are_400_invalid_body(self, client, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        for body in ([], {"username": USERNAME}, {"username": 12345, "temporary_password": PASSWORD},
                     {"username": USERNAME, "temporary_password": PASSWORD, "roles": ["admin"]}):
            _assert_error(_create(client, customer_id, body), 400, "invalid_body")

    def test_unknown_customer_is_404(self, client, clean_db):
        _admin(client)
        _assert_error(_create(client, 999999), 404, "not_found")


class TestList:
    def test_lists_only_this_customers_portal_users(self, client, db_conn):
        customer_id = _customer(db_conn)
        other_id = _customer(db_conn, "OTRO")
        second = _portal_user(db_conn, customer_id, "muva.b")
        first = _portal_user(db_conn, customer_id, "muva.a")
        _portal_user(db_conn, other_id, "otro.a")
        _admin(client)
        resp = client.get(_users_url(customer_id))
        assert resp.status_code == 200
        assert resp.headers["Cache-Control"] == "no-store"
        assert [u["id"] for u in resp.get_json()["items"]] == sorted([second, first])
        assert {u["username"] for u in resp.get_json()["items"]} == {"muva.a", "muva.b"}
        assert client.get(_users_url(_customer(db_conn, "VACIO"))).get_json() == {"items": []}

    def test_unknown_customer_is_404(self, client, clean_db):
        _admin(client)
        _assert_error(client.get(_users_url(999999)), 404, "not_found")


class TestUpdate:
    def test_deactivate_revokes_and_reactivate(self, client, db_conn):
        customer_id = _customer(db_conn)
        user_id = _portal_user(db_conn, customer_id, USERNAME)
        portal = client.application.test_client()
        assert api_login(portal, USERNAME, PASSWORD).status_code == 200
        old_refresh = portal.get_cookie("refresh_token", path="/api/auth")
        assert old_refresh is not None

        _admin(client)
        resp = _patch(client, customer_id, user_id, {"active": False})
        assert resp.status_code == 200
        assert resp.get_json()["active"] is False
        assert resp.headers["Cache-Control"] == "no-store"
        _assert_error(api_post(portal, "/api/auth/refresh"), 401, "not_authenticated")
        assert api_login(client.application.test_client(), USERNAME, PASSWORD).status_code == 401

        resp = _patch(client, customer_id, user_id, {"active": True})
        assert resp.status_code == 200
        assert resp.get_json()["active"] is True
        assert api_login(client.application.test_client(), USERNAME, PASSWORD).status_code == 200

    def test_other_users_are_404(self, client, db_conn):
        customer_id = _customer(db_conn)
        other_user = _portal_user(db_conn, _customer(db_conn, "OTRO"), "otro.a")
        staff = repository.get_user_by_username(db_conn, TEST_USERNAME)
        assert staff is not None
        _admin(client)
        for user_id in (other_user, staff.id, 999999):
            _assert_error(_patch(client, customer_id, user_id, {"active": False}), 404, "not_found")
        assert repository.get_user_by_id(db_conn, other_user).active is True
        assert repository.get_user_by_id(db_conn, staff.id).active is True

    def test_bad_bodies_are_400_invalid_body(self, client, db_conn):
        customer_id = _customer(db_conn)
        user_id = _portal_user(db_conn, customer_id, USERNAME)
        _admin(client)
        for body in ({}, {"active": "no"}, {"active": None}, {"active": False, "extra": 1}, []):
            _assert_error(_patch(client, customer_id, user_id, body), 400, "invalid_body")


class TestAccess:
    def _requests(self, client, customer_id: int, user_id: int, headers=XHR):
        return [
            client.get(_users_url(customer_id)),
            client.post(_users_url(customer_id), json={"username": "x.y.z", "temporary_password": PASSWORD},
                        headers=headers),
            client.patch(f"{_users_url(customer_id)}/{user_id}", json={"active": False}, headers=headers),
        ]

    def test_without_a_token_is_401(self, client, db_conn):
        customer_id = _customer(db_conn)
        user_id = _portal_user(db_conn, customer_id, USERNAME)
        for resp in self._requests(client, customer_id, user_id):
            _assert_error(resp, 401, "not_authenticated")
            assert resp.headers["Cache-Control"] == "no-store"

    def test_production_user_is_403(self, client, db_conn):
        customer_id = _customer(db_conn)
        user_id = _portal_user(db_conn, customer_id, USERNAME)
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
        for resp in self._requests(client, customer_id, user_id):
            _assert_error(resp, 403, "forbidden")
            assert resp.headers["Cache-Control"] == "no-store"

    def test_portal_user_is_403(self, client, db_conn):
        customer_id = _customer(db_conn)
        user_id = _portal_user(db_conn, customer_id, USERNAME)
        assert api_login(client, USERNAME, PASSWORD).status_code == 200
        for resp in self._requests(client, customer_id, user_id):
            _assert_error(resp, 403, "portal_user")
            assert resp.headers["Cache-Control"] == "no-store"

    def test_writes_without_the_header_are_403(self, client, db_conn):
        customer_id = _customer(db_conn)
        user_id = _portal_user(db_conn, customer_id, USERNAME)
        _admin(client)
        for resp in self._requests(client, customer_id, user_id, headers={})[1:]:
            _assert_error(resp, 403, "missing_requested_with")
            assert resp.headers["Cache-Control"] == "no-store"
