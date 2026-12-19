"""Tests for app/shared/auth.py (the access-token check) and app/auth/login.py.

Fase 2: the live login flow (authenticate/verify_credentials, app/auth/login.py)
is DB-backed (queries the `users` table via app/auth/repository/users.py), so
those tests need `clean_db`/`db_conn` (see tests/conftest.py). load_users/
load_roles are still pure os.environ parsing -- they're kept only for
app.schema_migrate.backfill_users (the historical, already-applied migration
that originally moved AUTH_USERS/AUTH_ROLES into `users`), so their tests
stay environment-only.

The `permission_required`/`authenticated` decorators read only the
`access_token` cookie (never the database), so they're exercised here
against a minimal standalone Flask app built just for this test file, with
tokens issued by the test itself. Route-level access per role is covered in
tests/api/test_roles.py and tests/api/test_permissions.py.
"""

from __future__ import annotations

from datetime import timedelta

import flask
import pytest
from werkzeug.security import generate_password_hash

from app.auth import login as auth
from app.auth import repository
from app.auth.permissions import PERMISSION_CODES
from app.shared import auth as shared_auth
from app.shared import db
from app.shared.timezones import utc_now
from app.shared.tokens import issue_access_token
from tests.api._helpers import set_access_token

# --------------------------------------------------------------------------
# load_users -- ONLY used by app.schema_migrate.backfill_users now
# --------------------------------------------------------------------------


class TestLoadUsers:
    def test_parses_multiple_users_splitting_on_first_colon_only(self, monkeypatch):
        """The hash itself contains ':' (pbkdf2:sha256:...) -- must split on
        the FIRST ':' only, keeping the rest of the hash intact.

        Uses monkeypatch (like every other test here) rather than mutating
        os.environ directly: a bare `del os.environ[...]` in a finally block
        discards whatever AUTH_USERS was set to by tests/conftest.py instead
        of restoring it, which is invisible under a single plain pytest
        invocation (file collection order happens to run test_login.py's
        login tests first) but corrupts later runs whenever the test suite
        executes more than once in the same process -- e.g. under mutmut,
        which reruns pytest in-process per mutant.
        """
        raw = "alice:pbkdf2:sha256:abc$def,bob:pbkdf2:sha256:xyz"
        monkeypatch.setenv("AUTH_USERS", raw)
        users = auth.load_users()
        assert users == {
            "alice": "pbkdf2:sha256:abc$def",
            "bob": "pbkdf2:sha256:xyz",
        }

    def test_ignores_blank_entries(self, monkeypatch):
        monkeypatch.setenv("AUTH_USERS", "alice:hash1,,   ,bob:hash2")
        users = auth.load_users()
        assert users == {"alice": "hash1", "bob": "hash2"}

    def test_ignores_malformed_entry_without_colon(self, monkeypatch):
        monkeypatch.setenv("AUTH_USERS", "alice:hash1,malformed,bob:hash2")
        users = auth.load_users()
        assert users == {"alice": "hash1", "bob": "hash2"}

    def test_ignores_entry_with_empty_username(self, monkeypatch):
        monkeypatch.setenv("AUTH_USERS", ":hash1,bob:hash2")
        users = auth.load_users()
        assert users == {"bob": "hash2"}

    def test_ignores_entry_with_empty_hash(self, monkeypatch):
        monkeypatch.setenv("AUTH_USERS", "alice:,bob:hash2")
        users = auth.load_users()
        assert users == {"bob": "hash2"}

    def test_unset_env_var_returns_empty_dict(self, monkeypatch):
        monkeypatch.delenv("AUTH_USERS", raising=False)
        assert auth.load_users() == {}

    def test_strips_whitespace_around_username_and_hash(self, monkeypatch):
        monkeypatch.setenv("AUTH_USERS", " alice : hash1 ")
        users = auth.load_users()
        assert users == {"alice": "hash1"}


# --------------------------------------------------------------------------
# load_roles -- ONLY used by app.schema_migrate.backfill_users now
# --------------------------------------------------------------------------


