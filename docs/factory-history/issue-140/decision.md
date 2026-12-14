ESCALATE

## Summary
- Builds the API side of #140: a new `order_deliveries` table (migration `0021`), a multipart `POST /api/production-orders/{id}/delivery` that needs a signature PNG, and a signature download.
- `advance` from `ready` through `/events` now answers 409 `signature_required`. Undo voids the signed delivery, and delete/replace refuse an order that has a delivery row.
- Round 1: `GATE: PASS` (2371 tests), and both reviews are `VERDICT: PASS` with no findings. All 14 spec criteria are met.
- Recommendation: don't merge yet. The PR adds a database migration that runs on production when it deploys. It also stores new personal data (the recipient's name, document and signature) and changes which route lets a user deliver an order. Under this project's rules, a person has to check those first.

## Why
The work is complete, in scope and well tested. The gate and both reviews pass, and my spot-checks agree with build.md. But the change adds `app/migrations/0021_order_deliveries.sql` and the matching `init.sql` block. Every push to `main` runs the migrations on production, so the project rules say not to merge until a person has checked it. It also changes the permission behaviour of a route (`/events` can no longer deliver) and stores new personal data under Ley 1581.

## Acceptance criteria
1. Migration, `init.sql` and schema tests: met. I checked that `0021` and `init.sql` define the same table and partial unique index, that the migration uses `IF NOT EXISTS`, and that `0021` is in the `schema_migrations` list. The schema tests passed in the gate.
2. Delivery success from `ready` (201, row, event, file): met (`TestDelivery` tests, gate pass).
3. 409 `status_changed` from other statuses or with a stale `expected_status`, with no row or file left: met. I read `deliver_order` in `app/production/service.py`: it rejects anything but `ready` before writing. The tests also cover the unique-index path.
4. 400 `invalid_fields` for a bad name, a missing signature, a non-PNG, an oversize file and a blank PNG: met (`test_bad_fields_are_400`).
5. 403/401/404: met (tested).
6. `signature_required` on `advance` from `ready`: met. I checked `app/production/api.py:220` and the exact message in `tests/api/test_production_api.py:460`.
7. Undo voids the row and keeps the file, then a second delivery succeeds; the Jinja undo voids too: met. I checked `revert_order`, which voids the active delivery when it undoes `delivered`.
8. Legacy detail and `null` for other statuses: met (`TestDeliveryDetail`).
9. Signature download with `no-store` and `nosniff`, for `production.view` or `records.view`: met (`TestDeliverySignature`).
10. The Jinja advance still delivers without a signature: met (existing tests unchanged, plus a new one).
11. Delete and replace guards: met. I checked the `records_delete` diff, which refuses with the Spanish message before deleting. The `replace_order` and `/ingest` paths are tested.
12. `save_signature_file` tests: met (`tests/web/test_uploads.py`).
13. `openapi.json` and the typed client are regenerated: met (`test_openapi.py` and `gen:api:check` pass).
14. Docs: met. `DATABASE.md`, `WEB.md`, `MIGRATION_PLAN.md`, `BACKUPS.md`, `DOMAINS.md` and `PRODUCTION.md` are updated.

## For the human
Recommendation: don't merge yet. The code looks correct and complete. Merge once you have checked the following:

1. **Migration on production** (`app/migrations/0021_order_deliveries.sql`, `init.sql`). It is a new table only, additive and safe to re-run. Note that `ON DELETE RESTRICT` means an order delivered with a signature can never be deleted or replaced again. The app refuses those requests with "Este pedido ya se entregó con firma; no se puede eliminar." Confirm that rule is what INGSE wants.
2. **Delivery permissions** (`app/production/api.py`). Through the JSON API, `production.manage`/`production.deliver` users can now deliver only with a signature. The Jinja `/produccion/<id>/advance` still delivers without one until the board task, so the requirement is not enforced yet for staff using the Jinja board.
3. **Personal data** (`received_by_name`, `received_by_document` and the signature PNG in the uploads volume). These are new personal data under Ley 1581. Voided signatures stay on disk with no download and no cleanup. Decide whether the data-policy notice and the retention policy need to cover them (security review notes).
4. **Optional hardening** (`app/shared/uploads.py`, `_png_rows`). A 2000x2000 RGBA signature can take seconds of pure-Python CPU per request. Only authenticated staff can reach it. If you care, lower `_MAX_SIGNATURE_SIDE` in a follow-up.
5. **Small race** (`app/orders/routes/records.py`). The `has_delivery` check and the delete run on separate connections, so a delivery created between them gives a 500 instead of the message. The window is tiny and no data is lost.

Files to look at: `app/migrations/0021_order_deliveries.sql`, `init.sql`, `app/production/api.py`, `app/production/service.py`, `app/shared/uploads.py`, `app/orders/routes/records.py`, `app/orders/service.py`, `app/orders/routes/ingest.py`, `docs/DATABASE.md`.
