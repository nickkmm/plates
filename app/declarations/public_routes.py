"""/declaracion -- the PUBLIC (no login) sworn-declaration form.

This is the app's first public write endpoint, so there is deliberately NO
login decorator and everything else is defence in depth. The anti-spam checks,
the parsing, the file saving and the validation live in submission.py, shared
with the JSON API (public_api.py); this module only renders its outcome:

* Availability gate: the form only works when Turnstile is configured
  (`TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`) or `TURNSTILE_BYPASS` is on
  (dev/tests). Otherwise GET and POST answer 503, so production exposes
  nothing until the owner sets the Cloudflare keys.
* CSRF token: checked by hand, after raising the body cap (see
  app/web/csrf.py).
* A refused submission redraws the form with its messages and what was typed
  (never the signature); an accepted one answers the same generic page
  whatever the status of the declaration.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from flask import Blueprint, Response, current_app, make_response, render_template, request
from werkzeug.exceptions import RequestEntityTooLarge

from app.declarations import submission
from app.declarations.service import MAX_CARDS
from app.web.csrf import csrf

bp = Blueprint("public_declaration", __name__)


def _page(template: str, status: int = 200, **context: Any) -> Response:
    response = make_response(render_template(template, **context), status)
    response.headers.update(submission.RESPONSE_HEADERS)
    return response


def _total_plates(form: Mapping[str, str], indices: list[int]) -> int:
    """Sum of the (valid) per-card quantities, for the read-only total shown on re-render."""
    total = 0
    for i in indices:
        quantity = submission.parse_quantity(form.get(f"card_{i}_plate_quantity", ""))
        total += quantity if quantity in (1, 2) else 0
    return total or 1


def _render_form(
    status: int = 200, *, form: dict[str, str] | None = None, errors: list[str] | None = None,
) -> Response:
    form = form or {}
    # Never render more blocks than allowed, whatever was posted.
    indices = submission.card_indices(form)[:MAX_CARDS] or [0]
    return _page(
        "declaration.html", status,
        form=form, errors=errors or [],
        card_indices=indices,
        total_plates=_total_plates(form, indices),
        **vars(submission.form_options()),
    )


@bp.errorhandler(RequestEntityTooLarge)
def _too_large(_exc: RequestEntityTooLarge) -> Response:
    return _render_form(413, errors=[submission.ERR_TOO_LARGE])


@bp.get("/declaracion")
def declaration_form() -> Response:
    if not submission.form_enabled():
        return _page("declaration_unavailable.html", 503)
    return _render_form()


@bp.post("/declaracion")
@csrf.exempt
def declaration_submit() -> Response:
    if not submission.form_enabled():
        return _page("declaration_unavailable.html", 503)
    # The form carries the identity photos: raise the body cap for this route
    # only (before the form is parsed); every other route keeps the global one.
    request.max_content_length = submission.MAX_REQUEST_BYTES
    # CSRF is checked here by hand, not by the app-wide check: that one runs
    # before this route and would parse the body under the global 12 MB cap.
    # A bad token raises CSRFError (the app's 400 page); nothing is stored.
    # Like the automatic check, it follows WTF_CSRF_ENABLED (off in tests).
    if current_app.config["WTF_CSRF_ENABLED"]:
        csrf.protect()
    refusal = submission.submit_form()
    if refusal is not None:
        return _render_form(refusal.status, form=submission.raw_form(request.form), errors=refusal.messages)
    # Same page for approved, pending_review and a honeypot hit.
    return _page("declaration_received.html")
