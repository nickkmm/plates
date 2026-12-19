VERDICT: PASS

## Summary
- Adds the portal sent-pedidos API: list with status and plate filters, detail, and the returned-pedido edits (payment method, lines) and resend with the same number.
- Order data reaches the portal only through the new `orders.service.order_progress`. A delivery exposes only `received_by_name` and `delivered_at`, so the import rule of `app/portal/` holds.
- Every read and write is scoped by the token's customer. Open pedidos, other customers' pedidos and unknown ids all answer the same 404, and a pedido that is not returned answers 409.
- The contract (`openapi.json`, typed client) and the docs are regenerated or updated. 62 new tests added, and the gate passed (2666 tests).

## Findings
None.

## Notes
- `order_progress` reads the delivery once per delivered order (N+1 on a long history). That is acceptable for now and the docstring says so.
- `assert delivery is not None` in `order_progress` relies on `order_delivery` always returning a value for a delivered order.
