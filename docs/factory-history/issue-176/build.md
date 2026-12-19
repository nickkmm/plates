STATUS: READY

# Build: Portal API for sent pedidos, tracking and returned pedidos

## Summary
- Adds `GET /api/portal/pedidos` (`status` and `plate` filters) and `GET /api/portal/pedidos/{pedido_id}`: every sent pedido of the token's customer, with the customer-facing `state`.
- Adds the returned-pedido writes: PATCH payment method, lines POST/PATCH/DELETE, and resend with the same number. Anything that is not returned answers 409 `pedido_not_editable`.
- The production order data reaches the portal only through the new `app/orders/service.py::order_progress`. A delivery exposes only `received_by_name` and `delivered_at`.
- Contract, typed client and docs are regenerated or updated. 62 new tests. Draft PR #283.

## Changes
- `app/orders/repository/orders.py`, `__init__.py`: `OrderStatusRow` and `order_statuses(conn, order_ids)`, the number and production status of many orders in one query.
- `app/orders/service.py`: `OrderProgress` and `order_progress(conn, order_ids)`. Per existing order it returns `order_number`, `production_status`, and, for delivered orders only, `received_by_name`/`delivered_at` from `production_service.order_delivery` (None for a legacy delivery). It never includes the document, signature, `delivered_by` or `has_signature`.
- `app/portal/repository.py`: `list_sent_pedidos` gets an optional `plate`: an EXISTS filter on `plate_number`/`plate_to`, still scoped by `customer_id`.
- `app/portal/service.py`:
  - `CUSTOMER_STATES`, `CUSTOMER_STATE_LABELS`, `CustomerState` and the pure `customer_state(status, production_order_id, progress)`, which reuses `pedido_state`.
  - `InvalidFilterError`, `PedidoNotFoundError` and `PedidoNotEditableError`, with `MSG_INVALID_STATE_FILTER` and `MSG_PEDIDO_NOT_EDITABLE`.
  - `list_sent_pedidos`, `get_sent_pedido`, `update_returned_payment_method`, `add_returned_line` (line limit counted for `pedido.created_by`), `update_returned_line`, `delete_returned_line` and `resubmit_returned_pedido`.
