"""/api/orders -- the JSON orders API: the filtered list, one order's detail,
the list's Excel export, and the creation, edit and deletion of an order.

Routes stay thin: read the query or body, call app/orders/service.py (the
filters, the totals in whole pesos, the workbook, create_order, the save
flow, update_order and delete_order),
return a schema from
app/orders/schemas.py. Reading needs records.view; the point of sale's
orders.capture alone may only call the list with an exact `plate_number` or
`order_number` lookup (the point of sale's duplicate warnings), read the city
suggestions, create orders and edit them. Deleting needs records.delete.
Production and declarations data come through those domains' services. Every
response is `Cache-Control: no-store`. The POST, PUT and
DELETE must send `X-Requested-With: XMLHttpRequest` (app/shared/api.py).

See docs/WEB.md, "API", "Orders endpoints".
"""

from __future__ import annotations

import io
from datetime import date

from flask import Response, current_app, jsonify, request, send_file
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import BaseModel, ValidationError

from app.customers import repository as customers_repository
from app.orders import service
from app.orders.customer_pedidos import CustomerPedidoNotFoundError, CustomerPedidoUnusableError
from app.orders.schemas import (
    CityList,
    CustomerDocumentExistsDetail,
    CustomerDocumentExistsResponse,
    CustomerPedidoUnusableResponse,
    DeclarationUnusableResponse,
    DuplicatePlateOut,
    DuplicatePlatesDetail,
    DuplicatePlatesResponse,
    ExistingOrderOut,
    MatchedPlateOut,
    OrderBillingOut,
    OrderCompanyList,
    OrderCompanyOut,
    OrderCreate,
    OrderCustomerOut,
    OrderDeclarationOut,
    OrderExportQuery,
    OrderList,
    OrderNumberExistsDetail,
    OrderNumberExistsResponse,
    OrderOut,
    OrderPath,
    OrderPlateOut,
    OrderQuery,
    OrderSettings,
    OrderSummaryOut,
    OrderUpdate,
    SameDocumentCustomerOut,
    customer_pedido_unusable,
    declaration_unusable,
)
from app.production.schemas import ProductionDeliveryOut, ProductionEventOut
from app.shared import db
from app.shared.api import (
    ErrorResponse,
    FieldErrorResponse,
    error_response,
    field_error_response,
    http_error_response,
)
from app.shared.auth import permission_required, signed_in_user

bp = APIBlueprint("orders_api", __name__, url_prefix="/api/orders", abp_tags=[Tag(name="orders")])

# The request bodies and the create's 409 bodies are declared for the contract
# only: the views validate the body by hand, so every bad body answers invalid_body
# (flask-openapi3's own validation would answer its 422 body). Their nested
# models are registered beside them.
for _model in (
    OrderCreate, OrderUpdate, OrderNumberExistsResponse, DuplicatePlatesResponse, DeclarationUnusableResponse,
    CustomerPedidoUnusableResponse, CustomerDocumentExistsResponse,
):
    _schema = _model.model_json_schema(ref_template="#/components/schemas/{model}")
    for _name, _definition in _schema.pop("$defs", {}).items():
        bp.components_schemas[_name] = Schema(**_definition)
    bp.components_schemas[_model.__name__] = Schema(**_schema)


def _body(name: str) -> dict:
    return {"required": True, "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{name}"}}}}


_CREATE_CONFLICT = {
    "description": (
        "order_number_exists, order_number_not_configured, duplicate_plates, customer_document_exists, "
        "declaration_unusable, customer_pedido_unusable or order_delivered"
    ),
    "content": {"application/json": {"schema": {"oneOf": [
        {"$ref": f"#/components/schemas/{name}"}
        for name in (
            "OrderNumberExistsResponse", "DuplicatePlatesResponse", "DeclarationUnusableResponse",
            "CustomerPedidoUnusableResponse", "CustomerDocumentExistsResponse", "ErrorResponse",
        )
    ]}}},
}

