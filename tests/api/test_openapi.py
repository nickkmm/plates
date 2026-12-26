"""The committed OpenAPI contract (openapi.json, app/openapi_export.py) and the
Swagger UI switch. No database needed."""

from __future__ import annotations

import json
import shutil

from app import openapi_export

EXPECTED_OPERATIONS = {
    "/api/auth/login": {"post"},
    "/api/auth/logout": {"post"},
    "/api/auth/me": {"get"},
    "/api/auth/me/password": {"put"},
    "/api/auth/refresh": {"post"},
    "/api/cash-summary": {"get"},
    "/api/cash-summary/pdf": {"get"},
    "/api/dashboard": {"get"},
    "/api/customers": {"get"},
    "/api/customers/municipalities": {"get"},
    "/api/customers/{customer_id}": {"get", "patch"},
    "/api/customers/{customer_id}/merge": {"post"},
    "/api/customers/{customer_id}/ownership-cards": {"get"},
    "/api/customers/{customer_id}/users": {"get", "post"},
    "/api/customers/{customer_id}/users/{user_id}": {"patch"},
    "/api/customers/{customer_id}/users/{user_id}/invitation": {"post"},
    "/api/customers/{customer_id}/invitations": {"post"},
    "/api/auth/password": {"post"},
    "/api/auth/password-reset": {"post"},
    "/api/declarations": {"get"},
    "/api/declarations/{declaration_id}": {"get", "patch"},
    "/api/declarations/{declaration_id}/files/{kind}": {"get"},
    "/api/declarations/{declaration_id}/cards/{card_id}/photos/{side}": {"get"},
    "/api/declarations/{declaration_id}/pdf": {"get"},
    "/api/declarations/{declaration_id}/photos.zip": {"get"},
    "/api/public/declaration-form": {"get"},
    "/api/public/declarations": {"post"},
    "/api/inventory": {"get"},
    "/api/orders": {"get", "post"},
    "/api/orders/{order_id}": {"get", "put", "delete"},
    "/api/orders/cities": {"get"},
    "/api/orders/settings": {"get"},
    "/api/orders/companies": {"get"},
    "/api/orders/export.xlsx": {"get"},
    "/api/order-drafts": {"post"},
    "/api/customer-pedidos": {"get"},
    "/api/customer-pedidos/{pedido_id}": {"get", "patch"},
    "/api/customer-pedidos/{pedido_id}/lines/{line_id}/photos/{side}": {"get"},
    "/api/plate-lookups": {"post"},
    "/api/plates": {"get"},
    "/api/plates/{plate_id}": {"patch", "delete"},
    "/api/review-cases": {"get"},
    "/api/review-cases/cities": {"get"},
    "/api/review-cases/decision": {"put"},
    "/api/review-cases/correction": {"post"},
    "/api/portal/cities": {"get"},
    "/api/portal/pedidos/open": {"get"},
    "/api/portal/pedidos/open/lines": {"post"},
    "/api/portal/pedidos/open/lines/{line_id}": {"patch", "delete"},
    "/api/portal/pedidos/open/lines/{line_id}/photos/{side}": {"get", "put", "delete"},
    "/api/portal/pedidos/open/import": {"post"},
    "/api/portal/pedidos/open/submit": {"post"},
    "/api/portal/pedidos": {"get"},
    "/api/portal/pedidos/{pedido_id}": {"get", "patch"},
    "/api/portal/pedidos/{pedido_id}/lines": {"post"},
    "/api/portal/pedidos/{pedido_id}/lines/{line_id}": {"patch", "delete"},
    "/api/portal/pedidos/{pedido_id}/lines/{line_id}/photos/{side}": {"get", "put", "delete"},
    "/api/portal/pedidos/{pedido_id}/submit": {"post"},
    "/api/blank-preparations": {"post"},
    "/api/production-orders": {"get"},
    "/api/production-orders/{order_id}": {"get"},
    "/api/production-orders/{order_id}/events": {"post"},
    "/api/production-orders/{order_id}/delivery": {"post"},
    "/api/production-orders/{order_id}/delivery/signature": {"get"},
    "/api/plate-type-prices": {"get"},
    "/api/plate-type-prices/{plate_type}": {"put"},
    "/api/users": {"get", "post"},
    "/api/users/{user_id}": {"get", "patch"},
    "/api/users/{user_id}/password": {"put"},
    "/api/roles": {"get", "post"},
    "/api/roles/{name}": {"get", "patch", "delete"},
    "/api/permissions": {"get"},
}
ERROR_REF = "#/components/schemas/ErrorResponse"
FIELD_ERROR_REF = "#/components/schemas/FieldErrorResponse"
# The 4xx documented with FieldErrorResponse: (path, method, status).
FIELD_ERROR_RESPONSES = {
    ("/api/auth/me/password", "put", "400"),
    ("/api/auth/password", "post", "400"),
    ("/api/auth/password-reset", "post", "400"),
    ("/api/customers/{customer_id}/invitations", "post", "400"),
    ("/api/customers/{customer_id}", "patch", "400"),
    ("/api/customers/{customer_id}/users", "post", "400"),
    ("/api/declarations/{declaration_id}", "patch", "400"),
    ("/api/public/declarations", "post", "400"),
    ("/api/plate-type-prices/{plate_type}", "put", "400"),
    ("/api/blank-preparations", "post", "400"),
    ("/api/users", "post", "400"),
    ("/api/users/{user_id}", "patch", "400"),
    ("/api/users/{user_id}/password", "put", "400"),
    ("/api/roles", "post", "400"),
    ("/api/roles/{name}", "patch", "400"),
    ("/api/production-orders/{order_id}/delivery", "post", "400"),
    ("/api/orders", "post", "400"),
    ("/api/orders/{order_id}", "put", "400"),
    ("/api/plates/{plate_id}", "patch", "400"),
    ("/api/review-cases/correction", "post", "400"),
    ("/api/portal/pedidos/open/lines", "post", "400"),
    ("/api/portal/pedidos/open/lines/{line_id}", "patch", "400"),
    ("/api/portal/pedidos/open/lines/{line_id}/photos/{side}", "put", "400"),
    ("/api/portal/pedidos/{pedido_id}/lines/{line_id}/photos/{side}", "put", "400"),
    ("/api/portal/pedidos/open/import", "post", "400"),
    ("/api/portal/pedidos/open/submit", "post", "400"),
    ("/api/portal/pedidos/{pedido_id}", "patch", "400"),
    ("/api/portal/pedidos/{pedido_id}/lines", "post", "400"),
    ("/api/portal/pedidos/{pedido_id}/lines/{line_id}", "patch", "400"),
    ("/api/customer-pedidos/{pedido_id}", "patch", "400"),
}
STATUS_CONFLICT_REF = "#/components/schemas/StatusConflictResponse"
# The 4xx documented with StatusConflictResponse: (path, method, status).
STATUS_CONFLICT_RESPONSES = {
    ("/api/production-orders/{order_id}/events", "post", "409"),
    ("/api/production-orders/{order_id}/delivery", "post", "409"),
}
# POST /api/orders documents its 409 as one of its conflict bodies.
CREATE_ORDER_CONFLICT = {"oneOf": [
    {"$ref": f"#/components/schemas/{name}"}
    for name in (
        "OrderNumberExistsResponse", "DuplicatePlatesResponse", "DeclarationUnusableResponse",
        "CustomerPedidoUnusableResponse", "CustomerDocumentExistsResponse", "ErrorResponse",
    )
]}
DRAFT_CONFLICT = {"oneOf": [
    {"$ref": f"#/components/schemas/{name}"}
    for name in ("DeclarationUnusableResponse", "CustomerPedidoUnusableResponse")
]}
UPDATE_DECLARATION_CONFLICT = {"oneOf": [
    {"$ref": f"#/components/schemas/{name}"} for name in ("RepeatedDocumentResponse", "ErrorResponse")
]}


