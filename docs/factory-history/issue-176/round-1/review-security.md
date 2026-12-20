VERDICT: PASS

## Summary
- Adds the customer-side sent pedidos API under `/api/portal`: list (`status`/`plate` filters), detail, and the fix and resend of a returned pedido.
- Every new route is `@portal_required`; the customer id comes only from the token, and every read and write goes through `get_pedido`/`_VISIBLE`, which is scoped by `customer_id`. Open pedidos, unknown ids and other customers' pedidos all answer the same 404.
- Delivery data is reduced to `received_by_name` and `delivered_at` in `order_progress`. The document number, signature, `delivered_by` and `has_signature` never reach the response, and a test checks the raw response text for them.
- All SQL is parameterized (the plate EXISTS filter and `order_statuses` with `ANY(%s)`). No new dependencies, secrets or migrations.

## Findings
None.

## Notes
- The repository write helpers (`update_payment_method`, `add_lines`, `update_line`, `delete_line`, `submit_pedido`) check `_VISIBLE` and `_EDITABLE` themselves. The service-level checks (`_returned_pedido`, `_check_returned_line`) therefore only add the 404/409 split and the line-belongs-to-pedido check, and a race between the check and the write cannot reach another customer's data or an open pedido. If the pedido changes between the two, the write fails closed with 409.
- The line limit has a count-then-insert race for concurrent POSTs (`_check_line_limit` before `add_lines`). This is the same pattern the open-pedido endpoints already use, and the overshoot is a few lines at most. It is not a regression.
- `?plate` has no length cap. It is only used as a bound equality parameter, so the only effect is a harmless query.
- By design (spec), any user of a customer can read and fix every returned pedido of that customer, including one a colleague created. Staff-only actions (`return_pedido`, `attend_pedido`) are never called from the portal.
