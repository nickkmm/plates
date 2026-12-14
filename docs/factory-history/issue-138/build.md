STATUS: READY

# Build: Production orders JSON API

## Summary
- Adds `/api/production-orders`: a filtered list, one order's detail and `POST .../events` to advance or undo a step. It follows the customers API pattern.
- The step-permission rule now lives in `service.may_advance` / `may_undo`, and both the Jinja board and the API use it. The board behaves as before.
- A stale or impossible step answers 409 `status_changed` with `current_status`. Delivered orders are listed only from today (Colombia time) unless `delivered_since` widens the window.
- `openapi.json` and the typed front-end client are regenerated. The new API tests and the docs are updated. Draft PR #242.

## Changes
- `app/production/api.py` (new): the `production_api` APIBlueprint with the `no-store` after_request and three thin routes. The event body is declared for the contract only and validated by hand. Checks run in this order: body, then order (404), then step permission (403), then service (409 on ValueError, using the order's current status). Success commits, logs `production status: user=%s order_id=%s %s -> %s` and returns the detail.
- `app/production/schemas.py` (new): list, detail, plate and event models, `ProductionEventCreate` (strict, extra=forbid, `type: Literal["advance","undo"]`), `StatusConflictResponse`, and the query and path models (plain optional str fields).
- `app/production/service.py`: adds `may_advance` / `may_undo`, `event_type`, `timeline` (`TimelineEvent`), `search_orders` (parses the filters and raises `InvalidFilterError` with a Spanish message) and `bogota_day_start`. The module docstring is updated.
- `app/production/repository.py`: adds `search_production_orders` (several statuses, customer, delivery range, q, `delivered_since` window, the existing sort rule), `get_production_order`, `list_production_plates` and their dataclasses. The `q` condition and the `status_changed_at` expression are now shared with `list_production_orders`, whose behaviour is unchanged.
- `app/production/routes.py`: removes `_may_advance` / `_may_undo` and uses the service functions with `signed_in_user().perms`.
- `app/production/__init__.py`, `app/web/app.py`: the docstring now mentions the API, and the blueprint is registered with `csrf.exempt` and `register_api`.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts` are regenerated.
- `tests/api/test_openapi.py`: adds the three operations and allows the one `StatusConflictResponse` 409.
- `tests/api/test_production_api.py` (new) and `tests/core/test_production.py` (unit tests for the permissions, `event_type` and `bogota_day_start`).
- Docs: `docs/WEB.md` (Production endpoints table), `docs/PRODUCTION.md` (Routes, Stale state), `docs/DOMAINS.md`, `docs/MIGRATION_PLAN.md` (Phase 4 item 5), `CLAUDE.md` (the `app/production/` bullet).

## Acceptance criteria
1. [x] No token answers 401 `not_authenticated`. The admin gets 200 `{"items": [...]}` with the 8 keys. Evidence: `TestList::test_no_token_is_401` and `test_lists_every_order_with_its_summary_fields` pass.
2. [x] `status=pending,ready` returns only those two statuses, and `status=foo` answers 400 `invalid_filter`. `customer`, `delivery_from` / `delivery_to`, `q` by order number and `q=abc 123` narrow the list. Evidence: `test_several_statuses`, `test_unknown_status_is_400`, `test_customer`, `test_delivery_date_range`, `test_q_by_order_number` and `test_q_by_plate_typed_with_a_space` pass.
3. [x] An order delivered yesterday (Colombia time) is absent from the default list and present with `delivered_since=<yesterday>`. Evidence: `test_delivered_today_by_default_and_earlier_with_delivered_since` passes.
4. [x] The detail returns the header, every plate (voided ones included), events with type, from, to and username, and `declaration_ids`. No `unit_price` appears anywhere in the response, and an unknown id answers 404 `not_found`. Evidence: `TestDetail` passes.
5. [x] As the production user, an advance from pending answers 200 `in_progress` with the new event last. Without the header it answers 403 `missing_requested_with`. Evidence: `test_advance_from_pending_logs_the_change` and `test_missing_requested_with_is_403` pass.
6. [x] As the point-of-sale user: advancing from pending or in_progress answers 403 and the status is unchanged in the database. Advancing from ready answers 200 `delivered`, and the undo answers 200 `ready`. Undoing in_progress answers 403. Evidence: `test_point_of_sale_*` pass.
7. [x] A stale `expected_status` answers 409 `status_changed` with the Spanish message and `current_status`, and writes no event row. Evidence: `test_stale_expected_status_is_409` passes, as do the delivered and pending cases.
8. [x] The bodies `{"type":"jump",...}`, `[]`, one with an extra key and other bad bodies answer 400 `invalid_body`. Evidence: `test_invalid_body_is_400` passes.
9. [x] A custom role without `production.view` gets 403 on both GETs, and one with only `production.view` gets 403 on the POST. Evidence: the `test_needs_*` tests pass.
10. [x] `python -m app.openapi_export --check` exits 0, `openapi.json` has the three `/api/production-orders` paths, and `npm run gen:api:check` passes ("schema.d.ts matches openapi.json").
11. [x] `tests/web/test_production.py` passes unchanged, and `rg "_may_advance|_may_undo" app` finds nothing (exit 1).
12. [x] `docs/WEB.md` has the "Production endpoints" table, and the "Routes" table in `docs/PRODUCTION.md` lists the three API routes.

## Validation
- `factory/bin/gate 045-add-the-production-orders --quick tests/api/test_production_api.py tests/core/test_production.py tests/web/test_production.py tests/api/test_openapi.py`: PASS (ruff, mypy, 118 passed).
- `ruff check` on the changed test files: pass, after one import-order fix that was applied by hand.
- `python -m app.openapi_export --check`: exit 0.
- `cd frontend && npm run gen:api:check`: pass.

## Log
### Round 1
- Implemented the spec: the API, the schemas, the shared step permissions, the repository and service additions, the contract and the generated client, the tests and the docs.
- One commit for the code, contract and tests, and one for the docs. Pushed and opened draft PR #242.
- This is an API-only change with no screen, so the UI design workflow and the page check do not apply.
