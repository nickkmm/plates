"""The shared plumbing of the JSON API under `/api` (docs/WEB.md, "JSON API").

`init_api(app)`, called from app/main.py, gives every error (under `/api/`
or not, an unknown URL included) a JSON body `{"error": {"code": ..., "message": ...}}` (a fixed English code,
a Spanish message, never HTML or the abort() description) and refuses a
POST/PUT/PATCH/DELETE under `/api/` without `X-Requested-With:
XMLHttpRequest` with a 403 before the view runs: a cross-site form can't set
that header, so it is the API's CSRF defence.

Depends on no domain package.
"""

from __future__ import annotations

from typing import Any

from flask import Flask, Response, jsonify, request
from pydantic import BaseModel
from werkzeug.exceptions import HTTPException, InternalServerError, MethodNotAllowed

_CHECKED_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})

# status -> (code, message) of the JSON error the app answers.
HTTP_ERRORS: dict[int, tuple[str, str]] = {
    400: ("bad_request", "No pudimos procesar la solicitud. Revisa los datos e intenta de nuevo."),
    401: ("not_authenticated", "Tu sesión expiró. Inicia sesión de nuevo."),
    403: ("forbidden", "No tienes permiso para hacer esto."),
    404: ("not_found", "No encontramos lo que buscas."),
    405: ("method_not_allowed", "Esta acción no está permitida aquí."),
    409: ("conflict", "Alguien más cambió estos datos. Recarga la página e intenta de nuevo."),
    # The limit is MAX_CONTENT_LENGTH in app/main.py.
    413: ("payload_too_large", "Lo que enviaste pesa más de 12 MB. Sube un archivo más liviano."),
    429: ("rate_limited", "Hiciste demasiadas solicitudes. Espera un momento e intenta de nuevo."),
    500: ("internal_error", "Algo salió mal. Intenta de nuevo en unos minutos."),
}
MSG_MISSING_REQUESTED_WITH = "No se pudo procesar la solicitud. Recarga la página e intenta de nuevo."
MSG_INVALID_FIELDS = "Revisa los campos marcados e intenta de nuevo."


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail


class FieldErrorDetail(BaseModel):
    code: str
    message: str
    # field name -> its Spanish message. Absent from a 400 that is not about
    # the fields (invalid_body), which shares the status.
    fields: dict[str, str] = {}


class FieldErrorResponse(BaseModel):
    error: FieldErrorDetail


def client_ip(request: Any) -> str:
    """Best-effort client IP.

    Reads `X-Real-IP` first: the shared nginx sets it, and the app is
    reached through `plates-proxy` (deploy/nginx/nginx.conf), which passes
    that header through unchanged, while `request.remote_addr` would be the
    proxy container. The header is trusted ONLY because the app container's
    port is bound to localhost and is otherwise reachable only through those
    proxies, so a client cannot reach the app directly and spoof it.
    """
    real_ip = (request.headers.get("X-Real-IP") or "").strip()
    if real_ip:
        return str(real_ip)
    return str(request.remote_addr or "unknown")


def is_api_request() -> bool:
    """True when the current request is under `/api`."""
    return request.path == "/api" or request.path.startswith("/api/")


def error_response(status: int, code: str, message: str) -> Response:
    """The JSON error body with that status, never cached."""
    body = ErrorResponse(error=ErrorDetail(code=code, message=message))
    response = jsonify(body.model_dump())
    response.status_code = status
    response.headers["Cache-Control"] = "no-store"
    return response


def field_error_response(fields: dict[str, str]) -> Response:
    """400 invalid_fields with one Spanish message per bad field, never cached."""
    body = FieldErrorResponse(error=FieldErrorDetail(code="invalid_fields", message=MSG_INVALID_FIELDS, fields=fields))
    response = jsonify(body.model_dump())
    response.status_code = 400
    response.headers["Cache-Control"] = "no-store"
    return response


def http_error_response(status: int) -> Response:
    """The JSON error of HTTP_ERRORS for that status."""
    code, message = HTTP_ERRORS[status]
    return error_response(status, code, message)


def _handle_http_error(exc: HTTPException) -> Response:
    status = exc.code if exc.code in HTTP_ERRORS else 500
    response = http_error_response(status)
    if isinstance(exc, MethodNotAllowed) and exc.valid_methods:
        response.headers["Allow"] = ", ".join(exc.valid_methods)
    return response


def _require_requested_with() -> Response | None:
    if (
        is_api_request()
        and request.method in _CHECKED_METHODS
        and request.headers.get("X-Requested-With") != "XMLHttpRequest"
    ):
        return error_response(403, "missing_requested_with", MSG_MISSING_REQUESTED_WITH)
    return None


def init_api(app: Flask) -> None:
    """Register the JSON error handlers and the X-Requested-With check.
    500 is registered on InternalServerError, not on Exception, so Flask's
    exception logging and Sentry still see every unhandled error."""
    for status in HTTP_ERRORS:
        if status != 500:
            app.register_error_handler(status, _handle_http_error)
    app.register_error_handler(InternalServerError, _handle_http_error)
    app.before_request(_require_requested_with)
