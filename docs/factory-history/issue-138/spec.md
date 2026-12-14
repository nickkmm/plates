# Production orders JSON API

> Issue #138: Add the production orders API

## Summary
- Add `app/production/api.py` and `app/production/schemas.py`: `GET /api/production-orders`, `GET /api/production-orders/{order_id}` and `POST /api/production-orders/{order_id}/events`, built like the customers API (the phase 4 pattern).
- The transition rules stay in `app/production/service.py`. The "who may make this step" checks move there too, out of `_may_advance` / `_may_undo` in `routes.py`, so the Jinja board and the API share one rule.
- The list gains the issue's filters: several statuses, customer, delivery date range, `q`. *Entregada* is limited to orders delivered today (Colombia time) unless `delivered_since` widens it.
- A stale step answers `409 status_changed` with the order's current status. The Jinja `/produccion` screens keep working unchanged.
- Regenerate `openapi.json` and the typed front-end client, add `tests/api/test_production_api.py`, and update the production docs.

## Context
- **Today's production domain** (`app/production/`):
  - `repository.py` has `list_production_orders(conn, *, status, query, limit=200)`. It excludes fully voided orders through `_NOT_FULLY_VOIDED`, searches with `q` (order number or plate cleaned with `clean_plate`), and sorts oldest first for one active status and newest first otherwise. It already returns `requested_by`, `delivery_date`, `production_status`, `declaration_ids` and `status_changed_at` (the latest event, else `created_at`).
  - It also has `get_production_status`, `set_production_status` (a conditional UPDATE plus the event row) and `list_production_events` (from_status, to_status, username, created_at, oldest first).
  - The constants `PRODUCTION_STATUSES` and `ACTIVE_STATUSES` are in `repository.py` too.
  - `service.py` has `advance_order` / `revert_order`. They raise `ValueError` with the Spanish messages `MSG_ORDER_NOT_FOUND`, `MSG_ALREADY_DELIVERED`, `MSG_NOT_STARTED` and `MSG_STATUS_CHANGED`. It also has `next_status` / `previous_status`.
  - `routes.py` holds the Jinja board. `_may_advance` / `_may_undo` decide who may make each step: `production.manage` may make any step; `production.deliver` may only make `ready -> delivered` and undo `delivered`. `_move` runs the flow: 404, then the step permission (judged on the posted `expected_status`, 403), then the service, then the log line `production status: user=%s order_id=%s %s -> %s`.
  - `_render_detail` reads the order with `app.orders.repository.order_detail` and the declarations with `app.declarations.repository.list_declarations_by_production_order`. The `app/production/__init__.py` dependency rule allows both.
- **API pattern to copy:** `app/customers/api.py` + `schemas.py`, as described in `docs/WEB.md`, "API" / "Domain API pattern". It covers:
  - the `APIBlueprint` and its `no-store` `after_request`
  - query and path models as view arguments, with plain optional str/int fields so flask-openapi3's 422 never fires
  - a body declared for the contract only (`bp.components_schemas` + `openapi_extensions={"requestBody": ...}`) and validated by hand with a strict model, answering `invalid_body`
  - `error_response` / `http_error_response` / `ErrorResponse` from `app/shared/api.py`
  - `@permission_required` from `app/shared/auth.py`, with `signed_in_user().perms` and `username`
  - registration in `app/web/app.py` (`csrf.exempt(...)` + `app.register_api(...)`, next to the other API blueprints)

  `app/inventory/api.py` shows dates and timestamps serialized with `model_dump(mode="json")`.
- **Schema:**
  - `production_orders` holds `requested_by` (the customer name shown on the board), `delivery_date`, `client_order_number`, `tracking_number`, `notes` and `production_status`.
  - `plates` holds `plate_type`, `plate_number`, `plate_to`, `quantity`, `city`, `reason`, `vehicle_brand`, `is_voided`, `is_plate_annulled` and `is_batch_replacement`.
  - `production_order_events` holds `from_status`, `to_status`, `user_id` and `created_at`.
  - Timestamps are stored as naive UTC (`app/shared/timezones.py`, `BOGOTA_TZ`, `to_bogota`).
