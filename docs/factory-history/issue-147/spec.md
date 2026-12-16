# Add PUT and DELETE /api/orders/{id}

> Issue #147: Add PUT and DELETE /api/orders/{id}

## Summary
- Specified two endpoints: `PUT /api/orders/{id}` saves a full order and returns it; `DELETE /api/orders/{id}` removes it.
- The rules move from the Jinja routes into `service.update_order` and `service.delete_order`, so both doors share one set of rules.
- Staff see the same behaviour as today, except that a save with a plate id from another order is now refused and changes nothing.
- An order delivered with a signature can't be deleted (`409`); deleting any other order unlinks its declaration and removes its production history, as today.
- One existing flaw is kept and flagged under Assumptions: saving an untouched reposición row clears its "reposición" mark.

## Context

**Edit today.** `record_save` in `app/orders/routes/records.py` (`POST /records/<id>/save`, `orders.capture`) holds the whole flow: `_order_level_fields_from_form` and `_edit_rows_from_form` parse and validate, then one transaction calls the repositories in this order:
1. `customers_repository.resolve_or_create_customer` (name only), then `orders_repository.update_order` with that `customer_id` (it also relinks ownership cards).
2. `orders_repository.delete_plate` for each existing plate not submitted.
3. Per line, after `normalize_row`: `update_plate_full` for a line with an id, `insert_plate` for one without (price sent, else `pricing_repository.current_prices`; duplicate flag from `find_duplicate_plate_numbers`).
4. `inventory_repository.recalc_inventory`, commit.

Any exception re-renders the page with `Error: <message>` and 400 (`_record_detail_error`). An unknown order redirects to `/records`.

**Price and ownership.** `update_plate_full` (`app/orders/repository/plates.py`) takes no price: `_resnapshot_unit_price` keeps the stored one unless the plate type changes. It updates by plate id alone, so a forged id can edit another order's plate.

**Delete today.** `records_delete` (same file, `records.delete`) refuses an order for which `production_service.has_delivery` is true (an active or voided `order_deliveries` row) with `MSG_DELIVERED_WITH_SIGNATURE`. Otherwise it calls `orders_repository.delete_order` (plates, then the order) and `recalc_inventory`. The foreign keys in `init.sql` do the rest: production events `ON DELETE CASCADE`, declarations `ON DELETE SET NULL`, deliveries `ON DELETE RESTRICT`.

