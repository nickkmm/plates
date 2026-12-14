DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: yes

## Summary
- Accepted: the API side of the delivery signature (new `order_deliveries` table, delivery endpoint, signature download, undo voids the delivery, delete/replace guards).
- The dependency #139 is merged, and the production orders API from #138 (`app/production/api.py`) is the base this builds on.
- Small rescope: the migration number `0020` is already taken, so it becomes the next free one. The "orders detail" part is left out because no orders JSON API exists yet.
- Rated high risk because it adds a migration, takes file uploads and changes which steps can deliver an order.

## Scope
Build, API only (no screens):
- A new migration (next free number, `0021_order_deliveries.sql`, since `0020_fill_customer_document_type.sql` exists) that creates `order_deliveries` exactly as the issue describes. That includes the `ON DELETE RESTRICT` FK to `production_orders` and the partial unique index on `production_order_id WHERE voided_at IS NULL`. It is idempotent, mirrored in `init.sql` and its `schema_migrations` list, documented in `docs/DATABASE.md`, and added to `TABLES` in `tests/conftest.py` and to `tests/test_schema_migrate.py`.
- `POST /api/production-orders/{id}/delivery` (multipart): `received_by_name` (required, trimmed, not blank), `received_by_document` (optional), `signature` (PNG file, required) and `expected_status`. It needs the same permission as today's ready → delivered step and works only from `ready` (`409` otherwise, including a stale `expected_status`). The PNG is checked: real PNG magic, the size cap from `app/shared/uploads.py`, not empty or blank. It is stored through `uploads.py` under a random name, which becomes `signature_key`. The delivery row and the `delivered` event are written in one transaction. The response is `201` with the updated order.
- `POST .../events` with `advance` from `ready` answers `409` with code `signature_required` and the Spanish message in the issue. The Jinja `/produccion/<id>/advance` route stays unchanged.
- Undoing `delivered → ready` (API and Jinja, since both use the shared service) sets `voided_at` and `voided_by` on the active delivery row in the same transaction. The file is kept. A new delivery is then possible.
- `GET /api/production-orders/{id}` includes `delivery`:
  - for an order that is `delivered` and has an active row: `{received_by_name, received_by_document, delivered_at, delivered_by, has_signature}`
  - for a `delivered` order with no active row: `{"legacy": true}`. This covers orders delivered before the feature, and also orders delivered through the Jinja route until the board task removes it.
  - otherwise `null`.
- `GET /api/production-orders/{id}/delivery/signature` streams the active delivery's PNG (`production.view` or `records.view`). It answers `404` when there is no signature.
- `POST /records/delete` and `replace_order` check for any delivery row (active or voided) first and refuse with "Este pedido ya se entregó con firma; no se puede eliminar." instead of a 500. Both are tested.
- Regenerate `openapi.json` and the front-end client, and list `order_deliveries.signature_key` in the storage and phase-5 docs.

Left out: the delivery screens (signature pad, panel), any PDF, and the delivery block in an orders detail API. That API does not exist yet, so the orders migration task should add the block when it builds the orders detail.

## Why
`app/production/api.py` already has the order detail and the `events` endpoint with `expected_status`. `app/shared/uploads.py` already has PNG magic and `MAX_SIGNATURE_BYTES` checks and random-name storage. `production.deliver` exists in `app/auth/permissions.py`. So the request fits the existing design and fits in one PR. The plan in `docs/MIGRATION_PLAN.md`, "Delivery signature", already settles the business rules (who signs, voiding instead of deleting, the legacy label). No decision is left for INGSE, only the clash in the migration number, which is fixed by taking the next free one.
