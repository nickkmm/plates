"""/api/portal -- the customer portal JSON API: the portal user's open
pedido (read, add/edit/delete lines, import an Excel) and its submit to
INGSE, and the customer's sent pedidos (list, detail with their state) with
the fix and resend of a returned one.

Routes stay thin: read the input, call app/portal/service.py, return a
schema from app/portal/schemas.py. Every route is @portal_required: the
customer id comes from the access token (the decorator's `customer_id`) and
the user id from its claims, never from the request. The open pedido is the
user's own: a line of another user or customer, or of a pedido already sent,
answers the same 404 as one that doesn't exist. Every user of the customer
sees its sent pedidos and may fix a returned one; another customer's pedido,
or an open one, answers that 404 too. Every response is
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
from app.portal.photo_urls import PHOTO_FILE_RESPONSE, line_photos_out
from app.portal.repository import PHOTO_SIDES
from app.portal.schemas import (
    OpenPedidoOut,
    PedidoImport,
    PedidoLineIn,
    PedidoLineOfPedidoPath,
    PedidoLineOut,
    PedidoLinePath,
    PedidoLinePhotoIn,
    PedidoLinePhotoOfPedidoPath,
    PedidoLinePhotoPath,
    PedidoPath,
    PedidoPaymentIn,
    PedidoStateOut,
    PedidoSubmit,
    PortalCityListOut,
    PortalPedidoDetailOut,
    PortalPedidoListOut,
    PortalPedidoOut,
    PortalPedidosQuery,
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
from app.shared.cities import CITIES
from app.shared.uploads import UploadError, delete_stored_files, save_photo, send_stored_file

bp = APIBlueprint("portal_api", __name__, url_prefix="/api/portal", abp_tags=[Tag(name="portal")])

# The request bodies are declared for the contract only: the views read them
# by hand, so every bad one answers invalid_body or invalid_file
# (flask-openapi3's own validation would answer its 422 body).
for _model in (PedidoLineIn, PedidoSubmit, PedidoImport, PedidoPaymentIn, PedidoLinePhotoIn):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())


def _body(model: type[BaseModel], content_type: str = "application/json") -> dict[str, object]:
    return {"required": True, "content": {content_type: {"schema": {"$ref": f"#/components/schemas/{model.__name__}"}}}}


MSG_INVALID_LINE = "No pudimos leer la línea del pedido. Recarga la página e intenta de nuevo."
MSG_INVALID_SUBMIT = "No pudimos leer el pedido. Recarga la página e intenta de nuevo."
MSG_INVALID_PAYMENT = "No pudimos leer la forma de pago. Recarga la página e intenta de nuevo."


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


OPEN_PEDIDO_URL = f"{bp.url_prefix}/pedidos/open"


def _pedido_url(pedido_id: int | None) -> str:
    return OPEN_PEDIDO_URL if pedido_id is None else f"{bp.url_prefix}/pedidos/{pedido_id}"


def _line_out(line: service.PedidoLine, pedido_id: int | None = None) -> PedidoLineOut:
    computed = {"warnings", "photos"}
    fields = {key: getattr(line.line, key) for key in PedidoLineOut.model_fields if key not in computed}
    return PedidoLineOut(
        **fields, warnings=line.warnings, photos=line_photos_out(line.line, _pedido_url(pedido_id)),
    )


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


def _not_editable() -> Response:
    return error_response(409, "pedido_not_editable", service.MSG_PEDIDO_NOT_EDITABLE)


def _portal_pedido_out(item: service.PortalPedido) -> PortalPedidoOut:
    pedido, state = item.pedido, item.state
    assert pedido.number is not None and pedido.payment_method is not None and pedido.submitted_at is not None
    # The note of an earlier return is stale once the pedido is sent again.
    returned = state.code == service.CUSTOMER_RETURNED
    return PortalPedidoOut(
        id=pedido.id, number=pedido.number, payment_method=pedido.payment_method, submitted_at=pedido.submitted_at,
        returned_at=pedido.returned_at if returned else None, return_note=pedido.return_note if returned else None,
        state=PedidoStateOut(
            code=state.code, label=state.label, order_number=state.order_number,
            received_by_name=state.received_by_name, delivered_at=state.delivered_at,
        ),
    )


def _detail_out(detail: service.PortalPedidoDetail) -> PortalPedidoDetailOut:
    return PortalPedidoDetailOut(
        **dict(_portal_pedido_out(detail)), lines=[_line_out(line, detail.pedido.id) for line in detail.lines],
    )


@bp.get(
    "/cities",
    summary="The cities a pedido line accepts",
    responses={200: PortalCityListOut, 401: ErrorResponse, 403: ErrorResponse},
)
@portal_required
def list_cities(customer_id: int) -> Response:
    return _json(PortalCityListOut(items=list(CITIES)))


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
    delete_stored_files(updated.orphan_files)
    return _json(_line_out(updated.line))


@bp.delete(
    "/pedidos/open/lines/<int:line_id>",
    summary="Delete a line of the user's open pedido",
    responses={204: None, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@portal_required
def delete_line(path: PedidoLinePath, customer_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            orphans = service.delete_line(conn, path.line_id, customer_id=customer_id, user_id=_user_id())
            conn.commit()
    except service.LineNotFoundError:
        return http_error_response(404)
    delete_stored_files(orphans)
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
        submitted_at=pedido.submitted_at, lines=[_line_out(line, pedido.id) for line in sent.lines],
    ))


@bp.get(
    "/pedidos",
    summary="The customer's sent pedidos with their state, filtered by state or plate",
    responses={200: PortalPedidoListOut, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@portal_required
def list_sent_pedidos(query: PortalPedidosQuery, customer_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            items = service.list_sent_pedidos(conn, customer_id=customer_id, status=query.status, plate=query.plate)
    except service.InvalidFilterError as exc:
        return error_response(400, "invalid_filter", str(exc))
    return _json(PortalPedidoListOut(items=[_portal_pedido_out(item) for item in items]))


@bp.get(
    "/pedidos/<int:pedido_id>",
    summary="One sent pedido of the customer with its state and lines",
    responses={200: PortalPedidoDetailOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@portal_required
def get_sent_pedido(path: PedidoPath, customer_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            detail = service.get_sent_pedido(conn, path.pedido_id, customer_id=customer_id, user_id=_user_id())
    except service.PedidoNotFoundError:
        return http_error_response(404)
    return _json(_detail_out(detail))


@bp.patch(
    "/pedidos/<int:pedido_id>",
    summary="Change the payment method of a returned pedido",
    responses={
        200: PortalPedidoDetailOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(PedidoPaymentIn)},
)
@portal_required
def update_returned_pedido(path: PedidoPath, customer_id: int) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_PAYMENT)
    try:
        body = PedidoPaymentIn.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_PAYMENT)
    try:
        with db.get_conn() as conn:
            detail = service.update_returned_payment_method(
                conn, path.pedido_id, body.payment_method, customer_id=customer_id, user_id=_user_id(),
            )
            conn.commit()
    except service.PedidoNotFoundError:
        return http_error_response(404)
    except service.PedidoNotEditableError:
        return _not_editable()
    except service.PedidoValidationError as exc:
        return field_error_response(exc.fields)
    return _json(_detail_out(detail))


@bp.post(
    "/pedidos/<int:pedido_id>/lines",
    summary="Add a line to a returned pedido",
    responses={
        201: PedidoLineOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
        409: ErrorResponse, 429: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(PedidoLineIn)},
)
@portal_required
def add_returned_line(path: PedidoPath, customer_id: int) -> Response:
    line = _line_in()
    if line is None:
        return error_response(400, "invalid_body", MSG_INVALID_LINE)
    try:
        with db.get_conn() as conn:
            added = service.add_returned_line(conn, path.pedido_id, line, customer_id=customer_id, user_id=_user_id())
            conn.commit()
    except service.PedidoNotFoundError:
        return http_error_response(404)
    except service.PedidoNotEditableError:
        return _not_editable()
    except service.PedidoValidationError as exc:
        return field_error_response(exc.fields)
    except service.TooManyLinesError:
        return _too_many_lines()
    return _json(_line_out(added, path.pedido_id), 201)


@bp.patch(
    "/pedidos/<int:pedido_id>/lines/<int:line_id>",
    summary="Replace a line of a returned pedido",
    responses={
        200: PedidoLineOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
        409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body(PedidoLineIn)},
)
@portal_required
def update_returned_line(path: PedidoLineOfPedidoPath, customer_id: int) -> Response:
    line = _line_in()
    if line is None:
        return error_response(400, "invalid_body", MSG_INVALID_LINE)
    try:
        with db.get_conn() as conn:
            updated = service.update_returned_line(
                conn, path.pedido_id, path.line_id, line, customer_id=customer_id, user_id=_user_id(),
            )
            conn.commit()
    except (service.PedidoNotFoundError, service.LineNotFoundError):
        return http_error_response(404)
    except service.PedidoNotEditableError:
        return _not_editable()
    except service.PedidoValidationError as exc:
        return field_error_response(exc.fields)
    delete_stored_files(updated.orphan_files)
    return _json(_line_out(updated.line, path.pedido_id))


@bp.delete(
    "/pedidos/<int:pedido_id>/lines/<int:line_id>",
    summary="Delete a line of a returned pedido",
    responses={204: None, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse, 409: ErrorResponse},
)
@portal_required
def delete_returned_line(path: PedidoLineOfPedidoPath, customer_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            orphans = service.delete_returned_line(
                conn, path.pedido_id, path.line_id, customer_id=customer_id, user_id=_user_id(),
            )
            conn.commit()
    except (service.PedidoNotFoundError, service.LineNotFoundError):
        return http_error_response(404)
    except service.PedidoNotEditableError:
        return _not_editable()
    delete_stored_files(orphans)
    return Response(status=204)


@bp.post(
    "/pedidos/<int:pedido_id>/submit",
    summary="Send a returned pedido to INGSE again, with the same number",
    responses={200: PortalPedidoDetailOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse, 409: ErrorResponse},
)
@portal_required
def resubmit_returned_pedido(path: PedidoPath, customer_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            detail = service.resubmit_returned_pedido(conn, path.pedido_id, customer_id=customer_id, user_id=_user_id())
            conn.commit()
    except service.PedidoNotFoundError:
        return http_error_response(404)
    except service.PedidoNotEditableError:
        return _not_editable()
    except service.EmptyPedidoError:
        return error_response(409, "empty_pedido", service.MSG_EMPTY_PEDIDO)
    return _json(_detail_out(detail))


PHOTO_LABELS = {"front": "tarjeta de propiedad (frente)", "back": "tarjeta de propiedad (respaldo)"}
_PHOTO_GONE = (service.PedidoNotFoundError, service.LineNotFoundError, service.PhotoNotFoundError)
_PHOTO_BODY = _body(PedidoLinePhotoIn, "multipart/form-data")


def _put_photo(pedido_id: int | None, line_id: int, side: str, customer_id: int) -> Response:
    if side not in PHOTO_SIDES:
        return http_error_response(404)
    user_id = _user_id()
    try:
        with db.get_conn() as conn:
            service.check_photo_line(conn, pedido_id, line_id, customer_id=customer_id, user_id=user_id)
        file_name = save_photo(request.files.get("file"), PHOTO_LABELS[side])
        try:
            with db.get_conn() as conn:
                changed = service.save_line_photo(
                    conn, pedido_id, line_id, side, file_name, customer_id=customer_id, user_id=user_id,
                )
                conn.commit()
        except Exception:
            delete_stored_files([file_name])
            raise
    except UploadError as exc:
        return field_error_response({"file": str(exc)})
    except _PHOTO_GONE:
        return http_error_response(404)
    except service.PedidoNotEditableError:
        return _not_editable()
    except service.PhotoOnRangeError:
        return error_response(409, "photo_on_range", service.MSG_PHOTO_ON_RANGE)
    delete_stored_files(changed.orphan_files)
    return _json(_line_out(changed.line, pedido_id))


def _get_photo(pedido_id: int | None, line_id: int, side: str, customer_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            file_name = service.line_photo_file(
                conn, pedido_id, line_id, side, customer_id=customer_id, user_id=_user_id(),
            )
    except _PHOTO_GONE:
        return http_error_response(404)
    return send_stored_file(file_name, None)


def _delete_photo(pedido_id: int | None, line_id: int, side: str, customer_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            removed = service.delete_line_photo(
                conn, pedido_id, line_id, side, customer_id=customer_id, user_id=_user_id(),
            )
            conn.commit()
    except _PHOTO_GONE:
        return http_error_response(404)
    except service.PedidoNotEditableError:
        return _not_editable()
    delete_stored_files(removed)
    return Response(status=204)


@bp.put(
    "/pedidos/open/lines/<int:line_id>/photos/<side>",
    summary="Add or replace one ownership card photo of a line of the user's open pedido",
    responses={
        200: PedidoLineOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
        409: ErrorResponse, 413: ErrorResponse,
    },
    openapi_extensions={"requestBody": _PHOTO_BODY},
)
@portal_required
def put_open_line_photo(path: PedidoLinePhotoPath, customer_id: int) -> Response:
    return _put_photo(None, path.line_id, path.side, customer_id)


@bp.get(
    "/pedidos/open/lines/<int:line_id>/photos/<side>",
    summary="One ownership card photo of a line of the user's open pedido",
    responses={200: PHOTO_FILE_RESPONSE, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@portal_required
def get_open_line_photo(path: PedidoLinePhotoPath, customer_id: int) -> Response:
    return _get_photo(None, path.line_id, path.side, customer_id)


@bp.delete(
    "/pedidos/open/lines/<int:line_id>/photos/<side>",
    summary="Remove one ownership card photo of a line of the user's open pedido",
    responses={204: None, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@portal_required
def delete_open_line_photo(path: PedidoLinePhotoPath, customer_id: int) -> Response:
    return _delete_photo(None, path.line_id, path.side, customer_id)


@bp.put(
    "/pedidos/<int:pedido_id>/lines/<int:line_id>/photos/<side>",
    summary="Add or replace one ownership card photo of a line of a returned pedido",
    responses={
        200: PedidoLineOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
        409: ErrorResponse, 413: ErrorResponse,
    },
    openapi_extensions={"requestBody": _PHOTO_BODY},
)
@portal_required
def put_returned_line_photo(path: PedidoLinePhotoOfPedidoPath, customer_id: int) -> Response:
    return _put_photo(path.pedido_id, path.line_id, path.side, customer_id)


@bp.get(
    "/pedidos/<int:pedido_id>/lines/<int:line_id>/photos/<side>",
    summary="One ownership card photo of a line of a sent pedido",
    responses={200: PHOTO_FILE_RESPONSE, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@portal_required
def get_sent_line_photo(path: PedidoLinePhotoOfPedidoPath, customer_id: int) -> Response:
    return _get_photo(path.pedido_id, path.line_id, path.side, customer_id)


@bp.delete(
    "/pedidos/<int:pedido_id>/lines/<int:line_id>/photos/<side>",
    summary="Remove one ownership card photo of a line of a returned pedido",
    responses={204: None, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse, 409: ErrorResponse},
)
@portal_required
def delete_returned_line_photo(path: PedidoLinePhotoOfPedidoPath, customer_id: int) -> Response:
    return _delete_photo(path.pedido_id, path.line_id, path.side, customer_id)
