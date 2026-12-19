"""/api/portal -- the customer portal JSON API: the portal user's open
pedido (read, add/edit/delete lines, import an Excel) and its submit to
INGSE.

Routes stay thin: read the input, call app/portal/service.py, return a
schema from app/portal/schemas.py. Every route is @portal_required: the
customer id comes from the access token (the decorator's `customer_id`) and
the user id from its claims, never from the request. The open pedido is the
user's own: a line of another user or customer, or of a pedido already sent,
answers the same 404 as one that doesn't exist. Every response is
`Cache-Control: no-store`; every write must send
`X-Requested-With: XMLHttpRequest` (app/shared/api.py). See
docs/CUSTOMER_PORTAL.md and docs/WEB.md, "Portal endpoints".
"""

from __future__ import annotations

from flask import Response, current_app, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import BaseModel, ValidationError

from app.orders.pdf_extract import ParsedLine
from app.portal import service
from app.portal.schemas import (
    OpenPedidoOut,
    PedidoImport,
    PedidoLineIn,
    PedidoLineOut,
    PedidoLinePath,
    PedidoSubmit,
    SentPedidoOut,
)
from app.shared import db
from app.shared.api import (
    ErrorResponse,
    FieldErrorResponse,
    error_response,
    field_error_response,
    http_error_response,
)
from app.shared.auth import current_user, portal_required

bp = APIBlueprint("portal_api", __name__, url_prefix="/api/portal", abp_tags=[Tag(name="portal")])

# The request bodies are declared for the contract only: the views read them
# by hand, so every bad one answers invalid_body or invalid_file
# (flask-openapi3's own validation would answer its 422 body).
for _model in (PedidoLineIn, PedidoSubmit, PedidoImport):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())


def _body(model: type[BaseModel], content_type: str = "application/json") -> dict[str, object]:
    return {"required": True, "content": {content_type: {"schema": {"$ref": f"#/components/schemas/{model.__name__}"}}}}


MSG_INVALID_LINE = "No pudimos leer la línea del pedido. Recarga la página e intenta de nuevo."
MSG_INVALID_SUBMIT = "No pudimos leer el pedido. Recarga la página e intenta de nuevo."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _user_id() -> int:
    user = current_user()
    assert user is not None  # @portal_required let the request in
    return user.user_id


def _json(body: BaseModel, status: int = 200) -> Response:
    # mode="json" writes the dates as ISO 8601.
    response = jsonify(body.model_dump(mode="json"))
    response.status_code = status
    return response


def _line_out(line: service.PedidoLine) -> PedidoLineOut:
    fields = {key: getattr(line.line, key) for key in PedidoLineOut.model_fields if key != "warnings"}
    return PedidoLineOut(**fields, warnings=line.warnings)


def _open_pedido_out(pedido: service.OpenPedido) -> OpenPedidoOut:
    return OpenPedidoOut(id=pedido.id, lines=[_line_out(line) for line in pedido.lines], updated_at=pedido.updated_at)


def _line_in() -> ParsedLine | None:
    """The request's line body, or None when it is not a valid PedidoLineIn."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None
    try:
        body = PedidoLineIn.model_validate(data)
    except ValidationError:
        return None
    return ParsedLine(**body.model_dump())


def _too_many_lines() -> Response:
    return error_response(429, "too_many_lines", service.MSG_TOO_MANY_LINES)


@bp.get(
    "/pedidos/open",
    summary="The user's open pedido",
    responses={200: OpenPedidoOut, 401: ErrorResponse, 403: ErrorResponse},
)
@portal_required
def get_open_pedido(customer_id: int) -> Response:
    with db.get_conn() as conn:
        pedido = service.get_open_pedido(conn, customer_id=customer_id, user_id=_user_id())
    return _json(_open_pedido_out(pedido))


@bp.post(
    "/pedidos/open/lines",
    summary="Add a line to the user's open pedido, creating the pedido when there is none",
    responses={
        201: PedidoLineOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 429: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(PedidoLineIn)},
)
@portal_required
def add_line(customer_id: int) -> Response:
    line = _line_in()
    if line is None:
        return error_response(400, "invalid_body", MSG_INVALID_LINE)
    try:
        with db.get_conn() as conn:
            added = service.add_line(conn, line, customer_id=customer_id, user_id=_user_id())
            conn.commit()
    except service.PedidoValidationError as exc:
        return field_error_response(exc.fields)
    except service.TooManyLinesError:
        return _too_many_lines()
    return _json(_line_out(added), 201)


@bp.patch(
    "/pedidos/open/lines/<int:line_id>",
    summary="Replace a line of the user's open pedido",
    responses={
        200: PedidoLineOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(PedidoLineIn)},
)
@portal_required
def update_line(path: PedidoLinePath, customer_id: int) -> Response:
    line = _line_in()
    if line is None:
        return error_response(400, "invalid_body", MSG_INVALID_LINE)
    try:
        with db.get_conn() as conn:
            updated = service.update_line(conn, path.line_id, line, customer_id=customer_id, user_id=_user_id())
            conn.commit()
    except service.LineNotFoundError:
        return http_error_response(404)
    except service.PedidoValidationError as exc:
        return field_error_response(exc.fields)
    return _json(_line_out(updated))


@bp.delete(
    "/pedidos/open/lines/<int:line_id>",
    summary="Delete a line of the user's open pedido",
    responses={204: None, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@portal_required
def delete_line(path: PedidoLinePath, customer_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            service.delete_line(conn, path.line_id, customer_id=customer_id, user_id=_user_id())
            conn.commit()
    except service.LineNotFoundError:
        return http_error_response(404)
    return Response(status=204)


@bp.post(
    "/pedidos/open/import",
    summary="Append the lines of a pedido Excel (.xlsx) to the user's open pedido, all or nothing",
    responses={
        201: OpenPedidoOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 413: ErrorResponse,
        429: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(PedidoImport, "multipart/form-data")},
)
@portal_required
def import_pedido(customer_id: int) -> Response:
    upload = request.files.get("file")
    try:
        lines = service.read_import(upload.read() if upload is not None else None, current_app.logger)
    except service.ImportFileError as exc:
        return error_response(400, exc.code, exc.message)
    try:
        with db.get_conn() as conn:
            pedido = service.import_lines(conn, lines, customer_id=customer_id, user_id=_user_id())
            conn.commit()
    except service.PedidoValidationError as exc:
        return field_error_response(exc.fields)
    except service.TooManyLinesError:
        return _too_many_lines()
    return _json(_open_pedido_out(pedido), 201)


@bp.post(
    "/pedidos/open/submit",
    summary="Send the user's open pedido to INGSE with its payment method",
    responses={
        200: SentPedidoOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(PedidoSubmit)},
)
@portal_required
def submit_pedido(customer_id: int) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_SUBMIT)
    try:
        body = PedidoSubmit.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_SUBMIT)
    try:
        with db.get_conn() as conn:
            sent = service.submit_open_pedido(conn, body.payment_method, customer_id=customer_id, user_id=_user_id())
            conn.commit()
    except service.PedidoValidationError as exc:
        return field_error_response(exc.fields)
    except service.EmptyPedidoError:
        return error_response(409, "empty_pedido", service.MSG_EMPTY_PEDIDO)
    pedido = sent.pedido
    assert pedido.number is not None and pedido.payment_method is not None and pedido.submitted_at is not None
    return _json(SentPedidoOut(
        id=pedido.id, number=pedido.number, status=pedido.status, payment_method=pedido.payment_method,
        submitted_at=pedido.submitted_at, lines=[_line_out(line) for line in sent.lines],
    ))
