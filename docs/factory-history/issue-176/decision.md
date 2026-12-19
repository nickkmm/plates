ESCALATE

## Summary
- Job 083 (issue #176, PR #283) adds the customer-portal API for sent pedidos: a list with `status` and `plate` filters, a detail view, the state the customer sees (from *Por revisar* to *Entregado*), and editing and resending a returned pedido with the same number.
- Order and delivery data reach the portal only through the new `app/orders/service.py::order_progress`. Customers see only `received_by_name` and `delivered_at`, never the document number or signature.
- Round 1 gate passed (2666 tests, ruff, mypy), and both reviews (code, security) are PASS with no findings. No migration, env, compose, Dockerfile, CI or dependency change.
- Every acceptance criterion is met. It is escalated because a person always merges here, and because these are new customer-facing routes whose permissions and data scoping need a human check.

## Why
The spec is fully implemented with test evidence, the gate commit (a89f65a) is the branch HEAD, and the change stays within intake's Scope (portal API, contract, client, docs, tests; no UI, no staff side). It adds seven externally reachable `/api/portal` routes that read and change customer data under `@portal_required`. That is access control and route permissions, so the project rules require a person to check it before merge.

## Acceptance criteria
1. List of every non-open pedido of the customer, newest first: met (`TestList::test_every_sent_pedido_of_the_customer_newest_first`; gate green).
2. State codes and labels for each production status, pending review and returned: met (parametrized state tests).
3. Delivered shows only receiver name and date, and no signature or document data in the raw JSON: met (raw-text test; I checked that `order_progress` copies only `received_by_name`/`delivered_at`).
4. A deleted order makes the pedido `pending_review` again: met (test).
5. Plate filter (normalized, range ends only, customer-scoped): met (test; I checked the SQL EXISTS stays inside `p.customer_id = %s` and is parameterized).
6. `status` filter and 400 `invalid_filter`: met (tests).
7. Detail with header, state and lines with warnings: met (test).
8. A colleague edits and resends a returned pedido with the same number, and the open pedido is unchanged: met (test).
9. 409 `pedido_not_editable` on submitted or attended pedidos, nothing changed: met (test).
10. `empty_pedido`, `invalid_fields`, `invalid_body`, 429 `too_many_lines`: met (tests).
11. Cross-customer and open-pedido 404 on every endpoint: met (`TestIsolation` and related tests; the security review confirms scoping through `get_pedido`/`_VISIBLE`).
12. 401 with no token, 403 with a staff token, 403 `missing_requested_with`, `no-store`: met (`TestAuth`).
13. No `app.production` / `production_orders` / `order_deliveries` in `app/portal`: met. I re-ran the `rg` and it returned nothing.
14. `openapi.json` has the five new paths and `gen:api:check` passes: met (build log; `test_openapi.py` is in the green gate).
15. Docs (WEB.md, CUSTOMER_PORTAL.md, DOMAINS.md, CLAUDE.md): met (all four are in the diff).

## For the human
Recommendation: don't merge yet. Merge once you have checked the following. The code looks correct, but the project rules ask a person to verify new route permissions before anything deploys.

Please check:
- Every new route in `app/portal/api.py` (list, detail, PATCH, lines POST/PATCH/DELETE, submit) is `@portal_required` and takes `customer_id` only from the token.
- In `app/portal/service.py`, the returned-pedido helpers (`_returned_pedido`, `_check_returned_line`) give 404 for another customer's pedido or an open one, and 409 for submitted or attended.
- The product decision is acceptable: any user of a customer may edit and resend a colleague's returned pedido, and the line limit counts against the pedido's creator.
- Known, accepted notes from the reviews: one delivery read per delivered order in the list (N+1), and the same count-then-insert line-limit race the open-pedido endpoints already have.

Files: `app/portal/api.py`, `app/portal/service.py`, `app/portal/repository.py` (`list_sent_pedidos` plate filter), `app/orders/service.py` (`order_progress`), `app/orders/repository/orders.py` (`order_statuses`), `tests/api/test_portal_sent_pedidos_api.py`.