class TestLoadRoles:
    def test_parses_multiple_roles(self, monkeypatch):
        monkeypatch.setenv("AUTH_ROLES", "alice:admin,bob:production")
        roles = auth.load_roles()
        assert roles == {"alice": "admin", "bob": "production"}

    def test_ignores_blank_entries(self, monkeypatch):
        monkeypatch.setenv("AUTH_ROLES", "alice:admin,,   ,bob:production")
        roles = auth.load_roles()
        assert roles == {"alice": "admin", "bob": "production"}

    def test_ignores_malformed_entry_without_colon(self, monkeypatch):
        monkeypatch.setenv("AUTH_ROLES", "alice:production,malformed,bob:admin")
        roles = auth.load_roles()
        assert roles == {"alice": "production", "bob": "admin"}

    def test_ignores_entry_with_empty_username(self, monkeypatch):
        monkeypatch.setenv("AUTH_ROLES", ":production,bob:admin")
        roles = auth.load_roles()
        assert roles == {"bob": "admin"}

    def test_ignores_entry_with_empty_role(self, monkeypatch):
        monkeypatch.setenv("AUTH_ROLES", "alice:,bob:admin")
        roles = auth.load_roles()
        assert roles == {"bob": "admin"}

    def test_unset_env_var_returns_empty_dict(self, monkeypatch):
        monkeypatch.delenv("AUTH_ROLES", raising=False)
        assert auth.load_roles() == {}

    def test_strips_whitespace_around_username_and_role(self, monkeypatch):
        monkeypatch.setenv("AUTH_ROLES", " alice : production ")
        roles = auth.load_roles()
        assert roles == {"alice": "production"}


# --------------------------------------------------------------------------
# authenticate / verify_credentials -- Fase 2: DB-backed (queries `users`)
# --------------------------------------------------------------------------


class TestAuthenticate:
    """auth.authenticate() opens its OWN connection (db.get_conn(), see its
    docstring) -- a SEPARATE session from the `db_conn` fixture's, so setup
    done through `db_conn` must be committed before authenticate() can see
    it (both run at the default READ COMMITTED isolation level)."""

    def test_correct_password_returns_the_user_record(self, db_conn):
        repository.create_user(
            db_conn, username="alice", password_hash=generate_password_hash("correct-horse"),
            roles=["admin"],
        )
        db_conn.commit()
        user = auth.authenticate("alice", "correct-horse")
        assert user is not None
        assert user.username == "alice"
        assert user.roles == ["admin"]

    def test_wrong_password_returns_none(self, db_conn):
        repository.create_user(
            db_conn, username="alice", password_hash=generate_password_hash("correct-horse"),
            roles=["admin"],
        )
        db_conn.commit()
        assert auth.authenticate("alice", "wrong-password") is None

    def test_unknown_username_returns_none(self, db_conn):
        assert auth.authenticate("ghost", "whatever") is None

    def test_empty_password_returns_none(self, db_conn):
        repository.create_user(
            db_conn, username="alice", password_hash=generate_password_hash("correct-horse"),
            roles=["admin"],
        )
        db_conn.commit()
        assert auth.authenticate("alice", "") is None

    def test_inactive_user_returns_none_even_with_the_right_password(self, db_conn):
        """A deactivated account must not be able to log in, even though its
        hash still checks out -- get_user_by_username deliberately returns
        inactive rows too (that's authenticate's job to filter, not the
        lookup's)."""
        repository.create_user(
            db_conn, username="alice", password_hash=generate_password_hash("correct-horse"),
            roles=["admin"], active=False,
        )
        db_conn.commit()
        assert auth.authenticate("alice", "correct-horse") is None

    def test_returns_the_real_roles_not_a_default(self, db_conn):
        repository.create_user(
            db_conn, username="ptov", password_hash=generate_password_hash("pw"), roles=["point_of_sale"],
        )
        db_conn.commit()
        user = auth.authenticate("ptov", "pw")
        assert user is not None
        assert user.roles == ["point_of_sale"]


