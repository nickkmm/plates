STATUS: READY

# Build: Require the recipient signature to deliver an order (API)

## Summary
- New `order_deliveries` table (migration `0021`) with one active delivery per order and `ON DELETE RESTRICT`.
- `POST /api/production-orders/{id}/delivery` (multipart) delivers a `ready` order with the recipient's name, optional document and a stdlib-checked, non-blank signature PNG; `GET .../delivery/signature` downloads it.
- `advance` from `ready` through `/events` answers `409 signature_required`; undo voids the delivery (API and Jinja) and keeps the file; the detail has a `delivery` block (`legacy` for unsigned deliveries).
- `/records/delete` and the `/ingest` replace refuse an order with any delivery row with a Spanish message instead of a 500.
- Round 1: first build; contract, typed client and docs regenerated/updated. Draft PR #244.

## Changes
- `app/migrations/0021_order_deliveries.sql`, `init.sql`: the table and partial unique index `order_deliveries_active_order_idx`; `0021` added to `schema_migrations`.
- `app/production/repository.py`: `OrderDelivery`, `insert_delivery`, `get_active_delivery` (joins `users`), `void_active_delivery`, `has_any_delivery`. None commits.
- `app/production/service.py`: `deliver_order` (reuses `_move_order` ready -> delivered, then inserts the row on the same conn), `revert_order` voids the active delivery when undoing `delivered`, `has_delivery`, `MSG_DELIVERED_WITH_SIGNATURE`. `advance_order` unchanged.
- `app/shared/uploads.py`: `save_signature_file` with a stdlib PNG decoder (`_png_rows`: chunk parse, IHDR checks 8-bit / non-interlaced / colour 0,2,4,6 / 1..2000 px, bounded zlib decompress to the exact size, all five row filters undone) and `_is_blank` (all transparent or all one value). `save_signature_png` unchanged.
- `app/production/schemas.py`: `ProductionDeliveryOut`, `ProductionOrderOut.delivery`, `ProductionDeliveryCreate` (contract-only multipart body).
- `app/production/api.py`: `_delivery_out`, shared `_conflict` 409 helper, `signature_required` check in `/events`, `POST /{id}/delivery` (checks: XHR, token, permission + `may_advance(ready)`, 404, text fields, then signature stored; service refusal or `UniqueViolation` -> file removed, 409 `status_changed`; 201 with the detail, logged), `GET /{id}/delivery/signature` (`production.view` or `records.view`, `send_stored_file`).
- `app/orders/service.py`: `OrderDeliveredError`; `replace_order` refuses before deleting anything. `app/orders/routes/records.py`: `records_delete` refuses with `_record_detail_error` (400). `app/orders/routes/ingest.py`: catches `OrderDeliveredError`, shows the message with the sticky header and lines (transaction rolled back).
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- Tests: `tests/conftest.py` (TABLES), `tests/test_schema_migrate.py`, `tests/web/test_uploads.py` (PNG builder with every filter), `tests/api/test_production_api.py`, `tests/api/test_openapi.py`, `tests/web/test_production.py`, `tests/web/test_records.py`, `tests/web/test_ingest.py`, `tests/core/test_ingestion.py`.
- Docs: `DATABASE.md` (diagram, `order_deliveries` section, replace note, legacy quirk), `WEB.md` (two endpoints, `delivery` key, `signature_required`, check order), `DOMAINS.md`, `PRODUCTION.md`, `MIGRATION_PLAN.md` (Phase 4 item 5, Phase 5 key copy), `BACKUPS.md`.

