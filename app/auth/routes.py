"""/logout -- the Jinja logout (open, POST only).

The login page is the Next.js screen at /login (frontend/src/app/(auth)/login,
routed by the proxy), which signs in through POST /api/auth/login
(app/auth/api.py). Logout signs out through app/auth/login.py, the same code
as the JSON auth API. The access check every OTHER blueprint uses
(permission_required/authenticated) lives in app/shared/auth.py. The Flask
session only holds the CSRF token.
"""

from __future__ import annotations

from flask import Blueprint, redirect, session, url_for

from app.auth import login as auth_login

bp = Blueprint("auth_routes", __name__)


@bp.post("/logout")
def logout():
    """Clears the access cookie and the session, then ends at
    /api/auth/logout/continue, which receives the refresh cookie and revokes it."""
    session.clear()
    return auth_login.clear_access_cookie(redirect(url_for("auth_api.logout_continue")))
