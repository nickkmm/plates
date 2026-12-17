DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted: a JSON API to list, edit, resolve, un-resolve and delete plates flagged as possible duplicates, as one PR.
- The orders API and its shared edit and delete services already exist, and no `/api/plates` endpoint does, so this fills a real gap.
- The current `/review` page stays and keeps working until its Next.js screen is built; this PR does not remove it.
- Today's `/review/update` has almost no validation, so "the same validation" is read as today's edit rules plus clean `400` errors for bad input.
- Risk is high because the endpoints change prices and inventory totals and delete plates permanently.

## Scope
**Built**, in the orders domain, all behind `duplicates.review`:

- **`GET /api/plates?possible_duplicate=true`** returns `{"items": [...]}` with every flagged plate, its order, and the other plates it collides with, each with its own order.
  - A collision is another non-voided plate with exactly the same plate number, whether or not it is flagged itself. The list can be empty, for example when the other plate was since voided.
  - Only the flagged list is needed; this is not a general plate search.
- **`PATCH /api/plates/{id}` with edit fields** (`plate_type`, `plate_number`, `quantity`, `is_voided`): fields not sent keep their value.
  - Same effects as `/review/update`: the flag is cleared, the price is retaken from the current tariff only if the type changes, the ownership card link is recomputed, and inventory is recalculated.
  - Invalid input gets a `400` with a Spanish message, never a `500`: a blank or unknown type, an invalid quantity, or a new plate number that doesn't fit its type. Plate numbers are cleaned and checked with the rules the order edit already uses. An old number that is not being changed must not block an edit to another field.
- **`PATCH` with `{"is_possible_duplicate": false}`** resolves the plate and changes nothing else; `true` puts it back in the queue. The spec must define what happens when the flag is sent together with edit fields.
- **`DELETE /api/plates/{id}`** returns `204` with today's rules: if exactly one other flagged plate with that number remains, its flag is cleared, and inventory is recalculated.
- An unknown plate id gets `404` on `PATCH` and `DELETE`.
- Editing and deleting go through orders service functions, which the old `/review` actions also use, so the later Siigo check has one place to live. What staff see on `/review` does not change.
- The project's API conventions, the regenerated `openapi.json` and typed client, the affected docs, and API tests: the cases of `tests/web/test_review.py`, undoing a resolve, validation errors, `401`, `403` and `404`. The existing `/review` tests keep passing.

**Left out:** the Next.js screen, removing or redirecting `/review`, the Siigo check, schema changes, and any new rule about which plates may be edited or deleted (such as blocking plates of delivered orders).

## Why
`app/orders/routes/review.py` calls the repository directly, while orders already have shared `update_order` and `delete_order` services. This work brings plates to the same shape, as planned in `docs/MIGRATION_PLAN.md` and `docs/SIIGO_INTEGRATION.md` (5.7). The rules to keep are already in `app/orders/repository/plates.py` (`update_plate`, `resolve_plate`, `delete_plate`), so no business decision is missing and it fits one PR without a migration.
