STATUS: READY

# Build: Add PUT and DELETE /api/orders/{id}

## Summary
- `PUT /api/orders/{id}` saves a whole order and answers it like `GET`; `DELETE /api/orders/{id}` removes it (204) or answers 409 for a signed delivery.
- The edit and delete rules moved from the Jinja routes into `service.update_order` and `service.delete_order`; both doors use them.
- New refusals: a plate id of another order, a repeated plate id, and a plate id with a blank type. Nothing is written in any of them.
- Contract, typed client and docs updated. Draft PR: https://github.com/nickkmm/plates/pull/258

## Changes
- `app/orders/service.py`: `OrderHeader` (base of `OrderDraft` and the new `OrderEdit`), `OrderEditLine`, `UpdatedOrder`, `OrderNotFoundError`, `_header_values` (shared with `_build_rows`), `_build_edit_rows`, `update_order`, `delete_order`, `log_updated_order`.
- `app/orders/routes/records.py`: `record_save` and `records_delete` only read the form, call the service and answer.
- `app/orders/api.py`, `app/orders/schemas.py`: the two endpoints, `OrderUpdate` and `OrderLineUpdate`.
- `app/orders/repository/orders.py`, `plates.py`: two docstrings that named `record_save` as the caller.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- Tests: new `tests/api/test_orders_edit_api.py`; new cases in `tests/web/test_records.py` and `tests/api/test_openapi.py`.
- Docs: `docs/WEB.md`, `DOMAINS.md`, `DATABASE.md`, `SIIGO_INTEGRATION.md`, `CLAUDE.md`, and the docstrings of `app/orders/__init__.py` and `app/web/app.py`.

## Acceptance criteria
Tests are in `tests/api/test_orders_edit_api.py` unless another file is named; all passed in the `--quick` run below.

1. [x] Header: `TestHeader` (ten fields, body equals the following `GET`; a save with no payment method).
2. [x] Customer: `TestCustomer`.
3. [x] Plates: `TestPlates` (in-place edit clears the flag, with reason and brand; add and remove; remove all; `is_voided` on every plate).
4. [x] Flags and inventory: `TestPlates` (duplicate flagged and saved, inventory recalculated, card linked, cleared, linked on a new line).
5. [x] Prices: `TestPrices`.
6. [x] Reposición batch: `TestPrices::test_a_reposicion_batch_gets_its_real_numbers`.
7. [x] Refusals: `TestRefusals` compares the whole order (and the other order for the foreign id) before and after.
8. [x] Foreign id in Jinja: `tests/web/test_records.py::TestSharedService::test_another_orders_plate_id_is_refused`.
9. [x] Delete: `TestDelete` (plates and events gone, declaration kept and unlinked, inventory counts the other order).
10. [x] Delivered order: `TestDelete::test_a_signed_delivery_is_refused`, active and voided.
11. [x] Access: `TestAccess` (401, both 403s and 404 for both methods).
12. [x] Shared service: `TestSharedService::test_both_doors_*` in `tests/web/test_records.py`; the `grep` for the six names in `routes/records.py` finds nothing.
13. [x] Log: `TestHeader::test_the_save_is_logged`.
14. [x] Contract: `tests/api/test_openapi.py` passed; `npm run gen:api:check` answered "schema.d.ts matches openapi.json".
15. [x] Docs: every file of requirement 16 updated; no docstring there calls the orders API read-only.

## Validation
- `factory/bin/gate 061-add-put-and-delete --quick` on `test_orders_edit_api`, `test_records`, `test_openapi`, `test_orders_create_api`, `test_orders_api`, `test_ingest`, `test_roles` and `test_csrf`: PASS (ruff, mypy, 329 passed). The two repository docstrings were edited while it ran; no code changed after it.
- `npm run gen:api`, `gen:api:check` and `typecheck` in `frontend/`: passed.
- The existing assertions in `tests/web/test_records.py` are unchanged (the diff only adds lines).
- The full suite was not run by hand: the Stop hook runs `checks.sh`.
- No page was opened in a browser: no template changed, and the Jinja behaviour is covered by the `/records` tests.

## Log
### Round 1
Built the spec. Choices the spec left open:
- On a line with an id, the order of checks is: plate of another order, repeated id, blank type, then plate formats.
- An unknown order in the Jinja save now redirects to `/records` even when the header is also invalid, because the service checks existence first.
- Saving an untouched reposición row still clears its mark, as the spec asks; it is listed as a follow-up in the PR.