**Pattern to follow (#146).**
- `app/orders/service.py`: `create_order` takes a dataclass draft of typed text, runs on the caller's `conn`, never commits, and raises `OrderValidationError` (`message`, `fields`) or `OrderDeliveredError`. Helpers: `_validate_order_header`, `_text`, `_line_plate`, `DRAFT_HEADER_FIELDS`, `log_created_order`.
- `app/orders/api.py`: `create_order` validates the body by hand so a bad one answers `invalid_body`; the body model is registered in `bp.components_schemas`; `_draft_text` and `_order_out` are reusable. `get_order` shows the `404` (`http_error_response(404)`).
- `app/auth/roles_api.py`: the `204` delete pattern.
- `app/shared/api.py`: error bodies and the `X-Requested-With` check.

**Tests.** `tests/web/test_records.py` (save, POS fields, delete and ownership-card classes), `tests/api/test_orders_create_api.py`, `tests/api/_helpers.py`, `tests/api/test_openapi.py` (expected operations and error schemas).

There is no UI work in this job.

## Requirements

### Service (`app/orders/service.py`)
1. `update_order(conn, order_id, ...)` and `delete_order(conn, order_id)` are the only entry points the routes use to edit or delete an order. Both run on the caller's connection and never commit. `update_order` takes a dataclass of typed values (header, `is_voided`, lines with an optional plate id), in the style of `OrderDraft`.
2. An unknown order raises a new `OrderNotFoundError` from both functions, before any other check.
3. `update_order` runs every check before its first write, and raises `OrderValidationError` at the first failure. Line keys are `lines.<i>.<field>`, `i` being the 0-based position in the submitted lines, skipped lines included.
   - Header: `_validate_order_header` (`requested_by` without digits, `order_date` not in the future). `payment_method` is optional; payment method, receipt type and reason go through `normalize_choice`, so an unrecognized value is stored as null, as today.
   - Line format: `plate_number` and `plate_to` go through `_line_plate`.
   - A line with no id and a blank `plate_type` is skipped. A line with an id and a blank `plate_type` is refused on `lines.<i>.plate_type`: «Elige el tipo de placa.»
   - An id that isn't a plate of this order is refused on `lines.<i>.id`: «Esta placa no pertenece a esta orden. Recarga la página e intenta de nuevo.»
   - An id sent twice is refused on the second line's `id`: «Esta placa está repetida. Recarga la página e intenta de nuevo.»
4. The writes keep today's order and rules, as listed in Context. In particular:
   - A changed `requested_by` re-points the order and never changes a customer's own data.
   - Existing plates absent from the lines are deleted; an empty list keeps the order with no plates.
   - `is_voided` applies to every line; `is_plate_annulled` is per line.
   - A price sent for an existing plate is ignored. A new line keeps its price, or takes the current tariff when blank.
   - Duplicates are flagged, never blocked.
5. The header fields that `_build_rows` and `update_order` both normalize are built by one shared helper, not copied. `create_order` behaves exactly as before.
6. `delete_order` raises `OrderDeliveredError(MSG_DELIVERED_WITH_SIGNATURE)` when `has_delivery` is true. Otherwise it deletes the order and recalculates inventory.

### Jinja routes (`app/orders/routes/records.py`)
7. `record_save` only reads the form, calls `service.update_order`, commits, logs, and redirects or renders. `records_delete` does the same with `service.delete_order`. Neither calls a repository to validate or write, and the parsing helpers keep no business rule.
8. What staff see stays the same: the save redirects to `/records/<id>`, or to `/records` for an unknown order; any failed save re-renders with `Error: <message>` and 400; a delete redirects to `/records`, also for an unknown order; a delivered order re-renders with its message and 400.

### API (`app/orders/api.py`, `app/orders/schemas.py`)
9. `PUT /api/orders/{order_id}` needs `orders.capture`. Its body is a new Pydantic model registered in the contract like `OrderCreate`:
   - Required: `order_date`, `order_number`, `requested_by`, `is_voided`, `lines`.
   - Optional, and cleared when omitted: the ten point-of-sale header fields of `OrderCreate`.
   - Each line: `id` (null or absent for a new plate), `plate_type`, `plate_number`, `plate_to`, `quantity` (integer, at least 0, default 1), `city`, `reason`, `vehicle_brand`, `unit_price` (whole pesos, at least 0), `is_plate_annulled` (default false).
10. PUT answers:
    - `200` with the saved order as `OrderOut`, the same body `GET` returns.
    - `400 invalid_body` (`MSG_INVALID_BODY`) for a body that isn't an object or doesn't match the model.
    - `400 invalid_fields` with `fields` for an `OrderValidationError`.
    - `404` for an unknown order.
11. `DELETE /api/orders/{order_id}` needs `records.delete`. It answers `204` with an empty body, `404` for an unknown order, or `409 order_delivered` with the service's message.
12. Both answer `401` without a token, `403` without the permission and `403` without `X-Requested-With`, and document their statuses in the contract. The DELETE description in the contract states the rule: plates and production history are deleted, a linked declaration is kept and unlinked, and an order with a signed delivery (active or voided) is refused.
13. A successful save logs today's line from both doors, through one shared function: `record saved: user=<username> order_id=<id> order_number=<n>`.

### Contract, tests and docs
14. `openapi.json` and `frontend/src/lib/api/schema.d.ts` are regenerated and committed. `tests/api/test_openapi.py` covers the two operations.
15. The existing tests in `tests/web/test_records.py` pass with their assertions unchanged; new cases may be added.
16. Docs updated:
    - `docs/WEB.md`: the two new rows in "Orders endpoints", and the `/records/<id>/save` and `/records/delete` rows.
    - `docs/DOMAINS.md`: `update_order` and `delete_order` beside `create_order`, and the `has_delivery` paragraph that names `records_delete`.
    - `docs/DATABASE.md`: the lines that name `record_save` and `records_delete` as holding these rules.
    - `docs/SIIGO_INTEGRATION.md`: the lock section's references to today's edit and delete paths.
    - `CLAUDE.md`: the `app/orders/` entry.
    - Docstrings that call the orders API read-only or list only its reads and POST: `app/orders/__init__.py`, `app/orders/api.py`, `app/orders/service.py`, `app/web/app.py`.
17. The PR description lists the improvements made beyond the issue with their reasons, or says there were none. It includes the plate id checks and the reposición follow-up from Assumptions.

## Acceptance criteria
API tests go in `tests/api/` and run with `pytest` against the local Postgres (`CLAUDE.md`, "Setup for a fresh checkout").

1. **Header.** A test PUTs a changed header with all ten point-of-sale fields, gets `200`, and the body equals a following `GET`. Another saves with no payment method.
2. **Customer.** Tests show a new `requested_by` points the order to a new customer, and that an existing customer's type and phone don't change.
3. **Plates.** Tests cover editing a plate in place (its duplicate flag clears), adding one, removing one, removing all (the order stays), `reason` and `vehicle_brand`, and `is_voided` reaching every plate.
4. **Flags and inventory.** Tests cover a new line flagged as a possible duplicate and still saved, the inventory recalculated, and the ownership card linked on edit, cleared on edit and linked on a new line.
5. **Prices.** Tests show a price sent for an existing plate is ignored, a type change takes the current tariff, a new line keeps its price, and a new line without one takes the tariff.
6. **Reposición batch.** A test starts from one row with `is_batch_replacement` and quantity 3, and PUTs its id with a real number and quantity 1 plus two new lines. The order ends with three single plates, none marked as batch; the first keeps its price and the new ones follow criterion 5.
7. **Refusals.** Tests check the key in `fields` for a bad plate format, a future date, digits in `requested_by`, a blank type on a line with an id, another order's plate id and a repeated id. Each answers `400` and leaves the order, its plates and (for the foreign id) the other order unchanged. A malformed body answers `400 invalid_body`.
8. **Foreign id in Jinja.** A test in `tests/web/test_records.py` posts another order's plate id to `/records/<id>/save`, gets 400 with the message, and both orders are unchanged.
9. **Delete.** Tests show `204` with the order, plates and production events gone; a linked declaration kept with `production_order_id` null; and inventory still counting another order's plates.
10. **Delivered order.** A test for an active and a voided delivery gets `409 order_delivered`, and the order and its plates remain.
11. **Access.** For both methods, tests cover `401` without a token, `403` without the permission, `403` without `X-Requested-With` and `404` for an unknown order.
12. **Shared service.** A test replaces or spies on `service.update_order` and `service.delete_order` and shows the Jinja and API paths both call them. In `app/orders/routes/records.py`, a search for `validate_plate`, `_validate_order_header`, `update_plate_full`, `insert_plate`, `delete_plate` and `recalc_inventory` finds nothing.
13. **Log.** A test finds the `record saved` line after a PUT.
14. **Contract.** `pytest tests/api/test_openapi.py` passes with both operations listed, and `npm run gen:api:check` passes in `frontend/`.
15. **Docs.** Each file in requirement 16 describes the new functions or endpoints, and no docstring there still calls the orders API read-only.

## Out of scope
- Siigo locks (phase 8), including placeholders or hooks for them.
- Any new or changed screen, in Jinja or Next.js, and any frontend code besides the generated client.
- Schema migrations.
- New limits on which orders can be edited: a delivered order stays editable.
- Blocking duplicates or repeated order numbers on edit, or adding confirm flags to the PUT.
- `/review` routes, `replace_order`, and the rules of `create_order`.
- New pricing rules, including any for reposición batches.
- Changes to `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **The "reposición" mark is still lost on an untouched row.** Today, saving an order clears `is_batch_replacement` on any placeholder row, because the form never sends it. Intake asked for today's behaviour, so the PUT does the same and the PR lists it as a follow-up.
- **A repeated plate id is refused.** Today the second line silently overwrites the first, which loses a plate the person typed.
- **A line with an id and no plate type is refused.** Today it would delete the plate; intake deletes only plates missing from the request. The current form can't send this.
- **A plate someone else just deleted counts as not belonging to the order.** The save is refused with a reload message, where today that line is silently dropped.
- **`is_voided` is required in the PUT.** The body replaces the whole order, so a forgotten flag would otherwise un-void it.
- **The unknown-order check comes first in the service.** The API can then answer `404` whatever the fields hold; a body that doesn't match the model still answers `400` before the lookup.
- **The PUT returns the order to someone with only `orders.capture`.** The issue asks for it, and `POST /api/orders` already does the same.
- **Blank `order_number` and `requested_by` are not newly refused.** Neither today's save nor the POST refuses them on the server, and intake keeps the header rules as they are.
