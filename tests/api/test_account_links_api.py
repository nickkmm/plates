from __future__ import annotations

import logging
import re
from datetime import timedelta

import pytest
from werkzeug.security import generate_password_hash

from app.auth import account_links, repository
from app.shared import email as shared_email
from app.shared.timezones import utc_now
from tests.api._helpers import api_login, api_post
from tests.conftest import PRODUCCION_PASSWORD, PRODUCCION_USERNAME, TEST_PASSWORD, TEST_USERNAME

EMAIL = "ana@empresa.com"
PASSWORD = "clave-del-portal"
NEW_PASSWORD = "otra-clave-segura"


class FailingSender:
    def send(self, to: str, subject: str, text: str, html: str | None = None) -> None:
        raise shared_email.EmailError("SMTP_HOST is not set")


def _assert_error(resp, status: int, code: str) -> None:
    assert resp.status_code == status, resp.get_json()
    assert resp.get_json()["error"]["code"] == code


def _customer(conn, name: str = "MUVA", type: str = "EMPRESA") -> int:
    row = conn.execute(
        "INSERT INTO customers (name, type, document_type, document_number) "
        "VALUES (%s, %s, 'NIT', '900123456-8') RETURNING id",
        (name, type),
    ).fetchone()
    conn.commit()
    return row["id"]


def _portal_user(conn, customer_id: int, username: str = EMAIL, *, active: bool = True) -> int:
    user_id = repository.create_user(
        conn, username=username, password_hash=generate_password_hash(PASSWORD), roles=["customer"],
        customer_id=customer_id, active=active,
    )
    conn.commit()
    return user_id


def _admin(client) -> None:
    assert api_login(client, TEST_USERNAME, TEST_PASSWORD).status_code == 200


def _invite(client, customer_id: int, email: str = EMAIL):
    return api_post(client, f"/api/customers/{customer_id}/invitations", json={"email": email})


def _invite_again(client, customer_id: int, user_id: int):
    return api_post(client, f"/api/customers/{customer_id}/users/{user_id}/invitation")


def _token(link: str) -> str:
    return link.split("#", 1)[1]


def _set_password(client, token: str, password: str = NEW_PASSWORD):
    return api_post(client, "/api/auth/password", json={"token": token, "new_password": password})


def _ask_reset(client, email: str = EMAIL):
    return api_post(client, "/api/auth/password-reset", json={"email": email})


def _link_in(text: str) -> str:
    match = re.search(r"https?://\S+", text)
    assert match is not None
    return match[0]


@pytest.fixture
def anonymous(client):
    return client.application.test_client()


class TestEmailSignIn:
    def test_ignores_case_and_spaces(self, client, db_conn):
        _portal_user(db_conn, _customer(db_conn))
        resp = api_login(client, " Ana@Empresa.com ", PASSWORD)
        assert resp.status_code == 200
        assert resp.get_json()["user"]["username"] == EMAIL

    def test_every_spelling_counts_for_one_limit(self, client, db_conn):
        _portal_user(db_conn, _customer(db_conn))
        for index in range(15):
            api_login(client, EMAIL.upper() if index % 2 else EMAIL, "wrong-password")
        _assert_error(api_login(client, EMAIL, PASSWORD), 429, "too_many_attempts")

    def test_a_portal_user_without_an_email_still_signs_in(self, client, db_conn):
        _portal_user(db_conn, _customer(db_conn), "ana.gomez")
        assert api_login(client, "ana.gomez", PASSWORD).status_code == 200