- **Contract test:** in `tests/api/test_openapi.py`, `EXPECTED_OPERATIONS` lists every operation, and `test_contract_error_responses_use_error_response` requires each 4xx to reference `ErrorResponse` unless it is listed in `FIELD_ERROR_RESPONSES`.
- **Test fixtures:**
  - `tests/conftest.py` seeds three users: admin (`TEST_USERNAME`); `production` (`PRODUCCION_USERNAME`, with view, manage and deliver); and `point_of_sale` (`PUNTO_VENTA_USERNAME`, with view and deliver, no manage).
  - Every seeded role has `production.view`. The 403-on-read test needs a custom role, created like `_bodega` in `tests/api/test_roles_api.py`.
  - Orders are inserted with `tests/core/db/_helpers._insert_order`.
- **Docs that describe this area:** `docs/PRODUCTION.md` ("Who can do each step", "Routes"), `docs/WEB.md` ("API", with one endpoint table per domain), `docs/DOMAINS.md` (the `app/production/repository.py` and `service.py` sections), `docs/MIGRATION_PLAN.md` (Phase 4, item 5) and the `app/production/` bullet in `CLAUDE.md`.

## Requirements
1. **New files and registration.**
   - New `app/production/api.py`: `APIBlueprint("production_api", __name__, url_prefix="/api/production-orders", abp_tags=[Tag(name="production")])`, with the `Cache-Control: no-store` `after_request`.
   - New `app/production/schemas.py` for its models.
   - Register the blueprint in `app/web/app.py` with `csrf.exempt` and `app.register_api`, like the other API blueprints.
   - The routes stay thin.
2. **Shared step permissions.** Move the step-permission rule into `app/production/service.py` as pure functions `may_advance(status, permissions)` and `may_undo(status, permissions)`, where `permissions` is a collection of permission codes. They keep exactly today's rules:
   - `production.manage` allows every step.
   - Otherwise `production.deliver` allows only advancing from `ready` and undoing from `delivered`.
   - Anything else is denied.

   `app/production/routes.py` uses them (passing `signed_in_user().perms`) instead of its private `_may_advance` / `_may_undo`, and the Jinja board behaves exactly as before. Update the service module docstring, which today says the web layer decides who may move.
3. **`GET /api/production-orders`**, requires `production.view`. Answers 200 `{"items": [...]}`, where each item has:
   - `id`
   - `order_number`
   - `customer` (`requested_by`)
   - `plates`: `[{"plate_number": str | null, "plate_type": str}]`, the order's non-voided plates by plate id
   - `delivery_date` (ISO date or null)
   - `has_declaration` (bool: at least one declaration linked to the order)
   - `status` (`production_status`)
   - `status_changed_at` (the existing `status_changed_at` value)

   Query parameters, all optional; blank counts as absent:
   - `status`: one status, or several separated by commas (`pending,ready`). Every value must be in `PRODUCTION_STATUSES`, otherwise 400 `invalid_filter` with a Spanish message. Absent means every status.
   - `customer`: keeps orders whose `requested_by` contains it (stripped, case-insensitive).
   - `delivery_from` / `delivery_to`: `YYYY-MM-DD`, inclusive bounds on `delivery_date`. With either bound, orders without a `delivery_date` are left out. A value that is not a valid date gives 400 `invalid_filter`.
   - `q`: order number or plate, matched exactly as today's `list_production_orders` does.
   - `delivered_since`: `YYYY-MM-DD`, a Colombia-time day. A `delivered` order is listed only when its `status_changed_at` is at or after 00:00 of that day in `America/Bogota` (converted to naive UTC for the query). The default is today in Colombia. An invalid date gives 400 `invalid_filter`. Orders in other statuses are never affected.

   Fully voided orders stay excluded, and the 200-row limit stays. Sorting: oldest first (`order_date`, `id` ascending) when the status filter is present and holds only active statuses; newest first otherwise. That is today's rule, extended to several statuses. Filtering and SQL go in `app/production/repository.py`, either by extending `list_production_orders` (keeping its current callers working) or with a new function. Validating and parsing the filters goes in `service.py`.
4. **`GET /api/production-orders/{order_id}`**, requires `production.view`. Answers 200 with:
   - `id`, `order_number`, `order_date`, `customer`, `delivery_date`, `client_order_number`, `tracking_number`, `notes`, `status`, `status_changed_at`
   - `plates`: `[{"id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand", "is_voided", "is_plate_annulled", "is_batch_replacement"}]`, every plate by id, voided ones included, as on today's detail
   - `events`: `[{"type", "from_status", "to_status", "username", "created_at"}]`, oldest first, from `list_production_events`. `type` is `"advance"` when `to_status == next_status(from_status)` and `"undo"` otherwise; this derivation lives in `service.py`.
   - `declaration_ids`: ascending ids of the declarations whose `production_order_id` is this order

   It never exposes prices (`unit_price`), payment, receipt, signature or notarized-PDF fields (see `docs/PRODUCTION.md`). An unknown order answers 404 `not_found`. A fully voided order still answers 200, as the Jinja detail does today.
