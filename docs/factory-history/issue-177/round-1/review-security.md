VERDICT: PASS

## Summary

- All three `/api/customer-pedidos` routes are `@permission_required("customer_pedidos.review")`, which refuses portal tokens (`403 portal_user`). Tests cover 401, 403 `forbidden` (production role and a user with no permissions) and 403 `portal_user`.
- The PATCH is under the global `X-Requested-With` check, and `test_without_the_csrf_header_is_403` confirms it. `POST /api/order-drafts` and `POST /api/orders` keep `orders.capture` and the CSRF check.
- The SQL is parameterized. The f-string fragments in `app/portal/repository.py` (`_TAB_CONDITIONS`, `_TAB_ORDER`, `STAFF_TABS`) are constants, and the tab is checked against `STAFF_TABS` before it reaches the query. Ids above int4 answer 404 before any query runs.
- Open pedidos never appear in staff queries (`status <> 'open'`). The usernames come from a read-only `LEFT JOIN users`. No new logging of personal data, no new dependencies and no committed secrets.
- Customer-side portal routes are unchanged, and `attend_pedido` keeps its `status = 'submitted' AND production_order_id IS NULL` guard.

## Findings
None.

## Notes
1. `POST /api/order-drafts` with `customer_pedido_id` needs only `orders.capture`, not `customer_pedidos.review`. A user who can capture orders but not review customer pedidos can still read any sent pedido's customer and lines through the draft. The spec's Assumptions accept this as a point-of-sale action, and both permissions are seeded for `point_of_sale` and `admin`. Revisit it if the roles ever diverge.
2. Staff detail returns the customer's `document_type`/`document_number`, as the spec asks, behind the review permission and with `Cache-Control: no-store`.
