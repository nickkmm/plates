"""Route access decided from the access token's permissions, computed from
`users`, `user_roles` and `role_permissions` at login and at every refresh
(app.shared.auth.permission_required): a deactivated user or a role change
takes effect once the access token expires (5 minutes) and the refresh
reloads the user, a custom role sees only its own screens, a user with
several roles gets the union of their permissions, a user with no
permissions opens nothing, and admin (in any of the user's roles) keeps every
permission whatever role_permissions stores for it.

Needs a real Postgres connection (`db_conn`/`clean_db`): setup done through
`db_conn` is committed so the app's own connection sees it.
"""

from __future__ import annotations

from werkzeug.security import generate_password_hash

from app.auth import repository
from app.auth.permissions import ADMIN_ROLE, PERMISSION_CODES, effective_permissions
from tests.api._helpers import api_post, expire_access_token, log_in, permissions
from tests.conftest import _TEST_USERS


def _refresh(client):
    """Rotate the tokens the way the front end does after the access token
    expires, so the next API call carries the user's current permissions."""
    return api_post(client, "/api/auth/refresh")


def _create_and_log_in(client, conn, *, roles, username="customuser", password="custompass123"):
    user_id = repository.create_user(conn, username=username, password_hash=generate_password_hash(password), roles=roles)
    conn.commit()
    log_in(client, username, password)
    return user_id


class TestDeactivation:
    def test_deactivated_user_is_logged_out_on_the_next_refresh(self, punto_venta_client, db_conn):
        assert punto_venta_client.get("/api/auth/me").status_code == 200

        user = repository.get_user_by_username(db_conn, "puntoventauser")
        assert user is not None
        repository.update_user(db_conn, user.id, active=False)
        db_conn.commit()

        # The current access token still works until it expires...
        assert punto_venta_client.get("/api/auth/me").status_code == 200
        # ...then the refresh finds the user inactive: 401, cookies cleared.
        expire_access_token(punto_venta_client)
        assert punto_venta_client.get("/api/auth/me").status_code == 401
        assert _refresh(punto_venta_client).status_code == 401
        assert punto_venta_client.get_cookie("access_token") is None
        assert punto_venta_client.get_cookie("refresh_token", path="/api/auth") is None


class TestRoleChange:
    def test_role_change_takes_effect_on_the_next_request(self, client, db_conn):
        repository.create_role(db_conn, name="inventory_clerk", label="Inventario solo",
                       permissions=["inventory.manage"])
        user_id = _create_and_log_in(client, db_conn, roles=["inventory_clerk"])
        assert client.get("/api/orders").status_code == 403

        repository.set_user_roles(db_conn, user_id, ["production"])
        db_conn.commit()

        assert client.get("/api/orders").status_code == 403
        expire_access_token(client)
        assert _refresh(client).status_code == 200
        assert client.get("/api/orders").status_code == 200


class TestCustomRole:
    def test_inventory_only_role_reaches_only_inventory(self, client, db_conn):
        repository.create_role(db_conn, name="inventory_clerk", label="Inventario solo",
                       permissions=["inventory.manage"])
        _create_and_log_in(client, db_conn, roles=["inventory_clerk"])

        assert client.get("/api/inventory").status_code == 200
        assert client.get("/api/orders").status_code == 403
        assert client.get("/api/plate-type-prices").status_code == 403
        assert permissions(client) == {"inventory.manage"}

    def test_customers_only_role_reaches_only_customers(self, client, db_conn):
        repository.create_role(db_conn, name="customers_clerk", label="Clientes solo",
                               permissions=["customers.manage"])
        _create_and_log_in(client, db_conn, roles=["customers_clerk"])

        assert client.get("/api/customers").status_code == 200
        assert client.get("/api/orders").status_code == 403
        assert permissions(client) == {"customers.manage"}


class TestNoPermissions:
    def test_role_with_no_permissions_opens_nothing(self, client, db_conn):
        repository.create_role(db_conn, name="empty_role", label="Sin permisos", permissions=[])
        _create_and_log_in(client, db_conn, roles=["empty_role"])

        assert permissions(client) == set()
        assert client.get("/api/orders").status_code == 403
        assert client.get("/api/dashboard").status_code == 200


class TestAdminAlwaysHasEveryPermission:
    def test_admin_without_role_permissions_rows_still_reaches_every_screen(
        self, authenticated_client, db_conn
    ):
        with db_conn.cursor() as cur:
            cur.execute("DELETE FROM role_permissions WHERE role = 'admin'")
        db_conn.commit()

        for path in ("/api/orders/cities", "/api/cash-summary", "/api/declarations",
                     "/api/plates?possible_duplicate=true", "/api/orders",
                     "/api/plate-type-prices", "/api/inventory"):
            assert authenticated_client.get(path).status_code == 200, path


class TestSeveralRoles:
    @staticmethod
    def _production_plus_stock(client, conn):
        repository.create_role(conn, name="stock", label="Bodega", permissions=["inventory.manage"])
        return _create_and_log_in(client, conn, roles=["production", "stock"])

    def test_permissions_are_the_union_of_the_roles(self, client, db_conn):
        self._production_plus_stock(client, db_conn)

        assert client.get("/api/inventory").status_code == 200
        assert client.get("/api/orders").status_code == 200
        assert client.get("/api/plate-type-prices").status_code == 403
        assert {"inventory.manage", "records.view"} <= permissions(client)

    def test_assigning_and_unassigning_admin_applies_on_the_next_request(self, client, db_conn):
        user_id = self._production_plus_stock(client, db_conn)
        assert client.get("/api/cash-summary").status_code == 403

        assert repository.assign_role(db_conn, user_id, ADMIN_ROLE) is True
        db_conn.commit()
        expire_access_token(client)
        _refresh(client)
        assert client.get("/api/orders").status_code == 200
        assert client.get("/api/cash-summary").status_code == 200

        assert repository.unassign_role(db_conn, user_id, ADMIN_ROLE) is True
        db_conn.commit()
        expire_access_token(client)
        _refresh(client)
        assert client.get("/api/orders").status_code == 200
        assert client.get("/api/cash-summary").status_code == 403

    def test_user_whose_roles_are_all_removed_opens_nothing(self, client, db_conn):
        user_id = _create_and_log_in(client, db_conn, roles=["production"])
        assert client.get("/api/orders").status_code == 200

        assert repository.set_user_roles(db_conn, user_id, []) is True
        db_conn.commit()

        expire_access_token(client)
        assert _refresh(client).status_code == 200
        assert permissions(client) == set()
        assert client.get("/api/orders").status_code == 403


class TestAccessUnchanged:
    def test_every_seeded_user_keeps_the_access_of_their_single_role(self, db_conn):
        """The old rule (one role: admin gets every code, otherwise that
        role's stored codes in the catalog) and the new one (the union over
        user_roles) give each seeded user the same permissions."""
        for username, _password_hash, role in _TEST_USERS:
            user = repository.get_user_by_username(db_conn, username)
            assert user is not None
            if role == ADMIN_ROLE:
                before = PERMISSION_CODES
            else:
                before = repository.get_role_permissions(db_conn, role) & PERMISSION_CODES
            after = effective_permissions(user.roles, repository.get_user_permissions(db_conn, user.id))
            assert after == before, username