class TestVerifyCredentials:
    """Thin bool wrapper over authenticate() -- same DB-backed behavior (and
    same commit-before-checking requirement, see TestAuthenticate)."""

    def test_correct_password_is_true(self, db_conn):
        repository.create_user(
            db_conn, username="alice", password_hash=generate_password_hash("correct-horse-battery-staple"),
            roles=["admin"],
        )
        db_conn.commit()
        assert auth.verify_credentials("alice", "correct-horse-battery-staple") is True

    def test_wrong_password_is_false(self, db_conn):
        repository.create_user(
            db_conn, username="alice", password_hash=generate_password_hash("correct-horse-battery-staple"),
            roles=["admin"],
        )
        db_conn.commit()
        assert auth.verify_credentials("alice", "wrong-password") is False

    def test_unknown_username_is_false(self, db_conn):
        assert auth.verify_credentials("bob", "correct-horse-battery-staple") is False

    def test_empty_password_is_false(self, db_conn):
        repository.create_user(
            db_conn, username="alice", password_hash=generate_password_hash("correct-horse-battery-staple"),
            roles=["admin"],
        )
        db_conn.commit()
        assert auth.verify_credentials("alice", "") is False


# --------------------------------------------------------------------------
# permission_required / authenticated -- against a tiny standalone Flask app
# (one dummy view each), with access tokens issued by the test.
# --------------------------------------------------------------------------


@pytest.fixture
def guarded_app():
    """A minimal Flask app with one dummy view behind
    @permission_required("orders.capture"), one behind @authenticated, both
    outside /api, and one under /api."""
    app = flask.Flask(__name__)

    @app.route("/capture-only", methods=["GET", "POST"])
    @shared_auth.permission_required("orders.capture")
    def capture_only():
        return "ok"

    @app.get("/any-user")
    @shared_auth.authenticated
    def any_user():
        return "ok"

    @app.get("/api/thing")
    @shared_auth.permission_required("orders.capture")
    def api_thing():
        return "ok"

    @app.get("/portal")
    @shared_auth.portal_required
    def portal(customer_id):
        return {"customer_id": customer_id}

    return app


@pytest.fixture
def guarded_client(guarded_app):
    with guarded_app.test_client() as c:
        yield c


def _token(client, perms, now=None):
    """An access token at path /, so it reaches the views outside /api too."""
    set_access_token(client, 7, "someone", perms, now=now, path="/")


def _expired(client, perms=("orders.capture",)):
    _token(client, perms, now=utc_now() - timedelta(minutes=6))


def _assert_json_401(resp):
    assert resp.status_code == 401
    assert resp.content_type == "application/json"
    assert resp.get_json()["error"]["code"] == "not_authenticated"


class TestPermissionRequired:
    def test_no_cookie_is_a_json_401_outside_api_too(self, guarded_client):
        _assert_json_401(guarded_client.get("/capture-only"))
        _assert_json_401(guarded_client.post("/capture-only"))

    def test_invalid_token_is_a_json_401(self, guarded_client):
        guarded_client.set_cookie("access_token", "not-a-jwt", path="/")
        _assert_json_401(guarded_client.get("/capture-only"))

    def test_forged_token_is_a_json_401(self, guarded_client, monkeypatch):
        """Signed with another secret: InvalidTokenError."""
        monkeypatch.setenv("JWT_SECRET", "another-secret-at-least-32-bytes-long")
        _token(guarded_client, ["orders.capture"])
        monkeypatch.undo()
        _assert_json_401(guarded_client.get("/capture-only"))

    def test_expired_token_is_a_json_401_outside_api_too(self, guarded_client):
        _expired(guarded_client)
        _assert_json_401(guarded_client.get("/capture-only?x=1"))
        _assert_json_401(guarded_client.post("/capture-only"))

    def test_api_path_answers_a_json_401(self, guarded_client):
        for set_up in (lambda: None, lambda: _expired(guarded_client)):
            set_up()
            _assert_json_401(guarded_client.get("/api/thing"))

    def test_token_with_the_code_is_allowed(self, guarded_client):
        _token(guarded_client, ["orders.capture"])
        assert guarded_client.get("/capture-only").status_code == 200

    def test_token_without_the_code_is_forbidden(self, guarded_client):
        _token(guarded_client, ["records.view"])
        assert guarded_client.get("/capture-only").status_code == 403

    def test_never_reads_the_database(self, guarded_client, monkeypatch):
        def no_db(*_args, **_kwargs):
            raise AssertionError("the access check must not read the database")

        monkeypatch.setattr(db, "get_conn", no_db)
        _token(guarded_client, ["orders.capture"])
        assert guarded_client.get("/capture-only").status_code == 200

    def test_exposes_its_codes(self, guarded_app):
        assert guarded_app.view_functions["capture_only"].required_permissions == ("orders.capture",)


