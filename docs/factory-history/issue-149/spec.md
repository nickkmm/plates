# Plates API for the duplicates review

> Issue #149: Add the plates API for the duplicates review

## Summary
- New `GET /api/plates?possible_duplicate=true`, `PATCH /api/plates/{id}` and `DELETE /api/plates/{id}` in the orders domain, behind `duplicates.review`.
- The edit, resolve and delete writes move into `app/orders/service.py`; the old `/review` actions call the same functions and behave as today.
- PATCH takes either edit fields or `is_possible_duplicate`, never both (`400 invalid_body`), like the declarations PATCH.
- Bad input answers a Spanish `400`, never a `500`. An old plate number that is not being changed never blocks an edit.
- No screen, no change to `/review`, no Siigo check, no migration.

## Context

**Today's flow.** `app/orders/routes/review.py` serves `GET /review` and `POST /review/update|resolve|delete`, all behind `duplicates.review`. It calls the repository directly, and update and delete then run `inventory_repository.recalc_inventory`. The template is `app/web/templates/review.html`. The route does almost no validation: an unknown type breaks the `plate_types` foreign key, and a non-numeric quantity raises. An unknown `plate_id` writes nothing and redirects.

**SQL, `app/orders/repository/plates.py`** (exported in `app/orders/repository/__init__.py`):
- `review_rows`: the flagged plates joined to their order, by plate number and order date.
- `update_plate`: writes the four fields, clears the flag, retakes the current tariff only when `plate_type` changes (`_resnapshot_unit_price`) and recomputes `ownership_card_id`.
- `resolve_plate`: clears the flag only.
- `delete_plate`: deletes, and clears the flag of the other flagged plate with that number when exactly one remains. `update_order` uses it too.
- `find_orders_for_plate` and `existing_plate_numbers`: the existing "same number, not voided" rule.

**Service, `app/orders/service.py`.** `update_order` and `delete_order` are the pattern: one function shared by the Jinja route and the API, running on the caller's connection, never committing, raising domain exceptions (`OrderNotFoundError`, `OrderValidationError` with `fields`). `_line_plate` wraps `validate_plate` as a field error. `MSG_PLATE_TYPE_REQUIRED` already exists.

**API patterns to reuse**
- `app/orders/drafts_api.py`: a second `APIBlueprint` in the orders domain, with `_no_store`, `_json`, and bodies declared for the contract only and validated by hand.
- `app/orders/schemas.py`: `PlateOrderOut` (`id`, `order_number`, `order_date`, `customer`, `production_status`).
- `app/shared/api.py`: `error_response`, `field_error_response`, `http_error_response`, and the shared `X-Requested-With` check.
- `app/shared/normalize.py`: `PLATE_TYPES`, `normalize_choice`, `clean_plate`, `validate_plate`.
- `app/inventory/service.py`: `_quantity_error` and `MAX_QUANTITY` (100,000), the precedent for quantity checks.
- `PATCH /api/declarations/{declaration_id}` (`docs/WEB.md`): the "exactly one of" body, with unknown keys refused as `invalid_body`.
- `app/web/app.py` imports, CSRF-exempts and registers each API blueprint. nginx already sends all of `/api/` to Flask.

**Tests.** `tests/web/test_review.py`, `tests/core/db/test_plates.py`, `tests/api/test_openapi.py` (explicit lists of paths and of `FieldErrorResponse` operations), `_order` in `tests/api/test_orders_api.py`, `_custom_role_user` and `_assert_error` in `tests/api/test_production_api.py`.

## Requirements

### Endpoints
1. A new module `app/orders/plates_api.py` holds an `APIBlueprint` at `/api/plates` (tag `orders`), registered and CSRF-exempted in `app/web/app.py` like the others. Every endpoint uses `@permission_required("duplicates.review")` and every response carries `Cache-Control: no-store`. Routes stay thin; the models go in `app/orders/schemas.py`.

2. **`GET /api/plates?possible_duplicate=true`** answers `200 {"items": [...]}` with every flagged plate, voided ones included, ordered by plate number, order date, then plate id.
   - Plate fields: `id`, `plate_type`, `plate_number`, `plate_to`, `quantity`, `city`, `reason`, `vehicle_brand`, `is_voided`, `is_plate_annulled`, `is_batch_replacement`, `is_possible_duplicate`.
   - `order`: a `PlateOrderOut`.
   - `collisions`: every **other** plate with `is_voided = false` and exactly the same `plate_number`, flagged or not, including one in the same order. Each has the same plate fields and its own `order`, by order date then plate id. `[]` when there is none or the plate has no number.
   - Collisions are read in one query for the whole list, not one per plate.
   - `possible_duplicate` missing or anything but `true` answers `400 invalid_filter` with a Spanish message. There is no general plate listing.