## Acceptance criteria
1. [x] Migration + init.sql + schema tests: `gate --quick tests/test_schema_migrate.py` passed, including `test_migrated_old_schema_matches_fresh_init_sql`, `TestOrderDeliveries::test_0021_..._safe_to_apply_twice_directly` and `test_a_second_active_row_for_one_order_is_rejected_until_the_first_is_voided` (`UniqueViolation`).
2. [x] Delivery success: `TestDelivery::test_admin_delivers_a_ready_order_with_the_signature` (201, `delivered`, last event ready -> delivered, `legacy: false`, one row with `voided_at` NULL, file in `UPLOADS_DIR`). `pytest -k delivery` selects `TestDelivery*`; all passed.
3. [x] 409 `status_changed` with `current_status` from pending/in_progress/delivered and stale `expected_status`, no row and no file left (`test_an_order_that_is_not_ready_is_409`, `test_a_stale_expected_status_is_409`, plus the unique-index path `test_an_active_delivery_left_on_a_ready_order_is_409`).
4. [x] 400 `invalid_fields` with a Spanish message on the field for blank/missing/long name, long document, missing signature, non-PNG, >200 KB, blank PNG (`test_bad_fields_are_400`), and missing `expected_status`.
5. [x] 403 `forbidden` (custom role with only `production.view`), 403 `missing_requested_with`, 401, 404 (tested).
6. [x] `/events` advance from ready -> 409 `signature_required` with the exact message, order stays ready, for production and point of sale (`test_advance_from_ready_needs_the_signature`); pending/in_progress advances still 200.
7. [x] Undo voids the row (`voided_at`, `voided_by` = user), file kept, `delivery: null`, second delivery 201 (`test_undo_voids_the_delivery_and_a_second_delivery_succeeds`); Jinja undo voids too (`TestSignedDelivery::test_undo_voids_the_signed_delivery_and_keeps_the_file`).
8. [x] Legacy detail via `set_production_status` and `delivery: null` for other statuses (`TestDeliveryDetail`).
9. [x] Signature download 200 `image/png` + `no-store` + `nosniff` for `production.view` and for a `records.view`-only user; 404 after undo / legacy / unknown / missing file; 401; 403 (`TestDeliverySignature`).
10. [x] Jinja advance from ready still delivers unsigned: existing `tests/web/test_production.py` unchanged and passing, plus `test_advance_from_ready_still_delivers_without_a_signature`.
11. [x] `/records/delete` 400 with the message, order and plates kept, for active and voided rows (`test_an_order_delivered_with_a_signature_is_not_deleted`); `replace_order` raises `OrderDeliveredError` before deleting (`tests/core/test_ingestion.py`); `/ingest` replace shows the message, no "Error:", form kept, no new customer, nothing written (`test_replace_order_refuses_an_order_delivered_with_a_signature`).
12. [x] `tests/web/test_uploads.py` covers `save_signature_file`: valid PNG, every filter and colour type decoded, empty/missing, oversize, non-PNG, corrupt and short IDAT, palette, all-transparent and single-colour PNGs.
13. [x] `openapi.json` has both paths, a `multipart/form-data` request body and `ProductionOrderOut.delivery` (`test_delivery_takes_a_multipart_body_and_the_detail_has_the_delivery`); `tests/api/test_openapi.py` passed; `npm run gen:api:check` passed.
14. [x] Docs: `DATABASE.md` has `### \`order_deliveries\``; `WEB.md` lists both endpoints and `signature_required`; `MIGRATION_PLAN.md` Phase 5 mentions `order_deliveries.signature_key`; `BACKUPS.md` mentions delivery signatures.

## Validation
- `factory/bin/gate 047-require-the-recipient-signature --quick tests/test_schema_migrate.py tests/web/test_uploads.py`: PASS (110 passed).
- `... --quick tests/api/test_production_api.py`: PASS (97 passed).
- `... --quick tests/web/test_production.py tests/web/test_records.py tests/core/test_ingestion.py tests/web/test_ingest.py`: PASS (221 passed).
- `... --quick tests/api/test_openapi.py tests/api/test_declarations_api.py`: PASS (44 passed).
- ruff and mypy on `app/`: pass (part of every gate run).
- `frontend`: `npm run gen:api:check`, `npm run typecheck`, `npm run lint`, `npm run test -- --run` (260 passed): all pass.
- No screens changed, so no dev server / browser check was needed.

## Log
### Round 1
Implemented the spec: migration and schema, repository and service functions, the stdlib PNG check, the delivery and signature endpoints, `signature_required` on events, voiding on undo, the `delivery` detail block, the delete/replace guards, regenerated contract and typed client, tests and docs. Existing API tests that advanced `ready -> delivered` through `/events` were changed to expect `signature_required` or to use the delivery endpoint, and `DETAIL_KEYS` gained `delivery`. Field validation reports the text-field errors first and checks (and stores) the signature only once they pass, as the spec's write order requires. Opened draft PR #244.
