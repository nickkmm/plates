# Require the recipient signature to deliver an order (API)

> Issue #140: Require the recipient signature to deliver an order (order_deliveries)

## Summary
- Spec for the API side of the delivery signature: a new `order_deliveries` table (migration `0021`), a multipart `POST /api/production-orders/{id}/delivery` and a signature download.
- `advance` from `ready` through the JSON API now answers `409 signature_required`. The Jinja `/produccion/<id>/advance` is not changed.
- Undoing `delivered -> ready` (API and Jinja, through the shared service) voids the active delivery row and keeps the file. The order detail gains a `delivery` block, which is `legacy` for orders delivered without a signature.
- `POST /records/delete` and `replace_order` refuse an order with any delivery row and show a Spanish message instead of failing with a 500.
- Following intake: no screens, no PDF and no orders-detail API. The blank-signature check is written with the stdlib because the repo has no imaging library.

## Context
- **Production API**: `app/production/api.py` (`APIBlueprint` `production_api`, `/api/production-orders`). `_order_out` builds `ProductionOrderOut` (`app/production/schemas.py`) from `repository.get_production_order`, `list_production_plates` and `service.timeline`. `create_production_event` checks things in this order: body, order exists (404), `may_advance`/`may_undo` on the posted `expected_status` (403), then calls `service.advance_order`/`revert_order`. A `ValueError` becomes `409` `StatusConflictResponse` (`code`, `message`, `current_status`). The JSON body is declared for the contract through `bp.components_schemas[...]` plus `openapi_extensions={"requestBody": _EVENT_BODY}` and validated by hand. Use the same pattern to declare a `multipart/form-data` body. No `/api` endpoint takes multipart yet.
- **Rules**: `app/production/service.py`. `may_advance` lets `production.manage` make every step and `production.deliver` only `ready -> delivered`. `advance_order`/`revert_order`/`_move_order` take a caller-owned `conn` and never commit. `MANAGE_PERMISSION`, `DELIVER_PERMISSION`, `EVENT_ADVANCE`/`EVENT_UNDO` are defined there.
- **SQL**: `app/production/repository.py`. `set_production_status` does a conditional UPDATE and inserts the `production_order_events` row. `get_production_status`, `get_production_order` (`ProductionOrderRecord` dataclass) and `list_production_events` (joins `users` for `username`) are there too. The `STATUS_*` constants live here.
- **Jinja board**: `app/production/routes.py` `_move`, which drives `/produccion/<id>/advance` and `/undo` through the same `advance_order`/`revert_order`. So voiding added inside `revert_order` also covers the Jinja undo.
- **Uploads**: `app/shared/uploads.py` has `MAX_SIGNATURE_BYTES` (200 KB), `PNG_MAGIC`, `UploadError` (Spanish message), `_store` (random `uuid4` hex name) and `resolve_upload_path`. `send_stored_file(name, mimetype)` serves a file inline with `nosniff` and `no-store`, and gives 404 when the file is missing. `save_signature_png` takes a data URL (public declaration form) and skips blank detection because there is no imaging dependency: `requirements.txt` has no Pillow. `save_photo` shows the `file_storage.stream.read(MAX + 1)` pattern.
- **Shared API helpers**: `app/shared/api.py` provides `error_response`, `field_error_response` (400 `invalid_fields` with per-field messages), `http_error_response` and `ErrorResponse`. `app/shared/auth.py` provides `permission_required(*codes)` (any of the codes), `has_permission` and `signed_in_user`. Permission codes (`app/auth/permissions.py`): `production.view`, `production.deliver`, `records.view`.
- **Download endpoint precedent**: `app/declarations/api.py` (binary `200` declared with `_file(...)`, `no-store`, `send_stored_file`).
- **Delete and replace**:
  - `app/orders/routes/records.py` `records_delete` calls `orders_repository.delete_order`. `_record_detail_error(order_id, error)` re-renders the record detail with an error and a 400.
  - `app/orders/service.py` `replace_order` deletes every order under the number through `orders_repository.delete_order` (`app/orders/repository/orders.py`). It is called from `app/orders/routes/ingest.py` (the `replace_order` form branch, which also calls `resolve_or_create_customer` on the same `conn` first).
  - `production_order_events` cascades on delete. The new FK is `RESTRICT`, so today these paths would raise a 500.
  - `app/orders/` must not query `order_deliveries` directly. It calls `app.production.service`, and `app/production/service.py` imports only the production repository, so there is no cycle.
