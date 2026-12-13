STATUS: READY

# Build: Customers API (pilot of the phase-4 domain APIs)

## Summary
- Adds `/api/customers` (search, detail, PATCH, ownership cards) on a flask-openapi3 `APIBlueprint` in `app/customers/api.py`, models in `app/customers/schemas.py`.
- Moves the customer edit rules into `app/customers/service.py`; the Jinja `POST /customers/<id>` and `/ingest`'s `customer_fields_from_form` use it.
- Adds the shared `FieldErrorResponse` / `field_error_response` (400 `invalid_fields`) to `app/shared/api.py`; `ErrorResponse` and the auth contract are unchanged.
- Regenerated `openapi.json` and `schema.d.ts`; `docs/WEB.md` has the "Domain API pattern" section and the endpoint table. Draft PR #224.

## Changes
- `app/shared/normalize.py`: `_fold` renamed to public `fold` (the internal callers updated; no second folding function).
- `app/customers/service.py` (new): `search_customers` (name or document number, case/accent-insensitive via `fold`; `type` through `normalize_choice`, unknown raises `InvalidFilterError`), `apply_type_rules`, `update_customer` (merge over stored values, clean, validate every field at once into `CustomerValidationError.fields`, type rules, `normalize_requested_by`, `UniqueViolation` becomes `CustomerNameExistsError`, `CustomerNotFoundError`; never commits).
- `app/web/helpers.py`: `customer_fields_from_form` builds the dict and calls `apply_type_rules` (same output); docstring points at the service.
- `app/customers/routes.py`: `POST /customers/<id>` maps form fields to columns and calls `service.update_customer`; same redirects and 400 messages; a forged vocabulary value now re-renders 400 with that field's message. No longer imports `app.web.helpers`.
- `app/customers/__init__.py`, `app/customers/repository/customers.py`: docstrings updated to point at the service/API.
- `app/shared/api.py`: `FieldErrorDetail` (`code`, `message`, `fields`), `FieldErrorResponse`, `field_error_response(fields)` (400 `invalid_fields`, "Revisa los campos marcados e intenta de nuevo.", `no-store`).
- `app/customers/schemas.py` (new): `CustomerSummary`, `CustomerList`, `CustomerOut`, `CustomerUpdate` (strict, `extra="forbid"`, all optional `str | None`), `OwnershipCardOut`, `OwnershipCardList`, `CustomerQuery`, `CustomerPath`.
- `app/customers/api.py` (new): the four endpoints, `after_request` `no-store`, PATCH body declared via `components_schemas` + `openapi_extensions` and validated by hand (`invalid_body`), `invalid_filter`, `invalid_fields`, 404, 409 `customer_name_exists`.
- `app/web/app.py`: `csrf.exempt(customers_api_bp)`, `app.register_api(customers_api_bp)`.
- `pyproject.toml`: `app.customers.service` added to the strict mypy override list (next to the repository).
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- Tests: new `tests/api/test_customers_api.py` (28), `tests/core/test_customers_service.py` (service unit tests, no DB), `tests/web/test_customer_save_validation.py` (forged `customer_type=XYZ`); `tests/api/test_openapi.py` (new operations, 4xx set, `FieldErrorResponse` for the PATCH 400); `tests/web/test_token_flow.py` sends `X-Requested-With` on guarded `/api` routes, since the first guarded `/api` PATCH is otherwise refused (403 `missing_requested_with`) before the auth guard runs.
- Docs: `docs/WEB.md` ("JSON API" intro and Errors codes; "API" → "Domain API pattern" + customers endpoint table), `CLAUDE.md` (`app/customers/` bullet names `api.py`, `schemas.py`, `service.py`).

Design note: `FieldErrorDetail.fields` defaults to `{}` (not required in the schema), because the PATCH `400` documented as `FieldErrorResponse` also covers `invalid_body`, which has no `fields`. An `invalid_fields` answer always carries it.

