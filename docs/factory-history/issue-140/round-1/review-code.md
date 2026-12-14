VERDICT: PASS

## Summary
- Adds the `order_deliveries` table (migration 0021, init.sql, partial unique index) and the repository and service functions, with `deliver_order` and `revert_order` sharing the caller's transaction.
- `POST /api/production-orders/{id}/delivery` (multipart) and the signature download follow the spec's check order. A refused delivery removes the stored file.
- `advance` from `ready` through `/events` now answers 409 `signature_required`. The Jinja advance is unchanged, and undo voids the row on both paths.
- `save_signature_file` decodes the PNG with the stdlib and refuses blank images, bounded by the size and dimension caps.
- The delete and replace guards, the `delivery` detail block, the regenerated contract and client, the docs and the tests are all in place and match the spec.

## Findings
None.

## Notes
- `records_delete` checks `has_delivery` and deletes in two separate connections. A delivery between them would still hit the RESTRICT FK. The window is tiny and the order would already be `delivered`, so this is fine.
- The text fields are validated before the signature. A request with both a bad name and a bad signature therefore reports only the name error. This matches the spec's write order.