5. **`POST /api/production-orders/{order_id}/events`**, requires `production.manage` or `production.deliver`, plus `X-Requested-With` (shared check).
   - **Body:** `{"type": "advance" | "undo", "expected_status": "<str>"}`. Declare it for the contract only and validate it by hand with a strict model (`ConfigDict(strict=True, extra="forbid")`). A body that is not a JSON object, has a missing or wrong-typed key, an unknown key, or a `type` other than the two values answers 400 `invalid_body` with a Spanish message.
   - **Order of checks:**
     1. shared `X-Requested-With` check: 403 `missing_requested_with`
     2. no token: 401
     3. neither permission: 403 `forbidden`
     4. invalid body: 400
     5. unknown order: 404
     6. `may_advance(expected_status, perms)` / `may_undo(...)` is false: 403 `forbidden`, nothing written
     7. `advance_order` / `revert_order`
   - **Conflicts:** a `ValueError` from the service (stale status, advancing from `delivered`, undoing from `pending`, an unknown `expected_status`) answers 409. The body is `{"error": {"code": "status_changed", "message": <the service's Spanish message>, "current_status": <the order's status now>}}`, nothing is committed, and the model is a new `StatusConflictResponse` in `schemas.py`. If the order vanished in the meantime, answer 404.
   - **Success:** commit, write the same log line as `_move` (`production status: user=%s order_id=%s %s -> %s`), and answer 200 with the order in the same shape as the GET detail (new status, the new event at the end of `events`).
