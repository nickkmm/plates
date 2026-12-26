from __future__ import annotations

import hashlib
import os
import secrets
from datetime import timedelta

import psycopg
from flask import current_app
from psycopg.rows import DictRow
from werkzeug.security import generate_password_hash

from app.auth import refresh_tokens, repository, service
from app.shared import db, email
from app.shared.timezones import utc_now

INVITATION = "invitation"
PASSWORD_RESET = "password_reset"
LIFETIME_OF_KIND = {INVITATION: timedelta(days=7), PASSWORD_RESET: timedelta(hours=1)}

LIMIT_WINDOW = timedelta(hours=1)
MAX_INVITATIONS_PER_STAFF_USER = 30
MAX_RESETS_PER_USER = 3

DEFAULT_PUBLIC_BASE_URL = "https://placas.ingse.co"

INVITATION_SUBJECT = "Tu acceso al portal de clientes de INGSE"
RESET_SUBJECT = "Cambia tu contraseña del portal de INGSE"


class InvalidLinkError(Exception):
    pass


class TooManyInvitationsError(Exception):
    pass


def _hash(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def _url(raw: str) -> str:
    base = os.environ.get("PUBLIC_BASE_URL", "").strip().rstrip("/") or DEFAULT_PUBLIC_BASE_URL
    return f"{base}/set-password#{raw}"


def _issue(conn: psycopg.Connection[DictRow], user_id: int, kind: str, *, created_by: int | None = None) -> str:
    raw = secrets.token_urlsafe(32)
    now = utc_now()
    repository.expire_account_tokens(conn, user_id, now)
    repository.insert_account_token(
        conn, user_id=user_id, kind=kind, token_hash=_hash(raw), created_at=now,
        expires_at=now + LIFETIME_OF_KIND[kind], created_by=created_by,
    )
    return _url(raw)


def check_invitation_limit(conn: psycopg.Connection[DictRow], created_by: int) -> None:
    sent = repository.count_account_tokens_created_by(conn, created_by, INVITATION, utc_now() - LIMIT_WINDOW)
    if sent >= MAX_INVITATIONS_PER_STAFF_USER:
        raise TooManyInvitationsError()


def issue_invitation(conn: psycopg.Connection[DictRow], user_id: int, *, created_by: int) -> str:
    return _issue(conn, user_id, INVITATION, created_by=created_by)


def pending_user_ids(conn: psycopg.Connection[DictRow], user_ids: list[int]) -> set[int]:
    return repository.users_with_unused_invitation(conn, user_ids, INVITATION)


def send_invitation(to: str, customer_name: str, link: str) -> bool:
    text = (
        f"Hola:\n\nINGSE te dio acceso al portal de clientes para {customer_name}. "
        "Allí puedes armar tus pedidos de placas, enviarlos y ver cómo van.\n\n"
        f"Crea tu contraseña en este enlace:\n{link}\n\n"
        f"Tu usuario es este correo: {to}\n"
        "El enlace vence en 7 días y sirve una sola vez. Si vence, pídele uno nuevo a INGSE.\n\n"
        "Si no esperabas este correo, no tienes que hacer nada.\n"
    )
    try:
        email.get_email_sender().send(to, INVITATION_SUBJECT, text)
    except email.EmailError as exc:
        current_app.logger.warning("invitation email not sent: %s", exc)
        return False
    return True


def request_password_reset(address: str) -> None:
    link = _issue_reset(address)
    if link is None:
        return
    text = (
        "Hola:\n\nRecibimos una solicitud para cambiar tu contraseña del portal de clientes de INGSE.\n\n"
        f"Escribe la nueva en este enlace:\n{link}\n\n"
        "El enlace vence en 1 hora y sirve una sola vez.\n\n"
        "Si no lo pediste, no tienes que hacer nada: tu contraseña sigue igual.\n"
    )
    email.send_in_background(address, RESET_SUBJECT, text)


def _issue_reset(address: str) -> str | None:
    with db.get_conn() as conn:
        user = repository.get_user_by_username(conn, address)
        if user is None or not user.active or user.customer_id is None:
            return None
        if pending_user_ids(conn, [user.id]):
            return None
        since = utc_now() - LIMIT_WINDOW
        if repository.count_account_tokens_for_user(conn, user.id, PASSWORD_RESET, since) >= MAX_RESETS_PER_USER:
            return None
        link = _issue(conn, user.id, PASSWORD_RESET)
        conn.commit()
    return link


def set_password(raw: str, new_password: str) -> str | None:
    password_error = service.validate_password(new_password, new_password)
    if password_error:
        return password_error
    now = utc_now()
    with db.get_conn() as conn:
        token = repository.get_account_token_for_update(conn, _hash(raw))
        if token is None or token.used_at is not None or token.expires_at <= now:
            raise InvalidLinkError()
        user = repository.get_user_by_id(conn, token.user_id)
        if user is None or not user.active:
            raise InvalidLinkError()
        repository.mark_account_token_used(conn, token.id, now)
        repository.expire_account_tokens(conn, user.id, now)
        repository.set_user_password(conn, user.id, generate_password_hash(new_password))
        repository.set_must_change_password(conn, user.id, False)
        refresh_tokens.revoke_user(conn, user.id)
        conn.commit()
    current_app.logger.info("password set from a link: user_id=%s", user.id)
    return None
