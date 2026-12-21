"""/api/order-drafts and /api/plate-lookups -- read-only answers about an
uploaded pedido (PDF or Excel) or an approved declaration.

Routes stay thin: read the file or the body, call app/orders/drafts.py,
return a schema from app/orders/schemas.py. Nothing is written to the
database or to disk. A draft needs orders.capture, a lookup records.view;
both are POSTs, so they must send `X-Requested-With: XMLHttpRequest`
(app/shared/api.py). Every response is `Cache-Control: no-store`.

See docs/WEB.md, "API", "Order draft and plate lookup endpoints".
"""

from __future__ import annotations

from flask import Response, current_app, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import BaseModel

from app.orders import service
from app.orders.customer_pedidos import CustomerPedidoNotFoundError, CustomerPedidoUnusableError
from app.orders.drafts import (
    PrefilledOrder,
    draft_from_customer_pedido,
    draft_from_declaration,
    draft_from_pedido,
    lookup_plates,
)
from app.orders.pdf_extract import ParsedPedido, PdfExtractError
from app.orders.pedido_upload import read_uploaded_pedido
from app.orders.schemas import (
    CustomerPedidoUnusableResponse,
    DeclarationUnusableResponse,
    ExistingOrderOut,
    OrderDraftCustomerOut,
    OrderDraftHeaderOut,
    OrderDraftLineOut,
    OrderDraftNoticeOut,
    OrderDraftOut,
    OrderDraftRequest,
    PedidoUpload,
    PlateLookupList,
    PlateLookupOut,
    PlateOrderOut,
    customer_pedido_unusable,
    declaration_unusable,
)
from app.shared import db
from app.shared.api import ErrorResponse, error_response
from app.shared.auth import permission_required

bp = APIBlueprint("order_drafts_api", __name__, url_prefix="/api", abp_tags=[Tag(name="orders")])

# The request bodies are declared for the contract only: the views read them
# by hand, so every bad one answers invalid_body or invalid_file
# (flask-openapi3's own validation would answer its 422 body).
for _model in (PedidoUpload, OrderDraftRequest):
    bp.components_schemas[_model.__name__] = Schema(**_model.model_json_schema())
_PEDIDO_CONTENT = {"multipart/form-data": {"schema": {"$ref": "#/components/schemas/PedidoUpload"}}}
_DRAFT_BODY = {
    "required": True,
    "content": {
        **_PEDIDO_CONTENT,
        "application/json": {"schema": {"$ref": "#/components/schemas/OrderDraftRequest"}},
    },
}
_LOOKUP_BODY = {"required": True, "content": _PEDIDO_CONTENT}
for _conflict in (DeclarationUnusableResponse, CustomerPedidoUnusableResponse):
    _schema = _conflict.model_json_schema(ref_template="#/components/schemas/{model}")
    for _name, _definition in _schema.pop("$defs", {}).items():
        bp.components_schemas[_name] = Schema(**_definition)
    bp.components_schemas[_conflict.__name__] = Schema(**_schema)
_DRAFT_CONFLICT = {
    "description": "declaration_unusable or customer_pedido_unusable",
    "content": {"application/json": {"schema": {"oneOf": [
        {"$ref": f"#/components/schemas/{name}"}
        for name in ("DeclarationUnusableResponse", "CustomerPedidoUnusableResponse")
    ]}}},
}

DRAFT_PERMISSION = "orders.capture"
LOOKUP_PERMISSION = "records.view"
MSG_INVALID_BODY = "No pudimos leer la solicitud. Recarga la página e intenta de nuevo."
MSG_FILE_REQUIRED = "Elige un archivo (PDF o Excel) para subir."
MSG_DECLARATION_NOT_FOUND = "No encontramos esa declaración. Búscala en la lista de declaraciones e intenta de nuevo."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _json(body: BaseModel, status: int = 200) -> Response:
    # mode="json" writes the dates as ISO 8601.
    response = jsonify(body.model_dump(mode="json"))
    response.status_code = status
    return response


def _uploaded_pedido() -> ParsedPedido:
    """The pedido of the multipart `file`, recognised by its content only;
    PdfExtractError when it is missing or unreadable."""
    upload = request.files.get("file")
    if upload is None:
        raise PdfExtractError(MSG_FILE_REQUIRED)
    return read_uploaded_pedido(upload.read(), current_app.logger)