READ_PERMISSION = "records.view"
CAPTURE_PERMISSION = "orders.capture"
DELETE_PERMISSION = "records.delete"
MSG_INVALID_BODY = "No pudimos leer los datos del pedido. Recarga la página e intenta de nuevo."
XLSX_MIMETYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
_XLSX_FILE = {
    "description": "The orders as an Excel workbook",
    "content": {XLSX_MIMETYPE: {"schema": {"type": "string", "format": "binary"}}},
}
# The order-level point-of-sale fields of the detail, read from order_detail's dict.
_HEADER_FIELDS = (
    "id", "order_number", "order_date", "requested_by", "receipt_type", "receipt_number", "payment_method",
    "tracking_number", "client_order_number", "delivery_date", "payment_date", "dispatched_by",
    "received_by", "notes",
)
_CUSTOMER_FIELDS = (
    "name", "type", "document_type", "document_number", "document_relation", "phone", "email", "address",
    "neighborhood", "municipality",
)


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _json(body: BaseModel, status: int = 200) -> Response:
    # mode="json" writes the dates as ISO 8601.
    response = jsonify(body.model_dump(mode="json"))
    response.status_code = status
    return response


def _blank(value: str | None) -> bool:
    return value is None or not value.strip()


@bp.get(
    "",
    summary="Orders filtered by date, customer, payment method, production status, search or exact lookup",
    responses={200: OrderList, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(READ_PERMISSION, CAPTURE_PERMISSION)
def list_orders(query: OrderQuery) -> Response:
    # orders.capture alone only looks an order up exactly (the point of sale's warnings).
    if READ_PERMISSION not in signed_in_user().perms and _blank(query.plate_number) and _blank(query.order_number):
        return http_error_response(403)
    try:
        with db.get_conn() as conn:
            items = service.search_orders(
                conn, date_from=query.date_from, date_to=query.date_to, customer=query.customer,
                payment_method=query.payment_method, production_status=query.production_status, q=query.q,
                plate_number=query.plate_number, order_number=query.order_number, limit=query.limit,
                company_id=query.company_id,
            )
    except service.InvalidFilterError as exc:
        return error_response(400, "invalid_filter", str(exc))
    return _json(OrderList(items=[
        OrderSummaryOut(
            id=item.id, order_number=item.order_number, order_date=item.order_date, customer=item.customer,
            company=item.company, cities=item.cities, plate_count=item.plate_count, total=item.total,
            payment_method=item.payment_method, production_status=item.production_status,
            is_possible_duplicate=item.is_possible_duplicate,
            matched_plates=[
                MatchedPlateOut(
                    id=p.id, plate_number=p.plate_number, plate_type=p.plate_type, quantity=p.quantity, city=p.city,
                )
                for p in item.matched_plates
            ],
        )
        for item in items
    ]))


@bp.get(
    "/export.xlsx",
    summary="The filtered orders as an Excel workbook",
    responses={200: _XLSX_FILE, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(READ_PERMISSION)
def export_orders(query: OrderExportQuery) -> Response:
    try:
        with db.get_conn() as conn:
            export = service.export_orders(
                conn, date_from=query.date_from, date_to=query.date_to, customer=query.customer,
                payment_method=query.payment_method, production_status=query.production_status, q=query.q,
                plate_number=query.plate_number, order_number=query.order_number, company_id=query.company_id,
            )
    except service.InvalidFilterError as exc:
        return error_response(400, "invalid_filter", str(exc))
    return send_file(io.BytesIO(export.content), mimetype=XLSX_MIMETYPE, as_attachment=True, download_name=export.filename)


@bp.get(
    "/cities",
    summary="The cities of the saved plates, most used first (the point of sale's suggestions)",
    responses={200: CityList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(CAPTURE_PERMISSION)
def list_cities() -> Response:
    with db.get_conn() as conn:
        items = service.order_cities(conn)
    return _json(CityList(items=items))


@bp.get(
    "/settings",
    summary="Whether the API assigns the number of a new order when it is saved",
    responses={200: OrderSettings, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(CAPTURE_PERMISSION)
def get_settings() -> Response:
    return _json(OrderSettings(assigns_order_number=service.assigns_order_number()))


@bp.get(
    "/companies",
    summary="The companies other customers belong to (the orders filter)",
    responses={200: OrderCompanyList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(READ_PERMISSION)
def list_companies() -> Response:
    with db.get_conn() as conn:
        companies = customers_repository.list_parents(conn)
    return _json(OrderCompanyList(items=[OrderCompanyOut(id=c.id, name=c.name) for c in companies]))


@bp.get(
    "/<int:order_id>",
    summary="One order with its customer, plates, total, production status and declarations",
    responses={200: OrderOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(READ_PERMISSION)
def get_order(path: OrderPath) -> Response:
    with db.get_conn() as conn:
        detail = service.get_order_detail(conn, path.order_id)
    if detail is None:
        return http_error_response(404)
    return _json(_order_out(detail))


def _company_out(company: customers_repository.CustomerRef | None) -> OrderCompanyOut | None:
    return None if company is None else OrderCompanyOut(id=company.id, name=company.name)


def _order_out(detail: service.OrderDetail) -> OrderOut:
    """The OrderOut of one order (GET /api/orders/<id> and the 201 of the POST)."""
    order = detail.order
    customer = None
    if order["customer_id"] is not None:
        customer = OrderCustomerOut(
            id=order["customer_id"], **{name: order[f"customer_{name}"] for name in _CUSTOMER_FIELDS},
            company=_company_out(detail.company),
            billing=OrderBillingOut.model_validate(detail.billing, from_attributes=True),
        )
    plates = [OrderPlateOut(**{**plate, "unit_price": service.pesos(plate["unit_price"])}) for plate in detail.plates]
    return OrderOut(
        **{name: order[name] for name in _HEADER_FIELDS},
        is_voided=any(plate.is_voided for plate in plates),
        customer=customer,
        plates=plates,
        plate_count=detail.summary.plate_count,
        total=service.pesos(detail.summary.total) or 0,
        production_status=detail.summary.production_status,
        events=[ProductionEventOut.model_validate(event, from_attributes=True) for event in detail.events],
        delivery=None if detail.delivery is None else ProductionDeliveryOut.model_validate(
            detail.delivery, from_attributes=True,
        ),
        declarations=[OrderDeclarationOut(id=d.id, status=d.status) for d in detail.declarations],
    )


def _draft_text(value: str | int | date | None) -> str | None:
    """A body value as the text the service reads (dates as YYYY-MM-DD)."""
    if value is None:
        return None
    return value.isoformat() if isinstance(value, date) else str(value)


def _draft(body: OrderCreate) -> service.OrderDraft:
    return service.OrderDraft(
        **{name: _draft_text(getattr(body, name)) for name in service.DRAFT_HEADER_FIELDS},
        customer=service.DraftCustomer(**body.customer.model_dump()),
        lines=[
            service.DraftLine(**{name: _draft_text(value) for name, value in line.model_dump().items()})
            for line in body.lines
        ],
    )


def _existing(order_id: int, order_number: str, order_date: date, requested_by: str) -> ExistingOrderOut:
    return ExistingOrderOut(id=order_id, order_number=order_number, order_date=order_date, customer=requested_by)


@bp.post(
    "",
    summary="Create an order from the point of sale with its plates and customer",
    responses={
        201: OrderOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 409: _CREATE_CONFLICT,
    },
    openapi_extensions={"requestBody": _body("OrderCreate")},
)
@permission_required(CAPTURE_PERMISSION)
def create_order() -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = OrderCreate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    user = signed_in_user()
    try:
        with db.get_conn() as conn:
            created = service.create_order(
                conn, _draft(body), created_by=user.user_id, declaration_id=body.declaration_id,
                confirm_order_duplicate=body.confirm_order_duplicate, confirm_duplicate=body.confirm_duplicate,
                replace=body.replace, customer_pedido_id=body.customer_pedido_id,
                confirm_new_customer=body.confirm_new_customer,
            )
            detail = service.get_order_detail(conn, created.order_id)
            conn.commit()
    except service.DeclarationNotFoundError as exc:
        return field_error_response({"declaration_id": exc.message})
    except service.DeclarationUnusableError as exc:
        return _json(declaration_unusable(exc.message, exc.attended_order), 409)
    except CustomerPedidoNotFoundError as exc:
        return field_error_response({"customer_pedido_id": exc.message})
    except CustomerPedidoUnusableError as exc:
        return _json(customer_pedido_unusable(exc.message, exc.attended_order), 409)
    except service.OrderValidationError as exc:
        return field_error_response(exc.fields)
    except service.CustomerDocumentExistsError as exc:
        return _json(CustomerDocumentExistsResponse(error=CustomerDocumentExistsDetail(
            code="customer_document_exists", message=exc.message,
            customers=[
                SameDocumentCustomerOut(id=c.id, name=c.name, company=_company_out(c.company)) for c in exc.customers
            ],
        )), 409)
    except service.OrderNumberNotConfiguredError as exc:
        return error_response(409, "order_number_not_configured", exc.message)
    except service.OrderNumberExistsError as exc:
        return _json(OrderNumberExistsResponse(error=OrderNumberExistsDetail(
            code="order_number_exists", message=exc.message,
            orders=[_existing(o.id, o.order_number, o.order_date, o.requested_by) for o in exc.orders],
        )), 409)
    except service.DuplicatePlatesError as exc:
        return _json(DuplicatePlatesResponse(error=DuplicatePlatesDetail(
            code="duplicate_plates", message=exc.message,
            plates=[
                DuplicatePlateOut(plate_number=plate_number, orders=[
                    _existing(o["order_id"], o["order_number"], o["order_date"], o["requested_by"]) for o in orders
                ])
                for plate_number, orders in exc.plates.items()
            ],
        )), 409)
    except service.OrderDeliveredError as exc:
        return error_response(409, "order_delivered", str(exc))
    service.log_created_order(current_app.logger, user.username, created)
    assert detail is not None
    return _json(_order_out(detail), 201)


def _edit(body: OrderUpdate) -> service.OrderEdit:
    return service.OrderEdit(
        **{name: _draft_text(getattr(body, name)) for name in service.DRAFT_HEADER_FIELDS},
        is_voided=body.is_voided,
        lines=[
            service.OrderEditLine(
                id=line.id, is_plate_annulled=line.is_plate_annulled,
                **{
                    name: _draft_text(value)
                    for name, value in line.model_dump(exclude={"id", "is_plate_annulled"}).items()
                },
            )
            for line in body.lines
        ],
    )


@bp.put(
    "/<int:order_id>",
    summary="Save a whole edited order: its header and every plate",
    responses={
        200: OrderOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
    },
    openapi_extensions={"requestBody": _body("OrderUpdate")},
)
@permission_required(CAPTURE_PERMISSION)
def update_order(path: OrderPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = OrderUpdate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    try:
        with db.get_conn() as conn:
            updated = service.update_order(conn, path.order_id, _edit(body))
            detail = service.get_order_detail(conn, path.order_id)
            conn.commit()
    except service.OrderNotFoundError:
        return http_error_response(404)
    except service.OrderValidationError as exc:
        return field_error_response(exc.fields)
    service.log_updated_order(current_app.logger, signed_in_user().username, updated)
    assert detail is not None
    return _json(_order_out(detail))


@bp.delete(
    "/<int:order_id>",
    summary="Delete an order that was never delivered with a signature",
    description=(
        "Deletes the order with its plates and its production history. A linked declaration is kept and "
        "unlinked from the order. An order with a signed delivery, active or voided, is refused with 409 "
        "order_delivered."
    ),
    responses={204: None, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse, 409: ErrorResponse},
)
@permission_required(DELETE_PERMISSION)
def delete_order(path: OrderPath) -> Response:
    try:
        with db.get_conn() as conn:
            service.delete_order(conn, path.order_id, deleted_by=signed_in_user().user_id)
            conn.commit()
    except service.OrderNotFoundError:
        return http_error_response(404)
    except service.OrderDeliveredError as exc:
        return error_response(409, "order_delivered", str(exc))
    return Response(status=204)
