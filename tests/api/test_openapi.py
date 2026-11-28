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
    "/api/auth/refresh": {"post"},
}
ERROR_REF = "#/components/schemas/ErrorResponse"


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


def test_contract_has_only_the_auth_api_operations():
    paths = _contract()["paths"]
    assert {path: set(item) for path, item in paths.items()} == EXPECTED_OPERATIONS


def test_contract_error_responses_use_error_response():
    contract = _contract()
    statuses = set()
    for item in contract["paths"].values():
        for operation in item.values():
            assert "422" not in operation["responses"]
            for status, response in operation["responses"].items():
                if status.startswith("4"):
                    statuses.add(status)
                    assert response["content"]["application/json"]["schema"]["$ref"] == ERROR_REF
    assert statuses == {"400", "401", "403"}
    assert "ErrorResponse" in contract["components"]["schemas"]


def test_docs_are_off_by_default(client):
    resp = client.get("/api/docs")
    assert resp.status_code == 404
    assert resp.get_json()["error"]["code"] == "not_found"
