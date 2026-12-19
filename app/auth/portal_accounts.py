"""Portal users: the login accounts of a customer's staff, created and
turned on or off by INGSE staff through /api/customers/<id>/users
(app/customers/portal_users_api.py).

A portal user is a `users` row with `customer_id` set, holding only the
`customer` role, and created with `must_change_password` so the first login
forces a new password. Every function takes an open `conn`, may write and
never commits or rolls back (see app/shared/db.py): the caller commits.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

import psycopg
from psycopg.rows import DictRow
from werkzeug.security import generate_password_hash

from app.auth import refresh_tokens, repository, service
from app.auth.repository import UserRecord

# The one role of a portal user (seeded by migration 0023): portal.pedidos.
CUSTOMER_ROLE = "customer"


@dataclass
class PortalUser:
    """A portal user as staff see it: never the password hash."""

    id: int
    username: str
    active: bool
    created_at: datetime | None
    must_change_password: bool
    # the latest successful login (naive UTC), None if it never logged in
    last_login_at: datetime | None


class PortalUserValidationError(ValueError):
    """Bad username or temporary password; `fields` maps each to its Spanish message."""

    def __init__(self, fields: dict[str, str]) -> None:
        super().__init__(", ".join(sorted(fields)))
        self.fields = fields


class PortalUsernameExistsError(ValueError):
    """Another user, staff or portal, already has the username. The
    connection is then in a failed transaction: leave the `with
    db.get_conn()` block."""


def _portal_users(conn: psycopg.Connection[DictRow], users: list[UserRecord]) -> list[PortalUser]:
    logins = repository.last_successful_logins(conn, [u.username for u in users])
    return [
        PortalUser(
            id=u.id, username=u.username, active=u.active, created_at=u.created_at,
            must_change_password=u.must_change_password, last_login_at=logins.get(u.username),
        )
        for u in users
    ]


def _portal_user(conn: psycopg.Connection[DictRow], user_id: int) -> PortalUser:
    user = repository.get_user_by_id(conn, user_id)
    assert user is not None, "the user was just written"
    return _portal_users(conn, [user])[0]


def list_portal_users(conn: psycopg.Connection[DictRow], customer_id: int) -> list[PortalUser]:
    """The customer's portal users, active or not, by id."""
    return _portal_users(conn, repository.list_users_for_customer(conn, customer_id))


def create_portal_user(
    conn: psycopg.Connection[DictRow], *, customer_id: int, username: str, temporary_password: str, created_by: int,
) -> PortalUser:
    """An active user of `customer_id` with only the customer role, the
    werkzeug hash of `temporary_password` and must_change_password set.
    `username` is already stripped. Raises PortalUserValidationError (the
    users API's username and password length rules, every bad field at once)
    or PortalUsernameExistsError."""
    errors: dict[str, str] = {}
    if not service.USERNAME_RE.fullmatch(username):
        errors["username"] = service.MSG_BAD_USERNAME
    if len(temporary_password) < service.PASSWORD_MIN_LENGTH:
        errors["temporary_password"] = service.MSG_SHORT_PASSWORD
    if errors:
        raise PortalUserValidationError(errors)
    try:
        user_id = repository.create_user(
            conn, username=username, password_hash=generate_password_hash(temporary_password),
            roles=[CUSTOMER_ROLE], assigned_by=created_by, customer_id=customer_id, must_change_password=True,
        )
    except psycopg.errors.UniqueViolation as exc:
        raise PortalUsernameExistsError(username) from exc
    return _portal_user(conn, user_id)


def set_portal_user_active(
    conn: psycopg.Connection[DictRow], *, customer_id: int, user_id: int, active: bool,
) -> PortalUser | None:
    """Turn a portal user of `customer_id` on or off; turning an active user
    off revokes its refresh tokens. None, with nothing written, when the user
    doesn't exist or isn't a portal user of this customer (staff included)."""
    user = repository.get_user_by_id(conn, user_id)
    if user is None or user.customer_id != customer_id:
        return None
    repository.update_user(conn, user_id, active=active)
    if user.active and not active:
        refresh_tokens.revoke_user(conn, user_id)
    return _portal_user(conn, user_id)