def _contract() -> dict:
    return json.loads(openapi_export.generate())


def test_committed_contract_is_current():
    assert openapi_export.check() == 0, "openapi.json is stale: run python -m app.openapi_export"


def test_check_fails_on_a_changed_contract(tmp_path, capsys):
    copy = tmp_path / "openapi.json"
    shutil.copyfile(openapi_export.CONTRACT_PATH, copy)
    assert openapi_export.check(copy) == 0
    copy.write_bytes(copy.read_bytes().replace(b'"plates API"', b'"other API"'))
    assert openapi_export.check(copy) == 1
    assert "python -m app.openapi_export" in capsys.readouterr().err


def test_check_fails_on_a_missing_contract(tmp_path):
    assert openapi_export.check(tmp_path / "openapi.json") == 1


def test_contract_has_exactly_the_expected_operations():
    paths = _contract()["paths"]
    assert {path: set(item) for path, item in paths.items()} == EXPECTED_OPERATIONS


def test_contract_error_responses_use_error_response():
    contract = _contract()
    statuses = set()
    for path, item in contract["paths"].items():
        for method, operation in item.items():
            assert "422" not in operation["responses"]
            for status, response in operation["responses"].items():
                if status.startswith("4"):
                    statuses.add(status)
                    key = (path, method, status)
                    if key == ("/api/orders", "post", "409"):
                        assert response["content"]["application/json"]["schema"] == CREATE_ORDER_CONFLICT
                        continue
                    if key == ("/api/order-drafts", "post", "409"):
                        assert response["content"]["application/json"]["schema"] == DRAFT_CONFLICT
                        continue
                    if key == ("/api/declarations/{declaration_id}", "patch", "409"):
                        assert response["content"]["application/json"]["schema"] == UPDATE_DECLARATION_CONFLICT
                        continue
                    if key in FIELD_ERROR_RESPONSES:
                        expected = FIELD_ERROR_REF
                    elif key in STATUS_CONFLICT_RESPONSES:
                        expected = STATUS_CONFLICT_REF
                    else:
                        expected = ERROR_REF
                    assert response["content"]["application/json"]["schema"]["$ref"] == expected
    assert statuses == {"400", "401", "403", "404", "409", "413", "429"}
    assert {"ErrorResponse", "FieldErrorResponse", "StatusConflictResponse"} <= set(contract["components"]["schemas"])