def _draft_out(draft: PrefilledOrder) -> OrderDraftOut:
    return OrderDraftOut(
        header=OrderDraftHeaderOut(**vars(draft.header)),
        customer_id=draft.customer_id,
        customer=OrderDraftCustomerOut(**vars(draft.customer)),
        lines=[
            OrderDraftLineOut(**{**vars(line), "unit_price": service.pesos(line.unit_price)})
            for line in draft.lines
        ],
        notices=[OrderDraftNoticeOut(**vars(notice)) for notice in draft.notices],
        existing_orders=[
            ExistingOrderOut(id=o.id, order_number=o.order_number, order_date=o.order_date, customer=o.requested_by)
            for o in draft.existing_orders
        ],
        declaration_id=draft.declaration_id,
        exempt_plates=draft.exempt_plates,
        customer_pedido_id=draft.customer_pedido_id,
    )


def _is_id(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _draft_source_ids(data: object) -> tuple[int | None, int | None] | None:
    if not isinstance(data, dict):
        return None
    declaration_id, customer_pedido_id = data.get("declaration_id"), data.get("customer_pedido_id")
    given = [value for value in (declaration_id, customer_pedido_id) if value is not None]
    if len(given) != 1 or not _is_id(given[0]):
        return None
    return declaration_id, customer_pedido_id


def _customer_pedido_draft(customer_pedido_id: int) -> Response:
    try:
        with db.get_conn() as conn:
            return _json(_draft_out(draft_from_customer_pedido(conn, customer_pedido_id)))
    except CustomerPedidoNotFoundError as exc:
        return error_response(404, "not_found", exc.message)
    except CustomerPedidoUnusableError as exc:
        return _json(customer_pedido_unusable(exc.message, exc.attended_order), 409)


@bp.post(
    "/order-drafts",
    summary="Draft an order from an uploaded pedido, an approved declaration or a customer pedido, saving nothing",
    responses={
        200: OrderDraftOut, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
        409: _DRAFT_CONFLICT, 413: ErrorResponse,
    },
    openapi_extensions={"requestBody": _DRAFT_BODY},
)
@permission_required(DRAFT_PERMISSION)
def create_order_draft() -> Response:
    if request.mimetype == "multipart/form-data":
        try:
            pedido = _uploaded_pedido()
        except PdfExtractError as exc:
            return error_response(400, "invalid_file", str(exc))
        with db.get_conn() as conn:
            return _json(_draft_out(draft_from_pedido(conn, pedido)))

    data = request.get_json(silent=True)
    source_ids = _draft_source_ids(data)
    if source_ids is None:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    declaration_id, customer_pedido_id = source_ids
    if customer_pedido_id is not None:
        return _customer_pedido_draft(customer_pedido_id)
    assert declaration_id is not None
    try:
        with db.get_conn() as conn:
            return _json(_draft_out(draft_from_declaration(conn, declaration_id)))
    except service.DeclarationNotFoundError:
        return error_response(404, "not_found", MSG_DECLARATION_NOT_FOUND)
    except service.DeclarationUnusableError as exc:
        return _json(declaration_unusable(exc.message, exc.attended_order), 409)


@bp.post(
    "/plate-lookups",
    summary="The orders that already hold each plate of an uploaded pedido",
    responses={
        200: PlateLookupList, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 413: ErrorResponse,
    },
    openapi_extensions={"requestBody": _LOOKUP_BODY},
)
@permission_required(LOOKUP_PERMISSION)
def create_plate_lookup() -> Response:
    try:
        pedido = _uploaded_pedido()
    except PdfExtractError as exc:
        return error_response(400, "invalid_file", str(exc))
    with db.get_conn() as conn:
        lookups = lookup_plates(conn, pedido)
    return _json(PlateLookupList(items=[
        PlateLookupOut(plate_number=lookup.plate_number, orders=[
            PlateOrderOut(
                id=o["order_id"], order_number=o["order_number"], order_date=o["order_date"],
                customer=o["requested_by"], production_status=o["production_status"],
            )
            for o in lookup.orders
        ])
        for lookup in lookups
    ]))
