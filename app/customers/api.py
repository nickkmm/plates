"""/api/customers -- the JSON customers API: search, detail, partial update
and ownership cards.

Routes stay thin: read the input, call app/customers/service.py (the
customer rules the order save also uses), return a schema from
app/customers/schemas.py. Reading needs customers.manage (admin) or
orders.capture (point of sale, which picks the customer of an order);
editing needs customers.manage. Every response is `Cache-Control: no-store`.

The PATCH must send `X-Requested-With: XMLHttpRequest`, the API's CSRF
defence (app/shared/api.py). See
docs/WEB.md, "API", "Domain API pattern".
"""

from __future__ import annotations

from dataclasses import asdict

from flask import Response, jsonify, request
from flask_openapi3 import APIBlueprint, Schema, Tag
from pydantic import ValidationError

from app.customers import merge, repository, service
from app.customers.schemas import (
    CustomerBillingOut,
    CustomerList,
    CustomerMerge,
    CustomerOut,
    CustomerPath,
    CustomerQuery,
    CustomerRefOut,
    CustomerSummary,
    CustomerUpdate,
    MunicipalityList,
    OwnershipCardList,
    OwnershipCardOut,
)
from app.shared import db
from app.shared.api import (
    ErrorResponse,
    FieldErrorResponse,
    error_response,
    field_error_response,
    http_error_response,
)
from app.shared.auth import permission_required, signed_in_user
from app.shared.cities import MUNICIPALITY_CHOICES

bp = APIBlueprint("customers_api", __name__, url_prefix="/api/customers", abp_tags=[Tag(name="customers")])

# The update body is declared for the contract only: the view validates it by
# hand, so every bad body answers invalid_body (flask-openapi3's own
# validation would answer its 422 body).
bp.components_schemas["CustomerUpdate"] = Schema(**CustomerUpdate.model_json_schema())
_UPDATE_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/CustomerUpdate"}}},
}

bp.components_schemas["CustomerMerge"] = Schema(**CustomerMerge.model_json_schema())
_MERGE_BODY = {
    "required": True,
    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/CustomerMerge"}}},
}

READ_PERMISSIONS = ("customers.manage", "orders.capture")
WRITE_PERMISSION = "customers.manage"

MSG_INVALID_FILTER = "El tipo de cliente del filtro no es válido. Elige uno de la lista."
MSG_INVALID_BODY = "No pudimos leer los datos del cliente. Recarga la página e intenta de nuevo."


@bp.after_request
def _no_store(response: Response) -> Response:
    response.headers["Cache-Control"] = "no-store"
    return response


def _parent_out(record: repository.CustomerRecord) -> CustomerRefOut | None:
    parent = service.parent_of(record)
    return CustomerRefOut(**asdict(parent)) if parent else None


def _customer_out(detail: service.CustomerDetail) -> Response:
    return jsonify(CustomerOut(
        **asdict(detail.customer), parent=_parent_out(detail.customer),
        members=[CustomerRefOut(**asdict(member)) for member in detail.members],
        billing=CustomerBillingOut.model_validate(detail.billing, from_attributes=True),
    ).model_dump())


@bp.get(
    "",
    summary="Search customers by name or document number",
    responses={200: CustomerList, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(*READ_PERMISSIONS)
def list_customers(query: CustomerQuery) -> Response:
    try:
        with db.get_conn() as conn:
            rows = service.search_customers(conn, query.q, query.type)
    except service.InvalidFilterError:
        return error_response(400, "invalid_filter", MSG_INVALID_FILTER)
    items = [CustomerSummary(**asdict(c), parent=_parent_out(c)) for c in rows]
    return jsonify(CustomerList(items=items).model_dump())


@bp.get(
    "/municipalities",
    summary="The municipalities a customer can have",
    responses={200: MunicipalityList, 401: ErrorResponse, 403: ErrorResponse},
)
@permission_required(*READ_PERMISSIONS)
def list_municipalities() -> Response:
    return jsonify(MunicipalityList(items=list(MUNICIPALITY_CHOICES)).model_dump())


@bp.get(
    "/<int:customer_id>",
    summary="One customer",
    responses={200: CustomerOut, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(*READ_PERMISSIONS)
def get_customer(path: CustomerPath) -> Response:
    with db.get_conn() as conn:
        customer = service.customer_detail(conn, path.customer_id)
    if customer is None:
        return http_error_response(404)
    return _customer_out(customer)


@bp.patch(
    "/<int:customer_id>",
    summary="Change some of a customer's fields",
    responses={
        200: CustomerOut, 400: FieldErrorResponse, 401: ErrorResponse, 403: ErrorResponse,
        404: ErrorResponse, 409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _UPDATE_BODY},
)
@permission_required(WRITE_PERMISSION)
def update_customer(path: CustomerPath) -> Response:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        body = CustomerUpdate.model_validate(data)
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)

    try:
        with db.get_conn() as conn:
            changes = body.model_dump(exclude_unset=True)
            parent_customer_id = changes.pop("parent_customer_id", ...)
            service.update_customer(conn, path.customer_id, changes, parent_customer_id=parent_customer_id)
            conn.commit()
            customer = service.customer_detail(conn, path.customer_id)
    except service.CustomerNotFoundError:
        return http_error_response(404)
    except service.CustomerValidationError as exc:
        return field_error_response(exc.fields)
    except service.CustomerNameExistsError as exc:
        return error_response(409, "customer_name_exists", exc.message)
    if customer is None:
        return http_error_response(404)
    return _customer_out(customer)


@bp.post(
    "/<int:customer_id>/merge",
    summary="Merge another customer into this one",
    description=(
        "Moves the orders, ownership cards, declarations, members and old names of merged_customer_id to this "
        "customer, fills this one's empty fields with the other's and deletes the other, whose name keeps "
        "leading here. A customer with portal users can only be the one that stays."
    ),
    responses={
        200: CustomerOut, 400: ErrorResponse, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse,
        409: ErrorResponse,
    },
    openapi_extensions={"requestBody": _MERGE_BODY},
)
@permission_required(WRITE_PERMISSION)
def merge_customer(path: CustomerPath) -> Response:
    try:
        body = CustomerMerge.model_validate(request.get_json(silent=True))
    except ValidationError:
        return error_response(400, "invalid_body", MSG_INVALID_BODY)
    try:
        with db.get_conn() as conn:
            merge.merge_customers(
                conn, kept_id=path.customer_id, merged_id=body.merged_customer_id, user_id=signed_in_user().user_id,
            )
            conn.commit()
            customer = service.customer_detail(conn, path.customer_id)
    except service.CustomerNotFoundError:
        return http_error_response(404)
    except merge.CustomerMergeRefusedError as exc:
        return error_response(409, "customer_merge_refused", str(exc))
    assert customer is not None
    return _customer_out(customer)


@bp.get(
    "/<int:customer_id>/ownership-cards",
    summary="A customer's ownership cards",
    responses={200: OwnershipCardList, 401: ErrorResponse, 403: ErrorResponse, 404: ErrorResponse},
)
@permission_required(*READ_PERMISSIONS)
def list_ownership_cards(path: CustomerPath) -> Response:
    with db.get_conn() as conn:
        customer = repository.get_customer(conn, path.customer_id)
        cards = repository.list_ownership_cards_for_customer(conn, path.customer_id) if customer else []
    if customer is None:
        return http_error_response(404)
    fields = OwnershipCardOut.model_fields
    items = [OwnershipCardOut(**{key: getattr(card, key) for key in fields}) for card in cards]
    return jsonify(OwnershipCardList(items=items).model_dump())