6. **Contract and responses.**
   - Every route declares its success model and each error status in `responses={...}`. Errors use `ErrorResponse`, except the POST's 409 (`StatusConflictResponse`).
   - Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`), and commit both.
   - In `tests/api/test_openapi.py`, add the three operations to `EXPECTED_OPERATIONS`. Allow the one `("/api/production-orders/{order_id}/events", "post", "409")` response to reference `StatusConflictResponse`, keeping every other 4xx assertion as strict as it is.
7. **New `tests/api/test_production_api.py`** (database tests, `clean_db` / `db_conn`). It covers:
   - every list filter: one status, several statuses, unknown status 400, `customer`, `delivery_from` / `delivery_to`, invalid date 400, `q` by order number and by plate, `delivered_since` default today vs. widened, fully voided order excluded, sort order
   - the detail with its plates, a timeline of advance and undo events (types, from/to, username) and `declaration_ids`
   - advance and undo from every status, for the production user (manage: every step) and the point-of-sale user (deliver: only `ready -> delivered` and undoing `delivered`, 403 and nothing written otherwise)
   - 409 `status_changed` with `current_status` on a stale `expected_status`, and on advancing from `delivered` / undoing from `pending`
   - 400 `invalid_body` cases
   - per endpoint: 401 without a token, 403 for a user whose role lacks the permission (a custom role), 404 for an unknown order
   - 403 `missing_requested_with` on the POST, and `Cache-Control: no-store`

   Unit tests for `may_advance` / `may_undo` and the event-type derivation go in `tests/core/test_production.py`. The existing `tests/web/test_production.py` still passes unchanged.
8. **Docs.**
   - `docs/WEB.md`, "API": add a "Production endpoints" table in the style of the customers one (method, path, body, answers, permissions).
   - `docs/PRODUCTION.md`, "Routes" (and "Stale state" for the API's 409): add the three API routes.
   - `docs/DOMAINS.md`: describe the new or changed repository and service functions, and move "no roles here" to the new permission helpers.
   - `docs/MIGRATION_PLAN.md`, Phase 4 item 5: note that the production API is done in #138 and that the delivery signature and the board screen remain.
   - `CLAUDE.md`: the `app/production/` bullet mentions `api.py` and `schemas.py`.
   - `app/production/__init__.py` docstring: mention the API.

## Acceptance criteria
1. A request to `/api/production-orders` with no token answers 401 `not_authenticated`; signed in as the admin it answers 200 `{"items": [...]}` with `id, order_number, customer, plates, delivery_date, has_declaration, status, status_changed_at` on each item. Verify with `pytest tests/api/test_production_api.py`.
2. `?status=pending,ready` returns only those statuses; `?status=foo` answers 400 `invalid_filter`; `customer`, `delivery_from`/`delivery_to` and `q` (order number, and a plate typed as `abc 123`) narrow the list. Covered in `tests/api/test_production_api.py`.
3. A `delivered` order whose delivery event was yesterday (Colombia time) is absent from the default list and present with `delivered_since=<yesterday>`. Covered in `tests/api/test_production_api.py`.
4. `GET /api/production-orders/<id>` returns the header, every plate, the events with `type` `advance`/`undo`, `from_status`, `to_status`, `username`, `created_at`, and `declaration_ids`, and contains no `unit_price` key anywhere. An unknown id answers 404 `not_found`. Covered in `tests/api/test_production_api.py`.
5. As the production user, `POST .../events` with `{"type": "advance", "expected_status": "pending"}` and the `X-Requested-With` header answers 200 with `status: "in_progress"` and a new last event. Without the header it answers 403 `missing_requested_with`. Covered in `tests/api/test_production_api.py`.
6. As the point-of-sale user:
   - advancing a `pending` or `in_progress` order answers 403 and the status is unchanged in the database;
   - advancing a `ready` order answers 200 `delivered`;
   - undoing it answers 200 `ready`;
   - undoing an `in_progress` order answers 403.

   Covered in `tests/api/test_production_api.py`.
7. Posting a stale `expected_status` answers 409 with `error.code == "status_changed"`, a Spanish `error.message` and `error.current_status` equal to the stored status, and writes no `production_order_events` row. Covered in `tests/api/test_production_api.py`.
8. A body like `{"type": "jump", "expected_status": "pending"}`, `[]` or one with an extra key answers 400 `invalid_body`. Covered in `tests/api/test_production_api.py`.
9. A user whose only role lacks `production.view` gets 403 on both GETs; one lacking both `production.manage` and `production.deliver` gets 403 on the POST. Covered in `tests/api/test_production_api.py`.
10. `python -m app.openapi_export --check` exits 0. `openapi.json` contains the three `/api/production-orders` operations. `cd frontend && npm run gen:api:check` passes.
11. `tests/web/test_production.py` passes unchanged, and `app/production/routes.py` no longer defines `_may_advance` / `_may_undo` (`rg "_may_advance|_may_undo" app` finds nothing).
12. `docs/WEB.md` has a production endpoints table and `docs/PRODUCTION.md` "Routes" lists the three API routes.

## Out of scope
- The delivery signature rule and `POST /api/production-orders/{id}/delivery` (a separate task). `ready -> delivered` keeps today's plain advance.
- The Next.js board screen, the nginx switch, and removing the Jinja `/produccion` routes or templates.
- Status counts per column, pagination, and an endpoint for the declaration photos (those belong to the declarations API).
- Any schema change or migration.
- Changing the permission catalog or role grants.
- Changing the service's transition rules or Spanish messages.

## Assumptions
- The API lives in `app/production/api.py`, not the `routes.py` the issue names, because `routes.py` already holds the Jinja board and every existing domain API uses `api.py`.
- Several statuses are passed comma-separated in one `status` parameter, because WEB.md asks for plain string query fields so flask-openapi3's 422 never fires.
- `customer` is a case-insensitive substring of `requested_by` (the name the board shows), not a customer id: the board's customer filter is free text, and some historical orders have no `customer_id`.
- "Delivered today" is judged on `status_changed_at` (the delivery event, since `delivered` is the last step) in Colombia time. Historical delivered orders without events fall back to `created_at`, so they only appear with a wide `delivered_since`.
- The `delivered_since` limit applies whatever the `status` filter, including no filter, matching the board's "*Entregada* limited to today".
- List items show only non-voided plates, so a card never lists an annulled plate. The detail shows every plate with `is_voided`, like today's detail page.
- Every service `ValueError` (stale, already delivered, not started, unknown status) maps to 409 `status_changed` with `current_status`, as intake specified ("stale or impossible").
- The step permission is still judged on the posted `expected_status`, before the service runs, exactly as `_move` does today.
- Timestamps are returned as stored (naive UTC, ISO 8601), like `created_at` / `updated_at` in the existing APIs.
- The POST returns the full detail shape, so the board can refresh one order from the answer without a second request.
