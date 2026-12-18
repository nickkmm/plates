"""Who the request's user is and what they may open, from the access token.

Every protected route is decorated with @permission_required("<code>") (or
@authenticated for `/` and `/api/dashboard` alone). Both read only the `access_token` cookie: a
JWT of app/shared/tokens.py whose claims carry the user id, the username and
the effective permissions computed at login or refresh. Nothing here reads the
database, so a deactivation or a role change takes effect when the user's
access token expires (5 minutes) and the refresh reloads them.

Without a valid token (missing, invalid or expired) every request is refused
with the JSON 401; the Next.js client then refreshes or sends the user to
`/login`. This module depends on no domain package.
"""

from __future__ import annotations

from collections.abc import Callable
from contextlib import suppress
from functools import wraps
from typing import Any

from flask import abort, g, request
from werkzeug.wrappers import Response

from app.shared.api import http_error_response
from app.shared.timezones import utc_now
from app.shared.tokens import ACCESS_COOKIE, AccessClaims, TokenError, decode_access_token

View = Callable[..., Any]


def _load() -> None:
    """Decode the access cookie once per request, caching the claims (or
    None) on flask.g."""
    if "_access_claims_loaded" in g:
        return
    claims: AccessClaims | None = None
    token = request.cookies.get(ACCESS_COOKIE)
    if token:
        with suppress(TokenError):
            claims = decode_access_token(token, utc_now())
    g._access_claims_loaded = True
    g.access_claims = claims


def current_user() -> AccessClaims | None:
    """The verified claims of the request's access token, or None when the
    cookie is missing, invalid or expired."""
    _load()
    claims: AccessClaims | None = g.access_claims
    return claims


def signed_in_user() -> AccessClaims:
    """current_user() in a view behind @authenticated or
    @permission_required, where it is never None."""
    user = current_user()
    if user is None:
        raise RuntimeError("signed_in_user() called without a valid access token")
    return user


def has_permission(code: str) -> bool:
    """True only when the access token's permissions hold `code`. False
    (never an error) without a valid token."""
    user = current_user()
    return user is not None and code in user.perms


def _refuse() -> Response:
    """The answer to a request without a valid access token."""
    return http_error_response(401)


def authenticated(view: View) -> View:
    """Any valid access token, whatever its permissions. Only for `/`, which
    itself decides where (or whether) the user may go, and for
    `/api/dashboard`, which computes only the blocks the token's permissions
    open."""

    @wraps(view)
    def wrapped(*args: Any, **kwargs: Any) -> Any:
        if current_user() is None:
            return _refuse()
        return view(*args, **kwargs)

    return wrapped


def permission_required(*codes: str) -> Callable[[View], View]:
    """Like @authenticated, then 403 unless the token's permissions hold at
    least one of `codes`. Every protected route uses this with one code; no
    route that writes may accept 'records.view'. The wrapper exposes the codes
    as `required_permissions`."""

    def decorator(view: View) -> View:
        @wraps(view)
        def wrapped(*args: Any, **kwargs: Any) -> Any:
            if current_user() is None:
                return _refuse()
            if not any(has_permission(code) for code in codes):
                abort(403)
            return view(*args, **kwargs)

        wrapped.required_permissions = codes  # type: ignore[attr-defined]
        return wrapped

    return decorator