- **Schema**: `init.sql` (the `INSERT INTO schema_migrations` list ends at `0020_fill_customer_document_type.sql`) and `app/migrations/`. The latest is `0020`, so this migration is `0021_order_deliveries.sql`; `0019_refresh_tokens.sql` shows the idempotent style. Tests:
  - `tests/conftest.py` `TABLES`
  - `tests/test_schema_migrate.py`: the table list at line ~109, `_0019_SQL`-style constants, the "safe to apply twice" tests and `test_migrated_old_schema_matches_fresh_init_sql`
- **Tests**:
  - `tests/api/test_production_api.py` (helpers `api_login`/`api_post`/`XHR` in `tests/api/_helpers.py`, users `TEST_USERNAME` admin, `PRODUCCION_USERNAME`, `PUNTO_VENTA_USERNAME`)
  - `tests/web/test_uploads.py` (sets `UPLOADS_DIR` per test)
  - `tests/web/test_records.py` `TestRecordsDeleteRoute`
  - `tests/core/test_ingestion.py` (`replace_order`)
  - `tests/web/test_production.py`
- **Docs**:
  - `docs/DATABASE.md`: diagram, per-table section, quirk "Orders from before `0016` appear as `delivered`"
  - `docs/WEB.md`: "Production endpoints" table
  - `docs/DOMAINS.md`: `app/production/repository.py` and service sections
  - `docs/MIGRATION_PLAN.md`: "Delivery signature", Phase 4 item 5, Phase 5
  - `docs/BACKUPS.md`: uploads volume line
  - `docs/PRODUCTION.md`: the board's steps

## Requirements
1. **Migration.** Add `app/migrations/0021_order_deliveries.sql`. It creates `order_deliveries` exactly as the issue gives it: `id SERIAL PRIMARY KEY`, `production_order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE RESTRICT`, `received_by_name TEXT NOT NULL`, `received_by_document TEXT`, `signature_key TEXT NOT NULL`, `delivered_by INTEGER REFERENCES users(id)`, `delivered_at TIMESTAMP NOT NULL DEFAULT now()`, `voided_at TIMESTAMP`, `voided_by INTEGER REFERENCES users(id)`. It also creates a partial unique index `order_deliveries_active_order_idx ON order_deliveries (production_order_id) WHERE voided_at IS NULL`.
   - Use `IF NOT EXISTS` so the migration is safe to re-run, with a header comment like `0019`.
   - `init.sql` gets the same end schema, placed after `production_orders` and `users`, and `('0021_order_deliveries.sql')` in the `schema_migrations` list.
   - `order_deliveries` is added to `TABLES` in `tests/conftest.py` and to the table list and an apply-twice test in `tests/test_schema_migrate.py`.
2. **Repository** (`app/production/repository.py`). Add functions to:
   - insert a delivery
   - read the active (non-voided) delivery of an order, joining `users` for the deliverer's username
   - void the active delivery (`voided_at = now()`, `voided_by`)
   - tell whether an order has any delivery row, active or voided

   None of them commits.
3. **Signature upload helper** (`app/shared/uploads.py`). Add `save_signature_file(file_storage) -> str`. It reads at most `MAX_SIGNATURE_BYTES + 1` bytes and raises `UploadError` (Spanish, tú form) when the file is missing or empty, over the cap, or not a real PNG. It stores the file with `_store(content, "png")` and returns the random name.
   - **Real PNG**: the bytes start with `PNG_MAGIC`, the IHDR can be parsed, the image is 8-bit and non-interlaced with colour type 0, 2, 4 or 6, width and height are each between 1 and 2000, and the concatenated IDAT data decompresses with `zlib` to exactly the expected size.
   - **Blank**: decode the scanlines with the stdlib (undo the PNG row filters). The file is blank when every pixel is fully transparent or every pixel has the same value. A blank file is refused with its own message (for example "La firma está en blanco. Pide a quien recibe que firme de nuevo.").
   - Don't add an imaging dependency. `save_signature_png` (the data-URL path of the public form) is not changed.