3. **`PATCH /api/plates/{plate_id}`** takes a JSON object of exactly one of two kinds, and answers `200` with the updated plate in the shape of a GET item (`order` and `collisions` included):
   - an **edit**: one or more of `plate_type`, `plate_number`, `quantity`, `is_voided`;
   - a **review mark**: only `is_possible_duplicate`, a boolean.

4. **Edit.** Fields not sent keep their stored value. The effects are those of `/review/update`: the flag is cleared (even when the values sent equal the stored ones), the price is retaken from the current tariff only if the type changes, the ownership card link is recomputed, and the inventory is recalculated. The plate row is locked (`SELECT ... FOR UPDATE`) before its stored values are merged, so two concurrent partial edits don't overwrite each other.

5. **Edit validation.** Every check runs before the first write. A failure answers `400 invalid_fields` with a Spanish message under the field's name:
   - `plate_type`: null or blank gives `MSG_PLATE_TYPE_REQUIRED`. Otherwise it must match a `PLATE_TYPES` value through `normalize_choice` (case and accents ignored, the canonical value stored); an unknown type is refused.
   - `quantity`: a JSON integer (not a boolean, string, decimal or null) from 0 to 100,000.
   - `plate_number`: null or blank clears it, as today. If its cleaned form equals the cleaned stored number, it is unchanged: the stored value is kept and the format is not checked. Otherwise it is cleaned and checked with `validate_plate` (through `_line_plate`) against the type the plate will have after the edit.
   - Changing only `plate_type`, `quantity` or `is_voided` is never refused because of the stored number.

6. **Review mark.** `false` clears the flag and `true` sets it. Nothing else changes, and the inventory is not recalculated. Repeating a mark is a `200` with no further effect.

7. **`400 invalid_body`** with a Spanish message, writing nothing, for: a body that is not a JSON object, an empty object, an unknown key, `is_possible_duplicate` together with any edit field, a non-boolean `is_voided` or `is_possible_duplicate` (null included), or a `plate_type` or `plate_number` that is neither a string nor null.

8. **`DELETE /api/plates/{plate_id}`** answers `204` with an empty body. It keeps the rules of `delete_plate` and recalculates the inventory.

9. PATCH and DELETE answer `404 not_found` for an unknown plate. PATCH and DELETE work on any existing plate, flagged or not. New messages use tú, say what happened and what to do.

### Shared service functions
10. `app/orders/service.py` gains the functions that edit, mark and delete a plate, and a `PlateNotFoundError`. They run on the caller's connection, never commit, and own the inventory recalculation. Both the API and `/review/update|resolve|delete` use them, with **one** edit write function and **one** delete function, so the later Siigo check has one place for each. `review.py` no longer calls `update_plate`, `resolve_plate`, `delete_plate` or `recalc_inventory` itself.