## Acceptance criteria
1. [x] `TEST_POSTGRES_DB=plates_test_35 .venv/Scripts/python -m pytest tests/api/test_customers_api.py`: 28 passed. Covers per endpoint success, 401, 403 (production), 404; search by name/document ignoring case and accents; type filter and its 400; PATCH partial update, per-type clearing, name canonicalization, `invalid_fields`, `invalid_body`, 409, 403 without `X-Requested-With`; point of sale 200 on GETs and 403 on PATCH. Service unit tests in `tests/core/test_customers_service.py`.
2. [x] `TestList.test_searches_the_name_ignoring_case_and_accents` (`q=gutierrez` finds `GUTIÉRREZ PÉREZ`), `test_searches_the_document_number` (`q=4556`), items asserted to have exactly the 8 summary keys.
3. [x] `test_unknown_type_is_400_invalid_filter` (`type=foo`), `test_filters_by_type` (`type=cliente` returns only the CLIENTE).
4. [x] `TestDetail.test_returns_every_column` (all 11 columns, exact body), `test_unknown_id_is_404`.
5. [x] `TestUpdate`: `{"phone": " 300 "}` changes only phone; `{"type": "EMPRESA"}` clears relation/address/neighborhood/municipality; `{"name": "  "}` → 400 `invalid_fields` with `fields.name`; `{"type": "X", "document_type": "Y"}` → both in `fields`; `{"nombre": "a"}`, `{"phone": 3}`, a list, a string and a form body → `invalid_body`; another customer's name → 409 `customer_name_exists` with the exact message.
6. [x] `test_without_x_requested_with_is_403_and_changes_nothing`.
7. [x] `TestAccess`: no token → 401 `not_authenticated` on all four; production → 403 `forbidden` on all four; point of sale → 200 on the three GETs, 403 on PATCH.
8. [x] `TestOwnershipCards`: cards ordered by id (another customer's card excluded), `{"items": []}` without cards, 404 for an unknown customer.
9. [x] `Cache-Control: no-store` asserted in `_assert_error` and in a success test of each endpoint.
10. [x] `tests/web/test_customers.py` and `tests/web/test_helpers.py` unchanged and passing (in the full run); `tests/web/test_customer_save_validation.py::test_forged_unknown_type_is_rejected` → 400, stored type unchanged.
11. [x] `python -m app.openapi_export --check` exits 0; `openapi.json` has `/api/customers` (get), `/api/customers/{customer_id}` (get, patch), `/api/customers/{customer_id}/ownership-cards` (get) (asserted by `EXPECTED_OPERATIONS`) and `FieldErrorResponse` in `components.schemas`; `npm run gen:api:check` → "src/lib/api/schema.d.ts matches openapi.json."
12. [x] `docs/WEB.md` has "### Domain API pattern" and the customers endpoint table; `CLAUDE.md` names `api.py`, `schemas.py`, `service.py` under `app/customers/`.

## Validation
- `bash factory/checks.sh` with `TEST_POSTGRES_DB=plates_test_35 TEST_REQUIRE_DB=1`: passed (ruff clean, mypy clean, 1989 passed).
- `.venv/Scripts/python -m pytest tests/api/test_customers_api.py` (plates_test_35): 28 passed.
- `.venv/Scripts/python -m app.openapi_export --check`: exit 0.
- `cd frontend && npm run gen:api:check`: passed; `npm run typecheck`: passed.

## Log
### Round 1
- Set up `.venv` (`pip install -r requirements-dev.txt`) and `npm ci` in `frontend/`.
- Implemented the spec in three commits: the service move, the API (with contract and client), the docs. No UI work, no schema change.
- First gate run failed in `tests/web/test_token_flow.py::TestEveryGuardedRoute`: it opens every guarded route without `X-Requested-With`, so the new PATCH answered 403 `missing_requested_with` instead of 401. Fixed the test to send the header on `/api` routes (it tests the auth guard, not the header check); second run passed.
- Opened draft PR #224.