class TestInvite:
    def test_creates_a_pending_user_and_emails_the_link(self, client, db_conn, fake_email_sender):
        customer_id = _customer(db_conn)
        _admin(client)
        resp = _invite(client, customer_id, " Ana@Empresa.com ")
        assert resp.status_code == 201
        assert resp.headers["Cache-Control"] == "no-store"
        body = resp.get_json()
        assert body["email_sent"] is True
        assert body["user"]["username"] == EMAIL
        assert body["user"]["invitation_pending"] is True
        assert body["link"].startswith("https://placas.ingse.co/set-password#")
        [sent] = fake_email_sender.sent
        assert sent.to == EMAIL
        assert _link_in(sent.text) == body["link"]
        row = db_conn.execute("SELECT * FROM account_tokens").fetchone()
        assert _token(body["link"]) not in str(row)

    def test_the_link_uses_the_configured_address(self, client, db_conn, monkeypatch):
        monkeypatch.setenv("PUBLIC_BASE_URL", "http://localhost:8090/")
        customer_id = _customer(db_conn)
        _admin(client)
        assert _invite(client, customer_id).get_json()["link"].startswith("http://localhost:8090/set-password#")

    def test_survives_an_email_that_cannot_be_sent(self, client, anonymous, db_conn, monkeypatch):
        monkeypatch.setattr(shared_email, "get_email_sender", FailingSender)
        customer_id = _customer(db_conn)
        _admin(client)
        resp = _invite(client, customer_id)
        assert resp.status_code == 201
        assert resp.get_json()["email_sent"] is False
        assert _set_password(anonymous, _token(resp.get_json()["link"])).status_code == 204

    def test_the_link_sets_the_password_once(self, client, anonymous, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        token = _token(_invite(client, customer_id).get_json()["link"])
        _assert_error(api_login(anonymous, EMAIL, NEW_PASSWORD), 401, "invalid_credentials")
        assert _set_password(anonymous, token).status_code == 204
        signed_in = api_login(anonymous, EMAIL, NEW_PASSWORD)
        assert signed_in.status_code == 200
        assert signed_in.get_json()["must_change_password"] is False
        _assert_error(_set_password(anonymous, token), 400, "invalid_link")
        [user] = client.get(f"/api/customers/{customer_id}/users").get_json()["items"]
        assert user["invitation_pending"] is False

    def test_a_short_password_does_not_use_up_the_link(self, client, anonymous, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        token = _token(_invite(client, customer_id).get_json()["link"])
        resp = _set_password(anonymous, token, "corta")
        _assert_error(resp, 400, "invalid_fields")
        assert list(resp.get_json()["error"]["fields"]) == ["new_password"]
        assert _set_password(anonymous, token).status_code == 204

    def test_refusals(self, client, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        _assert_error(_invite(client, customer_id, "ana"), 400, "invalid_fields")
        _assert_error(_invite(client, 999999), 404, "not_found")
        _assert_error(_invite(client, _customer(db_conn, "PERSONA", "CLIENTE")), 409, "customer_not_eligible")
        assert _invite(client, customer_id).status_code == 201
        _assert_error(_invite(client, customer_id, EMAIL.upper()), 409, "email_exists")

    def test_the_31st_in_an_hour_is_429(self, client, db_conn, monkeypatch):
        customer_id = _customer(db_conn)
        _admin(client)
        user_id = _invite(client, customer_id).get_json()["user"]["id"]
        for _ in range(29):
            assert _invite_again(client, customer_id, user_id).status_code == 200
        _assert_error(_invite_again(client, customer_id, user_id), 429, "too_many_invitations")
        _assert_error(_invite(client, customer_id, "luis@empresa.com"), 429, "too_many_invitations")

    def test_needs_customers_manage(self, client, anonymous, db_conn):
        customer_id = _customer(db_conn)
        user_id = _portal_user(db_conn, customer_id)
        for resp in (_invite(anonymous, customer_id), _invite_again(anonymous, customer_id, user_id)):
            _assert_error(resp, 401, "not_authenticated")
        assert api_login(client, PRODUCCION_USERNAME, PRODUCCION_PASSWORD).status_code == 200
        for resp in (_invite(client, customer_id), _invite_again(client, customer_id, user_id)):
            _assert_error(resp, 403, "forbidden")


class TestInviteAgain:
    def test_replaces_the_earlier_link(self, client, anonymous, db_conn, fake_email_sender):
        customer_id = _customer(db_conn)
        _admin(client)
        first = _invite(client, customer_id).get_json()
        second = _invite_again(client, customer_id, first["user"]["id"])
        assert second.status_code == 200
        assert second.get_json()["user"]["invitation_pending"] is True
        assert len(fake_email_sender.sent) == 2
        _assert_error(_set_password(anonymous, _token(first["link"])), 400, "invalid_link")
        assert _set_password(anonymous, _token(second.get_json()["link"])).status_code == 204

    def test_only_for_a_pending_active_user_of_the_customer(self, client, db_conn):
        customer_id = _customer(db_conn)
        other_id = _customer(db_conn, "OTRO")
        accepted = _portal_user(db_conn, customer_id)
        staff = repository.get_user_by_username(db_conn, TEST_USERNAME)
        assert staff is not None
        _admin(client)
        _assert_error(_invite_again(client, customer_id, accepted), 409, "invitation_not_pending")
        for user_id in (staff.id, 999999):
            _assert_error(_invite_again(client, customer_id, user_id), 404, "not_found")
        _assert_error(_invite_again(client, other_id, accepted), 404, "not_found")


class TestInvalidLinks:
    def test_every_dead_link_answers_the_same(self, client, anonymous, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        unknown = _set_password(anonymous, "nope")
        _assert_error(unknown, 400, "invalid_link")

        expired = _invite(client, customer_id, "vencido@empresa.com").get_json()
        db_conn.execute("UPDATE account_tokens SET expires_at = %s", (utc_now() - timedelta(seconds=1),))
        db_conn.commit()
        turned_off = _invite(client, customer_id, "apagado@empresa.com").get_json()
        client.patch(
            f"/api/customers/{customer_id}/users/{turned_off['user']['id']}", json={"active": False},
            headers={"X-Requested-With": "XMLHttpRequest"},
        )
        for link in (expired["link"], turned_off["link"]):
            resp = _set_password(anonymous, _token(link))
            assert resp.status_code == 400
            assert resp.get_json() == unknown.get_json()

    def test_turning_a_user_on_again_does_not_revive_the_link(self, client, anonymous, db_conn):
        customer_id = _customer(db_conn)
        _admin(client)
        invited = _invite(client, customer_id).get_json()
        for active in (False, True):
            client.patch(
                f"/api/customers/{customer_id}/users/{invited['user']['id']}", json={"active": active},
                headers={"X-Requested-With": "XMLHttpRequest"},
            )
        _assert_error(_set_password(anonymous, _token(invited["link"])), 400, "invalid_link")


class TestPasswordReset:
    def test_sets_a_new_password_and_ends_the_sessions(self, client, anonymous, db_conn, fake_email_sender):
        _portal_user(db_conn, _customer(db_conn))
        assert api_login(client, EMAIL, PASSWORD).status_code == 200
        assert _ask_reset(anonymous, " Ana@Empresa.com ").status_code == 204
        [sent] = fake_email_sender.sent
        assert sent.to == EMAIL
        assert _set_password(anonymous, _token(_link_in(sent.text))).status_code == 204
        _assert_error(api_post(client, "/api/auth/refresh"), 401, "not_authenticated")
        _assert_error(api_login(anonymous, EMAIL, PASSWORD), 401, "invalid_credentials")
        assert api_login(anonymous, EMAIL, NEW_PASSWORD).status_code == 200

    def test_answers_the_same_and_sends_nothing_to_anyone_else(self, client, db_conn, fake_email_sender):
        customer_id = _customer(db_conn)
        _portal_user(db_conn, customer_id, "apagado@empresa.com", active=False)
        repository.create_user(
            db_conn, username="staff@ingse.co", password_hash=generate_password_hash(PASSWORD), roles=["admin"],
        )
        db_conn.commit()
        _admin(client)
        assert _invite(client, customer_id, "pendiente@empresa.com").status_code == 201
        fake_email_sender.sent.clear()
        for email in ("nadie@empresa.com", "apagado@empresa.com", "staff@ingse.co", "pendiente@empresa.com"):
            resp = _ask_reset(client, email)
            assert (resp.status_code, resp.data) == (204, b"")
        assert fake_email_sender.sent == []

    def test_a_failed_email_answers_the_same(self, client, db_conn, monkeypatch):
        monkeypatch.setattr(shared_email, "get_email_sender", FailingSender)
        _portal_user(db_conn, _customer(db_conn))
        assert _ask_reset(client).status_code == 204

    def test_the_4th_in_an_hour_sends_nothing(self, client, db_conn, fake_email_sender):
        _portal_user(db_conn, _customer(db_conn))
        for _ in range(4):
            assert _ask_reset(client).status_code == 204
        assert len(fake_email_sender.sent) == 3

    def test_bad_bodies(self, client, clean_db):
        _assert_error(_ask_reset(client, "ana"), 400, "invalid_fields")
        for body in ([], {}, {"email": 1}):
            _assert_error(api_post(client, "/api/auth/password-reset", json=body), 400, "invalid_body")
            _assert_error(api_post(client, "/api/auth/password", json=body), 400, "invalid_body")


def test_no_log_record_holds_a_token_or_an_email(client, anonymous, db_conn, fake_email_sender, caplog):
    caplog.set_level(logging.DEBUG)
    customer_id = _customer(db_conn)
    _admin(client)
    invitation = _token(_invite(client, customer_id).get_json()["link"])
    assert _set_password(anonymous, invitation).status_code == 204
    _ask_reset(anonymous)
    reset = _token(_link_in(fake_email_sender.sent[-1].text))
    assert _set_password(anonymous, reset).status_code == 204
    assert api_login(anonymous, EMAIL, NEW_PASSWORD).status_code == 200
    for secret in (invitation, reset, NEW_PASSWORD, EMAIL):
        assert secret not in caplog.text


def test_lifetimes():
    assert account_links.LIFETIME_OF_KIND == {"invitation": timedelta(days=7), "password_reset": timedelta(hours=1)}


def test_the_users_api_leaves_portal_users_out(client, db_conn):
    user_id = _portal_user(db_conn, _customer(db_conn))
    _admin(client)
    xhr = {"X-Requested-With": "XMLHttpRequest"}
    assert user_id not in [user["id"] for user in client.get("/api/users").get_json()["items"]]
    url = f"/api/users/{user_id}"
    password = {"password": NEW_PASSWORD, "password_confirm": NEW_PASSWORD}
    _assert_error(client.get(url), 404, "not_found")
    _assert_error(client.patch(url, json={"roles": ["admin"]}, headers=xhr), 404, "not_found")
    _assert_error(client.put(f"{url}/password", json=password, headers=xhr), 404, "not_found")