def test_delivery_takes_a_multipart_body_and_the_detail_has_the_delivery():
    contract = _contract()
    body = contract["paths"]["/api/production-orders/{order_id}/delivery"]["post"]["requestBody"]
    assert body["content"]["multipart/form-data"]["schema"]["$ref"] == "#/components/schemas/ProductionDeliveryCreate"
    signature = contract["paths"]["/api/production-orders/{order_id}/delivery/signature"]["get"]
    assert signature["responses"]["200"]["content"]["image/png"]["schema"]["format"] == "binary"
    assert "delivery" in contract["components"]["schemas"]["ProductionOrderOut"]["properties"]


def test_public_declaration_takes_a_multipart_body_and_documents_every_status():
    contract = _contract()
    form = contract["paths"]["/api/public/declaration-form"]["get"]
    assert set(form["responses"]) == {"200", "503"}
    submit = contract["paths"]["/api/public/declarations"]["post"]
    assert set(submit["responses"]) == {"201", "400", "403", "413", "429", "500", "503"}
    body = submit["requestBody"]["content"]["multipart/form-data"]["schema"]
    assert body["$ref"] == "#/components/schemas/PublicDeclarationCreate"
    schema = contract["components"]["schemas"]["PublicDeclarationCreate"]
    assert schema["additionalProperties"] is True and "card_<i>_plate_number" in schema["description"]
    assert "cf-turnstile-response" in schema["properties"]


def test_order_creation_has_its_body_and_answers():
    contract = _contract()
    operation = contract["paths"]["/api/orders"]["post"]
    assert operation["requestBody"]["content"]["application/json"]["schema"]["$ref"] == (
        "#/components/schemas/OrderCreate"
    )
    assert {"201", "400", "409"} <= set(operation["responses"])
    assert operation["responses"]["201"]["content"]["application/json"]["schema"]["$ref"] == (
        "#/components/schemas/OrderOut"
    )
    assert {"OrderCreate", "OrderNumberExistsResponse", "DuplicatePlatesResponse"} <= set(
        contract["components"]["schemas"]
    )


def test_order_edit_and_deletion_have_their_body_and_answers():
    contract = _contract()
    item = contract["paths"]["/api/orders/{order_id}"]
    assert item["put"]["requestBody"]["content"]["application/json"]["schema"]["$ref"] == (
        "#/components/schemas/OrderUpdate"
    )
    assert item["put"]["responses"]["200"]["content"]["application/json"]["schema"]["$ref"] == (
        "#/components/schemas/OrderOut"
    )
    assert {"200", "400", "401", "403", "404"} <= set(item["put"]["responses"])
    assert {"204", "401", "403", "404", "409"} <= set(item["delete"]["responses"])
    assert "declaration is kept" in item["delete"]["description"]
    update = contract["components"]["schemas"]["OrderUpdate"]
    assert set(update["required"]) == {"order_date", "order_number", "requested_by", "is_voided", "lines"}
    assert "OrderLineUpdate" in contract["components"]["schemas"]


def test_order_drafts_and_plate_lookups_have_their_bodies_and_answers():
    paths = _contract()["paths"]
    draft = paths["/api/order-drafts"]["post"]
    content = draft["requestBody"]["content"]
    assert content["multipart/form-data"]["schema"]["$ref"] == "#/components/schemas/PedidoUpload"
    assert content["application/json"]["schema"]["$ref"] == "#/components/schemas/OrderDraftRequest"
    assert set(draft["responses"]) == {"200", "400", "401", "403", "404", "409", "413"}
    lookup = paths["/api/plate-lookups"]["post"]
    assert set(lookup["requestBody"]["content"]) == {"multipart/form-data"}
    assert set(lookup["responses"]) == {"200", "400", "401", "403", "413"}


def test_plates_review_has_its_bodies_and_answers():
    contract = _contract()
    assert set(contract["paths"]["/api/plates"]["get"]["responses"]) == {"200", "400", "401", "403"}
    item = contract["paths"]["/api/plates/{plate_id}"]
    assert item["patch"]["requestBody"]["content"]["application/json"]["schema"] == {"oneOf": [
        {"$ref": "#/components/schemas/PlateEdit"}, {"$ref": "#/components/schemas/PlateReviewMark"},
    ]}
    assert set(item["patch"]["responses"]) == {"200", "400", "401", "403", "404"}
    assert set(item["delete"]["responses"]) == {"204", "401", "403", "404"}
    edit = contract["components"]["schemas"]["PlateEdit"]
    assert set(edit["properties"]) == {"plate_type", "plate_number", "quantity", "is_voided"}
    assert edit["additionalProperties"] is False
    # Omitted is not null: the typed client must see every field as optional.
    assert "required" not in edit and not any("default" in field for field in edit["properties"].values())


def test_docs_are_off_by_default(client):
    resp = client.get("/api/docs")
    assert resp.status_code == 404
    assert resp.get_json()["error"]["code"] == "not_found"