class TestAuthenticated:
    def test_no_cookie_is_a_json_401(self, guarded_client):
        _assert_json_401(guarded_client.get("/any-user"))

    def test_expired_token_is_a_json_401(self, guarded_client):
        _expired(guarded_client)
        _assert_json_401(guarded_client.get("/any-user"))

    def test_any_staff_token_is_allowed_whatever_its_permissions(self, guarded_client):
        _token(guarded_client, [])
        assert guarded_client.get("/any-user").status_code == 200


def _portal_token(client, perms, *, customer_id=None, must_change_password=False):
    token = issue_access_token(
        7, "someone", perms, utc_now(), customer_id=customer_id, must_change_password=must_change_password
    )
    client.set_cookie("access_token", token, path="/")


def _assert_error(resp, status, code):
    assert resp.status_code == status
    assert resp.get_json()["error"]["code"] == code


class TestPortalUsers:
    def test_permission_required_refuses_a_portal_token_holding_the_code(self, guarded_client):
        _portal_token(guarded_client, ["orders.capture"], customer_id=5)
        _assert_error(guarded_client.get("/capture-only"), 403, "portal_user")

    def test_authenticated_refuses_a_portal_token(self, guarded_client):
        _portal_token(guarded_client, ["portal.pedidos"], customer_id=5)
        _assert_error(guarded_client.get("/any-user"), 403, "portal_user")

    def test_portal_required_passes_the_tokens_customer_id(self, guarded_client):
        _portal_token(guarded_client, ["portal.pedidos"], customer_id=5)
        resp = guarded_client.get("/portal")
        assert resp.status_code == 200
        assert resp.get_json() == {"customer_id": 5}

    def test_portal_required_refuses_an_admin_token(self, guarded_client):
        _token(guarded_client, sorted(PERMISSION_CODES))
        assert guarded_client.get("/portal").status_code == 403

    def test_portal_required_refuses_a_portal_token_without_the_permission(self, guarded_client):
        _portal_token(guarded_client, ["records.view"], customer_id=5)
        assert guarded_client.get("/portal").status_code == 403

    def test_portal_required_without_a_token_is_401(self, guarded_client):
        _assert_json_401(guarded_client.get("/portal"))

    def test_portal_required_exposes_its_permission(self, guarded_app):
        assert guarded_app.view_functions["portal"].required_permissions == ("portal.pedidos",)


class TestPasswordChangeRequired:
    def test_all_three_decorators_refuse_a_flagged_token(self, guarded_client):
        _portal_token(guarded_client, ["orders.capture"], must_change_password=True)
        _assert_error(guarded_client.get("/capture-only"), 403, "password_change_required")
        _assert_error(guarded_client.get("/any-user"), 403, "password_change_required")
        _portal_token(guarded_client, ["portal.pedidos"], customer_id=5, must_change_password=True)
        resp = guarded_client.get("/portal")
        _assert_error(resp, 403, "password_change_required")
        assert resp.get_json()["error"]["message"] == "Debes cambiar tu contraseña antes de continuar."


class TestCurrentUser:
    def test_reads_the_token_claims(self, guarded_app):
        with guarded_app.test_client() as client:
            _token(client, ["records.view"])
            client.get("/any-user")
            user = shared_auth.current_user()
            assert user is not None
            assert (user.user_id, user.username, user.perms) == (7, "someone", ("records.view",))


class TestHasPermission:
    def test_false_with_no_token(self, guarded_app):
        with guarded_app.test_request_context("/"):
            assert shared_auth.has_permission("records.view") is False