4. **Service** (`app/production/service.py`). Add `deliver_order(conn, order_id, user_id, *, expected_status, received_by_name, received_by_document, signature_key)`.
   - It reuses `_move_order` from `ready` to `delivered`. `expected_status` must be `ready`, otherwise it raises `ValueError` with `MSG_STATUS_CHANGED` or `MSG_ALREADY_DELIVERED`.
   - Then it inserts the delivery row. Both writes go through the caller's `conn`, so they share one transaction.
   - `revert_order` voids the active delivery row (same `conn`, `voided_by = user_id`) when it moves `delivered -> ready`. The PNG file is never deleted.
   - Add `has_delivery(conn, order_id) -> bool` and `MSG_DELIVERED_WITH_SIGNATURE = "Este pedido ya se entregó con firma; no se puede eliminar."` for the orders domain.
   - `advance_order` itself stays unchanged, so the Jinja advance keeps working.
5. **`POST /api/production-orders/{order_id}/delivery`** (`app/production/api.py`), `multipart/form-data` with:
   - `received_by_name`: required, trimmed, not blank, at most 120 characters
   - `received_by_document`: optional, trimmed, blank means `null`, at most 30 characters
   - `signature`: a PNG file, required
   - `expected_status`: required

   The body is declared in the contract as a component schema plus `requestBody`, like `_EVENT_BODY`.
   - **Permission**: `@permission_required(*STEP_PERMISSIONS)`, then `service.may_advance(STATUS_READY, perms)` (403 otherwise). The shared `X-Requested-With` check applies.
   - **Order of checks**: X-Requested-With, token, permission, order exists (404), fields (400 `invalid_fields` through `field_error_response`, one Spanish message per bad field: name, document, and the signature's `UploadError` text), then the service (409 `status_changed` `StatusConflictResponse` with `current_status` when the order is not in `ready` or `expected_status` is stale).
   - **Order of writes**: the file is stored only after the fields pass. The delivery row and the `delivered` event commit in one transaction. If the service refuses, or the partial unique index raises `UniqueViolation`, nothing is committed, the stored file is removed, and the answer is 409 `status_changed`.
   - **Success**: `201` with the order as `GET /{id}` answers it, including `delivery`. Log it like the events endpoint does.
6. **`POST .../events`**: with `type: "advance"` and `expected_status: "ready"`, after the step-permission check and before the service, answer `409` `StatusConflictResponse` with `code: "signature_required"`, `message: "Para entregar el pedido se necesita la firma de quien recibe."` and `current_status` set to the order's status now. Nothing is written. Undo is unchanged apart from Requirement 4's voiding. The Jinja `/produccion/<id>/advance` must stay unchanged.
7. **Detail `delivery` block.** `ProductionOrderOut` gains `delivery: ProductionDeliveryOut | None`, where `ProductionDeliveryOut` has `legacy: bool`, `received_by_name: str | None`, `received_by_document: str | None`, `delivered_at: datetime | None`, `delivered_by: str | None` (username) and `has_signature: bool`. The value depends on the order:
   - Status `delivered` with an active row: `legacy: false` and the row's data, with `has_signature: true`.
   - Status `delivered` with no active row (delivered before this feature, or through the Jinja advance): `legacy: true`, the other fields `null` and `has_signature: false`.
   - Any other status: `null`.

   The `events` and `delivery` responses use this through `_order_out`.
8. **`GET /api/production-orders/{order_id}/delivery/signature`**: `@permission_required("production.view", "records.view")`. It streams the active delivery's PNG through `send_stored_file(key, "image/png")`, inline with `nosniff` and `no-store`. It answers 404 `not_found` for an unknown order, an order without an active delivery, or a file missing from disk. In the contract the 200 is declared as binary `image/png`.
9. **Delete and replace guards.**
   - `records_delete` calls `production_service.has_delivery` before deleting. When it is true, nothing is deleted and the route answers `_record_detail_error(order_id, MSG_DELIVERED_WITH_SIGNATURE)` (400).
   - `replace_order` checks every order it would delete and raises a dedicated `ValueError` subclass (for example `OrderDeliveredError`) with that message before deleting anything.
   - The `/ingest` replace branch catches it and shows it as the page `error` with the sticky header and lines. Nothing is written in that request: no customer is created and no declaration is marked attended.
10. **Contract and client.** Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`), and commit both.
11. **Tests.**
    - `tests/api/test_production_api.py`:
      - delivery success from `ready`: 201, row present, `delivered` event last, `delivery` block in the body, file in `UPLOADS_DIR`
      - 409 from `pending`, `in_progress` and `delivered`, and with a stale `expected_status`, each with no row and no file left
      - 400 for a missing or blank name, a missing signature, a non-PNG, an oversize file and a blank PNG
      - 403 for `PRODUCCION`/`PUNTO_VENTA` users without `production.deliver` or `production.manage` (use whichever seeded user lacks both; otherwise strip the permission in the test), and without `X-Requested-With`
      - 401 without a token, 404 for an unknown order
      - 409 `signature_required` on `advance` from `ready`
      - undo voids the row (`voided_at`/`voided_by` set, file kept) and a second delivery then succeeds
      - the legacy detail (an order set to `delivered` without a row reports `legacy: true`), and `delivery: null` for other statuses
      - signature download: 200 `image/png` for `production.view` and for a `records.view`-only user, 404 without an active delivery, 401, 403
    - `tests/test_schema_migrate.py`: the migration applies twice, and the partial unique index rejects a second active row for one order while allowing one once the first is voided.
    - `tests/web/test_uploads.py`: `save_signature_file` accepts a small non-blank PNG built with `zlib`/`struct` in the test, and rejects an empty file, an oversize file, a non-PNG, a corrupt IDAT and an all-transparent or single-colour PNG.
    - `tests/web/test_production.py`: the Jinja undo of a signed delivery voids the row, and the Jinja advance from `ready` still works.
    - `tests/web/test_records.py` and `tests/core/test_ingestion.py` (or the ingest route tests): delete and replace are refused with the message, the order is still there and no 500 occurs. The guard covers a voided row too.
12. **Docs.**
    - `docs/DATABASE.md`: the new table section, the diagram edges (`production_orders` and `users` to `order_deliveries`), a note that `delete_order`/`replace_order` refuse orders with a delivery row, and the legacy meaning in the "before `0016`" quirk.
    - `docs/WEB.md`, "Production endpoints": the two new rows, the `delivery` key in the detail, `signature_required` on events, and the check order.
    - `docs/DOMAINS.md`: the new repository and service functions and `save_signature_file`.
    - `docs/PRODUCTION.md`: undo voids the signed delivery, delete is refused, and the Jinja advance is unsigned until the board task.
    - `docs/MIGRATION_PLAN.md`: Phase 4 item 5 says the delivery API is done and the screens remain. Phase 5 lists `order_deliveries.signature_key` among the keys to copy and verify.
    - `docs/BACKUPS.md`: the uploads line mentions delivery signatures.

## Acceptance criteria
1. `app/migrations/0021_order_deliveries.sql` exists. `init.sql` has the same `order_deliveries` table and index and lists `'0021_order_deliveries.sql'`. `pytest tests/test_schema_migrate.py` passes, including the fresh-vs-migrated schema comparison and a test that inserting two `voided_at IS NULL` rows for one order raises `UniqueViolation`.
2. `pytest tests/api/test_production_api.py -k delivery` passes. As admin, a multipart POST with a non-blank PNG, a name and `expected_status=ready` to a `ready` order answers 201 with `status: "delivered"`, the last event `ready -> delivered` and `delivery.legacy == false`. One `order_deliveries` row exists with `voided_at` NULL and a `signature_key` file present in `UPLOADS_DIR`.
3. The same POST against a `pending`, `in_progress` or `delivered` order, or with a stale `expected_status`, answers 409 `status_changed` with `current_status`. No row is written and no new file remains in `UPLOADS_DIR` (tested).
4. A POST with a blank name, no signature, a non-PNG file, a file over 200 KB or a blank (all-transparent) PNG answers 400 `invalid_fields` with a Spanish message on the matching field (tested).
5. Without `production.manage`/`production.deliver` the POST answers 403 `forbidden`, without `X-Requested-With` it answers 403 `missing_requested_with`, without a token 401, and for an unknown order 404 (tested).
6. `POST /api/production-orders/{id}/events` with `{"type": "advance", "expected_status": "ready"}` on a `ready` order answers 409 with `error.code == "signature_required"` and `error.message == "Para entregar el pedido se necesita la firma de quien recibe."`, and the order stays `ready` (tested). Advancing `pending` and `in_progress` still answers 200.
7. Undo (`{"type": "undo", "expected_status": "delivered"}`) on a signed order answers 200 with `status: "ready"` and `delivery: null`. The row has `voided_at` and `voided_by` set and the file still exists. A second delivery POST then answers 201 (tested). The Jinja `POST /produccion/<id>/undo` also voids the row (tested in `tests/web/test_production.py`).
8. `GET /api/production-orders/{id}` for an order moved to `delivered` without a delivery row (through `set_production_status` or the Jinja advance) answers `delivery: {"legacy": true, ...}` with the other fields null. A `ready` order answers `delivery: null` (tested).
9. `GET /api/production-orders/{id}/delivery/signature` answers 200 `image/png` with `Cache-Control: no-store` and `X-Content-Type-Options: nosniff` for a user with `production.view` and for one with only `records.view`. It answers 404 when the order has no active delivery, 401 without a token and 403 with neither permission (tested).
10. The Jinja `POST /produccion/<id>/advance` from `ready` still moves the order to `delivered` with no signature (existing tests in `tests/web/test_production.py` pass unchanged, plus one asserting it).
11. `POST /records/delete` for an order with a delivery row (active or voided) answers 400, the page contains "Este pedido ya se entregó con firma; no se puede eliminar.", and the order and its plates still exist. `replace_order` on such an order number raises the dedicated error and the `/ingest` replace shows the same message with no 500 and nothing written (tested).
12. `tests/web/test_uploads.py` covers `save_signature_file`: it accepts a valid non-blank PNG and rejects an empty file, an oversize file, a non-PNG, a corrupt PNG and a blank PNG.
13. `openapi.json` contains `/api/production-orders/{order_id}/delivery` (`multipart/form-data` request body) and `/api/production-orders/{order_id}/delivery/signature`, and `ProductionOrderOut` has `delivery`. `tests/api/test_openapi.py` passes and `cd frontend && npm run gen:api:check` passes.
14. `docs/DATABASE.md` has an `### \`order_deliveries\`` section. `docs/WEB.md` "Production endpoints" lists both new endpoints and `signature_required`. `docs/MIGRATION_PLAN.md` Phase 5 mentions `order_deliveries.signature_key`. `docs/BACKUPS.md` mentions delivery signatures.

## Out of scope
- Any screen: the signature pad, the delivery panel and the Next board, and any change to Jinja templates or to the Jinja `/produccion/<id>/advance` behaviour.
- A delivery block in an orders/records detail API, which does not exist yet. The orders migration task adds it.
- Showing the delivery in a PDF, or in the customer portal.
- Adding Pillow or any other imaging dependency, and changing `save_signature_png` or the public declaration form.
- Deleting signature files on void, or any cleanup of stored files.
- Phase 5 storage work (MinIO/S3). Only the docs mention the new key.
- Editing an applied migration, or touching `factory/checks.sh` or `factory/config.json`.

## Assumptions
- The migration is `0021`, not the issue's `0020`, because `0020_fill_customer_document_type.sql` already exists (intake's rescope).
- `delivery` is one model with a `legacy` flag that is always present, rather than two shapes (`{"legacy": true}` versus the full object). One shape is simpler for the typed client and still carries `legacy: true` as the issue asks.
- `delivered_by` is the deliverer's username, not a user id, to match `events[].username` and avoid a second lookup on the client.
- The `signature_required` 409 reuses `StatusConflictResponse` (adding `current_status`), so the events endpoint keeps a single 409 model. It is a superset of the issue's `{code, message}`.
- The check runs on the posted `expected_status == "ready"` after the step-permission check, the same input every other step decision uses.
- "Not blank" is checked with a stdlib PNG decoder limited to 8-bit, non-interlaced, greyscale/RGB(A) images up to 2000x2000. A browser canvas always produces that format, and the limit bounds decompression. Other PNGs are refused as invalid.
- The name is limited to 120 characters and the document to 30. These are defensive bounds the issue doesn't set; names and Colombian documents fit well within them.
- The replace guard uses the same Spanish message as delete ("...no se puede eliminar."), as the issue says. Replacing deletes the old order.
- The signature endpoint serves only the active delivery's file. Voided signatures stay on disk for audit but have no download endpoint yet, because no screen needs one.