11. `/review` behaves as today. The new validation in requirement 5 belongs to the PATCH path and must not reject a `/review/update` that succeeds now (for example a number that doesn't fit its type). An unknown `plate_id` there still redirects to `/review`. `tests/web/test_review.py` passes unmodified.

12. SQL stays in `app/orders/repository/plates.py`, parameterized. Extend or reuse the existing functions rather than copying `update_plate` or `delete_plate`, whose rules don't change.

### Contract, tests and docs
13. Regenerate and commit `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`npm run gen:api` in `frontend/`). The contract documents both PATCH bodies and each endpoint's 400, 401, 403 and 404. Add the two paths, and PATCH's `FieldErrorResponse`, to the lists in `tests/api/test_openapi.py`.

14. Add `tests/api/test_plates_api.py`, covering the acceptance criteria below.

15. Update the docs:
    - `docs/WEB.md`: a "Plates endpoints" section, and the `/review` POST row, which now goes through the service.
    - `docs/DOMAINS.md`: the new service functions, and any repository function added or changed.
    - `docs/DATABASE.md`: the `is_possible_duplicate` row (a resolve can be undone).
    - `docs/ARCHITECTURE.md`: the orders domain paragraph.
    - `docs/SIIGO_INTEGRATION.md`, 5.7: name the service functions that plate update and delete now run through.
    - `CLAUDE.md`: the `app/orders/` entry.
    - The module docstrings that list the orders API modules: `app/orders/__init__.py`, `app/orders/service.py`, `app/orders/schemas.py`, `app/web/app.py`.

16. The build report lists each improvement made over the issue and the docs with its reason, or says there were none, so the PR description can carry it.

## Acceptance criteria
Criteria 1 to 12 are verified by tests in `tests/api/test_plates_api.py`, run with `pytest tests/api/test_plates_api.py` against the local Postgres (not skipped).

1. GET returns a flagged plate with its order and, in `collisions`, the existing unflagged plate of another order with that order's data. A flagged pair each list the other; a plate never lists itself.
2. GET leaves voided plates out of `collisions`, returns `"collisions": []` when the only other plate is voided, and returns `{"items": []}` with an empty queue.
3. GET without `possible_duplicate`, or with `false`, answers `400 invalid_filter`.
4. PATCH with type, number and quantity saves them and clears the flag, and the response matches the database. PATCH with only `quantity` leaves type, number and `is_voided` as they were.
5. PATCH `{"is_voided": true}` voids the plate. Changing `quantity` from 5 to 20 makes the category's `consumed` 20.
6. Changing `plate_type` sets `unit_price` to the new type's current tariff; changing only `quantity` keeps a `unit_price` that differs from the tariff. Changing the number recomputes `ownership_card_id`.
7. Each of these answers `400 invalid_fields` with its field and leaves the row unchanged, flag included: blank type, unknown type, quantity `-1`, `"5"`, `1.5`, `true`, `null` and `100001`, and a new number that doesn't fit its type.
8. A plate whose stored number doesn't fit its type accepts an edit of `quantity`, also when the same number is sent along. A new number typed as `abc 123` is stored as `ABC123`.
9. PATCH `{"is_possible_duplicate": false}` removes the plate from the GET list and changes no other column; `true` puts it back.
10. Each body of requirement 7 answers `400 invalid_body` and writes nothing, including `{"is_possible_duplicate": true, "quantity": 2}` and `{}`.
11. DELETE answers `204` with an empty body and removes the row. One survivor of a flagged pair loses its flag; with two flagged survivors both keep it. `consumed` goes back to 0 when the category loses its last plate.
12. Access, for all three endpoints: `401` without a token and `403 forbidden` for a user without `duplicates.review`; a custom role with only `duplicates.review` succeeds. PATCH and DELETE answer `403 missing_requested_with` without the header and `404 not_found` for an unknown id. A refused request changes nothing.
13. `pytest tests/web/test_review.py tests/core/db/test_plates.py` passes with `tests/web/test_review.py` unmodified (`git diff origin/main -- tests/web/test_review.py` is empty). A test shows that `/review/update` still saves a number that doesn't fit its type and still redirects for an unknown `plate_id`.
14. `app/orders/routes/review.py` contains no call to `update_plate`, `resolve_plate`, `delete_plate` on the repository, nor to `recalc_inventory`.
15. `pytest tests/api/test_openapi.py` passes, and `npm run gen:api:check` in `frontend/` reports no difference. `openapi.json` contains `/api/plates` and `/api/plates/{plate_id}`.
16. The docs of requirement 15 describe the new endpoints and functions.

## Out of scope
- The Next.js duplicates screen, and any change to the menu, nginx or the dashboard's `/review` link.
- Removing, redirecting or restyling `/review`, or adding validation messages to it.
- The Siigo check (phase 8).
- Migrations or other schema changes.
- New rules about which plates may be edited or deleted, such as blocking those of delivered orders.
- A general plate search, pagination or other filters on `GET /api/plates`, and a `GET /api/plates/{id}`.
- Editing other plate fields (`city`, `plate_to`, `reason`, `unit_price`, ...) through PATCH.
- Restoring a deleted plate, or changing how duplicates are detected.

## Assumptions
- **The flag and edit fields together are refused.** An edit already clears the flag, so `true` would contradict it and `false` adds nothing. The declarations PATCH does the same.
- **`/review/update` does not get the new validation.** Intake says what staff see there does not change; only the write is shared.
- **A type change is accepted when the unchanged number doesn't fit the new type.** Intake says an unchanged number must not block an edit to another field. The order edit is stricter here.
- **Quantity 0 is allowed, up to 100,000.** Today's form allows 0. The limit matches the inventory API and avoids an integer overflow, which would be a `500`.
- **An edit to a number that another plate already has is accepted and leaves the plate unflagged.** This is today's behaviour, and the response's `collisions` shows the match.
- **Prices are not in the response.** `/review` doesn't show them, and a role with only `duplicates.review` may not be allowed to see them.
- **PATCH answers with the GET item shape.** The screen can refresh the item without a second request.
- **A missing `possible_duplicate=true` is a `400`.** Silently returning the flagged list would hide a caller's mistake.
