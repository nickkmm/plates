ESCALATE

## Summary
- Adds four `/api/customers` endpoints (search, detail, PATCH, ownership cards), the pilot of the phase-4 domain APIs, on a new `APIBlueprint` in `app/customers/api.py`.
- Moves the customer edit rules into `app/customers/service.py`. The Jinja `POST /customers/<id>`, the API and `/ingest` (through `apply_type_rules`) now all use it.
- Gate round 1 passed: ruff, mypy, 1989 tests. Both reviews pass with no findings. `openapi.json` and `schema.d.ts` are regenerated, and `docs/WEB.md` and `CLAUDE.md` are updated.
- There is no migration, no new dependency, no environment variable and no deploy change.
- This is escalated because the project always needs a person to merge. The new routes also set route permissions: the point-of-sale role can now read full customer records as JSON.

## Why
All 12 spec criteria are met, with named tests in build.md. The final gate is `GATE: PASS`, both reviews are `VERDICT: PASS`, and the change stays inside intake's Scope. I spot-checked criteria 5, 7 and 11. In `app/customers/api.py`, PATCH has `@permission_required("customers.manage")` and every GET has `("customers.manage", "orders.capture")`. Field errors go to `invalid_fields` and a bad body to `invalid_body`. I ran `python -m app.openapi_export --check` in the worktree and it exited 0. The project rule asks a person to check any change to route permissions before it merges, and this change adds new permission-guarded routes, including read access for a second role.

## Acceptance criteria
1. Customers API test suite passes and covers Requirement 6: met. build.md reports `tests/api/test_customers_api.py` 28 passed, and the gate ran the full suite (1989 passed).
2. Search by name and by document number, ignoring case and accents, with exact summary keys: met. `TestList` tests named in build.md. `service.search_customers` uses the shared `fold` on name and document number.
3. `type=foo` gives 400 `invalid_filter`, and `type=cliente` filters: met (tests). The service raises `InvalidFilterError` and the API maps it to 400.
4. Detail returns all 11 columns, and an unknown id gives 404: met (`TestDetail`).
5. PATCH partial update, per-type clearing, `invalid_fields` (including several fields at once), `invalid_body`, 409 `customer_name_exists`: met. Tests are in `TestUpdate`, and I checked the code paths in `api.py` and `service.py`.
6. PATCH without `X-Requested-With` gives 403 and changes nothing: met (`test_without_x_requested_with_is_403_and_changes_nothing`).
7. 401 without a token, 403 for the production role, point of sale allowed on GETs but 403 on PATCH: met. `TestAccess` covers it, and I checked the decorators in `api.py`.
8. Ownership cards ordered by id, empty list, 404: met (`TestOwnershipCards`).
9. `Cache-Control: no-store` on every endpoint: met. The `after_request` hook sets it on every response, and tests assert it per endpoint.
10. Existing web tests unchanged and passing, and a forged `customer_type=XYZ` gives 400: met. `tests/web/test_customer_save_validation.py` is new, and the existing tests passed in the gate run.
11. Contract and client regenerated: met. I ran `openapi_export --check` and it exited 0. build.md reports that `gen:api:check` passes.
12. Docs: met. The `docs/WEB.md` "Domain API pattern" section and endpoint table are present, and `CLAUDE.md` names `api.py`, `schemas.py` and `service.py`.

## For the human
Recommendation: don't merge yet

This change adds new permission-guarded routes, and the project rule asks a person to check route-permission changes before merge. Merging deploys to production. The code looks correct and the gate is green, so if the points below are what you intend, it should be fine to merge.

Please check:
1. **Read access for point of sale.** `GET /api/customers` and `GET /api/customers/{id}` accept `orders.capture`. A point-of-sale user can therefore pull every customer's name, document number, phone, email and address as JSON in one unpaginated request. The security review notes that `/ingest` already puts this data in the page for the same role. Confirm you accept it as an API. See `app/customers/api.py` (`READ_PERMISSIONS`).
2. **Ownership cards for point of sale.** `/api/customers/{id}/ownership-cards` is also readable by point of sale, and it returns cards for every customer type. The spec made this decision itself (an Assumption); the issue doesn't specify it.
3. **Stricter Jinja edit.** `POST /customers/<id>` now rejects a forged vocabulary value with a 400. Before, it silently stored NULL. See `app/customers/routes.py`.
4. **Legacy-data edge case.** The code review notes that a stored row with an out-of-vocabulary type or document type would make an unrelated PATCH fail with a field error. If production may have such rows, check with `SELECT DISTINCT type, document_type, document_relation FROM customers`.
5. **Test change.** `tests/web/test_token_flow.py` now sends `X-Requested-With` on `/api` routes, so the test still reaches the auth guard. The header check has its own test.

Files to look at: `app/customers/api.py`, `app/customers/service.py`, `app/customers/routes.py`, `app/web/helpers.py`, `app/shared/api.py`, `app/web/app.py`, `tests/api/test_customers_api.py`, `docs/WEB.md`.