- `app/portal/schemas.py`: `PedidoStateOut`, `PortalPedidoOut`, `PortalPedidoDetailOut`, `PortalPedidoListOut`, `PortalPedidosQuery`, `PedidoPaymentIn` (strict, forbid), `PedidoPath` and `PedidoLineOfPedidoPath`.
- `app/portal/api.py`: seven thin routes on `<int:pedido_id>` paths, so `/pedidos/open` still routes to its own view. `PedidoPaymentIn` is registered for the contract. `return_note`/`returned_at` are shown only while the pedido is returned.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts`: regenerated.
- `tests/api/test_openapi.py`: the expected operations and the FieldErrorResponse 400s for the new paths.
- `tests/api/test_portal_sent_pedidos_api.py`: new, 62 tests.
- `docs/WEB.md`: "Portal endpoints" gets a corrected intro, one row per new endpoint, and the `state` object.
- `docs/CUSTOMER_PORTAL.md`: "History and tracking", "API (sketch)" (marked implemented) and "Security".
- `docs/DOMAINS.md`: the new portal service and repository functions, `order_progress` and `order_statuses`.
- `CLAUDE.md`: the `app/portal/` bullet now covers sent and returned pedidos.

## Acceptance criteria
1. [x] The list holds every non-open pedido of customer A, alberto's included, newest first, and no open pedido. Evidence: `TestList::test_every_sent_pedido_of_the_customer_newest_first` passes.
2. [x] The state codes and labels for `pending`/`in_progress`/`ready`/`delivered` show in both the list and the detail. Pending review and returned (with its note) also show correctly. Evidence: `test_the_state_of_an_attended_pedido_follows_its_order` [4 params], `test_every_sent_pedido...` and `test_a_returned_pedido_shows_its_note` pass.
3. [x] A signed delivery gives the stored `received_by_name` and `delivered_at`. The raw list and detail text contain none of `received_by_document`, `signature_key`, `has_signature`, `delivered_by`, the document number or the signature key. Evidence: `test_a_signed_delivery_shows_only_the_receiver_name_and_date` passes. A legacy delivery gives nulls: `test_a_legacy_delivery_shows_no_receiver` passes.
4. [x] After the order is deleted the state is back to `pending_review`. Evidence: `test_deleting_the_order_makes_it_pending_review_again` passes.
5. [x] The plate filter works with a lowercase value with spaces and matches the first and last plate of a range, not its interior. Another customer's plate is never returned. Evidence: `test_the_plate_filter_matches_a_plate_or_the_ends_of_a_range` passes.
6. [x] `?status=returned` returns only returned pedidos, and `?status=bogus` answers 400 `invalid_filter` with its Spanish message. Evidence: `test_the_status_filter` and `test_an_unknown_status_is_invalid_filter` pass.
7. [x] The detail has the header, the state and the lines with warnings. Evidence: `TestDetail::test_header_state_and_lines_with_warnings` passes.
8. [x] Alberto, a colleague, can change the payment method to the canonical value, add, change and delete lines, and resubmit with the same number and `pending_review`. His open pedido is identical before and after. Evidence: `TestReturnedPedido::test_a_colleague_fixes_and_resends_it` passes.
9. [x] A submitted or an attended pedido answers 409 `pedido_not_editable` on all five writes, and its row and lines are unchanged. Evidence: `test_a_pedido_not_returned_is_not_editable` [submitted, attended] passes.
10. [x] Error cases: `empty_pedido`, bad payment method (`invalid_fields`), bad bodies (`invalid_body`), bad line fields (`invalid_fields`), and 429 `too_many_lines` at 300 lines of the creator with nothing added. Evidence: the `test_resubmitting_with_no_lines...`, `test_bad_payment_method`, `test_bad_line_bodies` and `test_the_line_limit_counts_for_the_pedidos_creator` tests pass.
11. [x] Beto gets 404 on all six endpoints for A's pedido and line, and nothing changes. Open pedidos (own and a colleague's) give 404 on every endpoint. A returned pedido's line gives 404 through `/pedidos/open/lines/{id}`. B's plate is never in A's list. Evidence: `TestIsolation`, `test_unknown_open_or_other_customers_pedidos_are_404`, `test_the_open_pedido_endpoints_refuse_its_lines` and `test_a_line_of_another_pedido_is_404` pass.
12. [x] Every endpoint answers 401 without a token and 403 for an admin or production token. Every write answers 403 `missing_requested_with` without the header. `no-store` is asserted in `_assert_error`, `_list`, `_detail` and on a 200 write. Evidence: `TestAuth` passes.
13. [x] `rg -n "app.production|production_orders|order_deliveries" app/portal` finds nothing (exit 1).
14. [x] `openapi.json` has all five new paths. `npm run gen:api:check` prints "src/lib/api/schema.d.ts matches openapi.json." and `test_openapi.py` passes.
15. [x] `docs/WEB.md` has one row per new endpoint. `docs/CUSTOMER_PORTAL.md`, `docs/DOMAINS.md` and `CLAUDE.md` mark the sent and returned endpoints as implemented.

## Validation
- `factory/bin/gate 083-add-the-portal-api --quick tests/api/test_portal_sent_pedidos_api.py tests/api/test_portal_pedidos_api.py tests/core/db/test_portal.py tests/api/test_openapi.py tests/api/test_orders_api.py tests/api/test_production_api.py -q`: PASS. Ruff, mypy (92 files) and 344 pytest tests all pass.
- `ruff check tests/api/test_portal_sent_pedidos_api.py`: pass.
- `cd frontend && npm run gen:api && npm run gen:api:check`: pass.
- `cd frontend && npm run typecheck`: pass.
- No UI was changed, so there was no dev server or browser check (the spec has no screen).

## Log
### Round 1
- Implemented the spec in two commits: the API, contract and tests, then the docs.
- The first quick gate failed `test_openapi::test_contract_has_exactly_the_expected_operations`, because the expected operations didn't list the new paths. I added them, plus the three new FieldErrorResponse 400s, to `tests/api/test_openapi.py`.
- I reworded a comment in `app/portal/service.py` that named `production_orders`, so criterion 13's `rg` finds nothing.
- The new test module defines its own `people` fixture, a copy of the one in `test_portal_pedidos_api.py`. Importing that fixture made ruff fail with F811. The module does import the helpers.
- Pushed and opened draft PR #283.
