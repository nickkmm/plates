"""Portal users: the login accounts of a customer's staff, created and
turned on or off by INGSE staff through /api/customers/<id>/users
(app/customers/portal_users_api.py).

A portal user is a `users` row with `customer_id` set, holding only the
`customer` role, and created with `must_change_password` so the first login
forces a new password. Every function takes an open `conn`, may write and
never commits or rolls back (see app/shared/db.py): the caller commits.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from datetime import datetime

import psycopg
from psycopg.rows import DictRow
from werkzeug.security import generate_password_hash

from app.auth import account_links, refresh_tokens, repository, service
from app.auth.repository import UserRecord
from app.shared.normalize_fields import MSG_EMAIL, normalize_email
from app.shared.timezones import utc_now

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
    invitation_pending: bool


class InvitationNotPendingError(ValueError):
    pass


class PortalUserValidationError(ValueError):
    def __init__(self, fields: dict[str, str]) -> None:
        super().__init__(", ".join(sorted(fields)))
        self.fields = fields


class PortalEmailExistsError(ValueError):
    pass


def _portal_users(conn: psycopg.Connection[DictRow], users: list[UserRecord]) -> list[PortalUser]:
    logins = repository.last_successful_logins(conn, [u.username for u in users])
    pending = account_links.pending_user_ids(conn, [u.id for u in users])
    return [
        PortalUser(
            id=u.id, username=u.username, active=u.active, created_at=u.created_at,
            must_change_password=u.must_change_password, last_login_at=logins.get(u.username),
            invitation_pending=u.id in pending,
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


def _email_error(email: str) -> str | None:
    try:
        return None if normalize_email(email) else MSG_EMAIL
    except ValueError as exc:
        return str(exc)


def _insert_portal_user(
    conn: psycopg.Connection[DictRow], *, customer_id: int, email: str, password: str, created_by: int,
) -> int:
    try:
        return repository.create_user(
            conn, username=service.login_name(email), password_hash=generate_password_hash(password),
            roles=[CUSTOMER_ROLE], assigned_by=created_by, customer_id=customer_id, must_change_password=True,
        )
    except psycopg.errors.UniqueViolation as exc:
        raise PortalEmailExistsError(email) from exc


def create_portal_user(
    conn: psycopg.Connection[DictRow], *, customer_id: int, email: str, temporary_password: str, created_by: int,
) -> PortalUser:
    errors: dict[str, str] = {}
    email_error = _email_error(email)
    if email_error:
        errors["email"] = email_error
    if len(temporary_password) < service.PASSWORD_MIN_LENGTH:
        errors["temporary_password"] = service.MSG_SHORT_PASSWORD
    if errors:
        raise PortalUserValidationError(errors)
    user_id = _insert_portal_user(
        conn, customer_id=customer_id, email=email, password=temporary_password, created_by=created_by,
    )
    return _portal_user(conn, user_id)


def invite_portal_user(
    conn: psycopg.Connection[DictRow], *, customer_id: int, email: str, created_by: int,
) -> tuple[PortalUser, str]:
    email_error = _email_error(email)
    if email_error:
        raise PortalUserValidationError({"email": email_error})
    account_links.check_invitation_limit(conn, created_by)
    user_id = _insert_portal_user(
        conn, customer_id=customer_id, email=email, password=secrets.token_urlsafe(32), created_by=created_by,
    )
    link = account_links.issue_invitation(conn, user_id, created_by=created_by)
    return _portal_user(conn, user_id), link


def invite_portal_user_again(
    conn: psycopg.Connection[DictRow], *, customer_id: int, user_id: int, created_by: int,
) -> tuple[PortalUser, str] | None:
    user = repository.get_user_by_id(conn, user_id)
    if user is None or user.customer_id != customer_id:
        return None
    if not user.active or not account_links.pending_user_ids(conn, [user_id]):
        raise InvitationNotPendingError()
    account_links.check_invitation_limit(conn, created_by)
    link = account_links.issue_invitation(conn, user_id, created_by=created_by)
    return _portal_user(conn, user_id), link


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
        repository.expire_account_tokens(conn, user_id, utc_now())
    return _portal_user(conn, user_id)
