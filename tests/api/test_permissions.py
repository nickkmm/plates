"""Route access decided from the access token's permissions, computed from
`users`, `user_roles` and `role_permissions` at login and at every refresh
(app.shared.auth.permission_required): a deactivated user or a role change
takes effect once the access token expires (5 minutes) and the refresh
reloads the user, a custom role sees only
its own screens, a user with several roles gets the union of their
permissions, a user with no permissions gets the 403 page on `/`, and admin
(in any of the user's roles) keeps every permission whatever role_permissions
stores for it.

Needs a real Postgres connection (`db_conn`/`clean_db`): setup done through
`db_conn` is committed so the app's own connection sees it.
"""

from __future__ import annotations

from urllib.parse import urlparse

from werkzeug.security import generate_password_hash

from app.auth import repository
from app.auth.permissions import ADMIN_ROLE, PERMISSION_CODES, effective_permissions
from app.web.navigation import landing_url
from tests.conftest import _TEST_USERS
from tests.web._helpers import expire_access_token, log_in, nav_links

NO_PERMISSIONS_TEXT = "Tu usuario no tiene permisos asignados. Pide a un administrador que te asigne un rol."


def _refresh(client) -> None:
    """Rotate the tokens the way a page does after the access token expires,
    so the next API call carries the user's current permissions."""
    assert client.get("/api/auth/refresh/continue?next=/").status_code == 302


def _create_and_log_in(client, conn, *, roles, username="customuser", password="custompass123"):
    user_id = repository.create_user(conn, username=username, password_hash=generate_password_hash(password), roles=roles)
    conn.commit()
    log_in(client, username, password)
    return user_id


class TestDeactivation:
    def test_deactivated_user_is_logged_out_on_the_next_request(self, punto_venta_client, db_conn):
        assert urlparse(punto_venta_client.get("/").headers["Location"]).path == "/orders/new"

        user = repository.get_user_by_username(db_conn, "puntoventauser")
        assert user is not None
        repository.update_user(db_conn, user.id, active=False)
        db_conn.commit()

        # The current access token still works until it expires...
        assert urlparse(punto_venta_client.get("/").headers["Location"]).path == "/orders/new"
        # ...then the refresh finds the user inactive: /login, cookies cleared.
        expire_access_token(punto_venta_client)
        resp = punto_venta_client.get("/")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/api/auth/refresh/continue"
        resp = punto_venta_client.get("/", follow_redirects=True)
        assert resp.request.path == "/login"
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
        _refresh(client)
        assert client.get("/api/orders").status_code == 200


class TestCustomRole:
    def test_inventory_only_role_reaches_only_inventory(self, client, db_conn):
        repository.create_role(db_conn, name="inventory_clerk", label="Inventario solo",
                       permissions=["inventory.manage"])
        _create_and_log_in(client, db_conn, roles=["inventory_clerk"])

        assert client.get("/api/inventory").status_code == 200
        assert client.get("/api/orders").status_code == 403
        assert client.get("/api/plate-type-prices").status_code == 403

        resp = client.get("/")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/inventory"


class TestInventoryScreenIsNext:
    """/inventory is the Next.js screen (deploy/nginx/routes/inventory.conf):
    the nav and the landing still point at it, and Flask no longer serves it."""

    def test_landing_url_of_an_inventory_only_user_is_the_next_screen(self):
        assert landing_url({"inventory.manage"}) == "/inventory"

    def test_flask_answers_404_to_the_old_inventory_pages(self, authenticated_client):
        assert authenticated_client.get("/inventory").status_code == 404
        data = {"category": "MOTO PARTICULAR", "quantity": "250"}
        assert authenticated_client.post("/inventory/alistado", data=data).status_code == 404


class TestProductionBoardIsNext:
    """/production is the Next.js board (deploy/nginx/routes/production.conf):
    the nav and the landing point at it."""

    def test_landing_url_of_a_production_only_user_is_the_next_board(self):
        assert landing_url({"production.view"}) == "/production"
        assert landing_url({"production.view", "records.view"}) == "/production"


