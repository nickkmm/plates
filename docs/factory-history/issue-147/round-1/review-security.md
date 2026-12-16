VERDICT: PASS

## Summary
- Both endpoints check the right permission: PUT needs `orders.capture`, DELETE needs `records.delete`, the same as the Jinja routes.
- The change closes an old hole: a plate id from another order is now refused before any write, in the API and in `/records`.
- SQL stays parameterized, the body is validated by a typed model, and errors don't leak internals.
- The `X-Requested-With` check covers both methods, and the signed-delivery guard is kept for deletes.
- No secrets, business data, dependencies or migrations were added. This was a code review; I did not run the tests.

## Findings
None.

## Notes
- `app/orders/api.py` (`update_order`): the PUT returns the full `OrderOut` (customer, production events, delivery, declarations) to a user with `orders.capture` but not `records.view`. The spec accepts this and `POST /api/orders` does the same. Such a user can already read customers through `/api/customers`, and both seeded roles with `orders.capture` also hold `records.view`, so only a custom role is affected.
- Deletes write no application log line, from either door. This was already so, but a line with the username and order id would help trace who removed an order.
- `app/orders/routes/records.py` (`record_save`): `except Exception` still shows the raw exception text to signed-in staff. It was already there and the template is unchanged; the API does not do this.