class TestCashSummaryScreenIsNext:
    """/cash-summary is the Next.js screen (deploy/nginx/routes/cash-summary.conf):
    the nav and the landing point at it, and Flask no longer serves /cuadre."""

    def test_landing_url_of_a_records_only_user_is_the_orders_list(self):
        assert landing_url({"records.view"}) == "/orders"

    def test_landing_url_of_a_cash_summary_user_is_the_next_screen(self):
        assert landing_url({"cash_summary.view"}) == "/cash-summary"
        # The point_of_sale codes without orders.capture, whose /orders/new comes first.
        assert landing_url({"cash_summary.view", "declarations.review", "records.view", "production.view"}) == "/cash-summary"

    def test_admin_nav_links_the_next_cash_summary(self, authenticated_client):
        assert ("/cash-summary", "Cuadre") in nav_links(authenticated_client)

    def test_flask_answers_404_to_the_old_cash_summary_pages(self, authenticated_client):
        assert authenticated_client.get("/cuadre").status_code == 404
        assert authenticated_client.get("/cuadre/pdf?desde=2026-06-01&hasta=2026-06-02").status_code == 404


class TestCustomersScreenIsNext:
    """/customers is the Next.js screen (deploy/nginx/routes/customers.conf):
    the nav and the landing still point at it, and Flask no longer serves it."""

    def test_landing_url_of_a_customers_only_user_is_the_next_screen(self):
        assert landing_url({"customers.manage"}) == "/customers"

    def test_customers_only_role_lands_on_customers(self, client, db_conn):
        repository.create_role(db_conn, name="customers_clerk", label="Clientes solo",
                               permissions=["customers.manage"])
        _create_and_log_in(client, db_conn, roles=["customers_clerk"])

        resp = client.get("/")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/customers"

    def test_flask_answers_404_to_the_old_customers_pages(self, authenticated_client):
        assert authenticated_client.get("/customers").status_code == 404
        assert authenticated_client.get("/customers/1").status_code == 404
        assert authenticated_client.post("/customers/1", data={"name": "X"}).status_code == 404


class TestNoPermissions:
    def test_role_with_no_permissions_gets_the_403_page_on_index(self, client, db_conn):
        repository.create_role(db_conn, name="empty_role", label="Sin permisos", permissions=[])
        _create_and_log_in(client, db_conn, roles=["empty_role"])

        resp = client.get("/")
        assert resp.status_code == 403
        html = resp.get_data(as_text=True)
        assert NO_PERMISSIONS_TEXT in html
        assert "Salir" in html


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

        links = nav_links(client)
        assert ("/inventory", "Inventario") in links
        assert ("/orders", "Pedidos") in links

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

    def test_user_whose_roles_are_all_removed_gets_the_403_page(self, client, db_conn):
        user_id = _create_and_log_in(client, db_conn, roles=["production"])
        assert client.get("/api/orders").status_code == 200

        assert repository.set_user_roles(db_conn, user_id, []) is True
        db_conn.commit()

        expire_access_token(client)
        resp = client.get("/", follow_redirects=True)
        assert resp.status_code == 403
        assert NO_PERMISSIONS_TEXT in resp.get_data(as_text=True)

    def test_old_cookie_with_role_still_works_and_the_role_in_it_is_ignored(self, client, db_conn):
        """A session cookie from before the token login still carries `user`,
        `user_id` and `role`; without an access token it signs nobody in."""
        user = repository.get_user_by_username(db_conn, "produccionuser")
        assert user is not None
        with client.session_transaction() as sess:
            sess["user"] = user.username
            sess["role"] = ADMIN_ROLE
            sess["user_id"] = user.id

        resp = client.get("/")
        assert resp.status_code == 302
        assert urlparse(resp.headers["Location"]).path == "/login"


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
