ESCALATE

## Summary
- `PUT` and `DELETE /api/orders/{id}` work as specified; the Jinja `/records` save and delete now call the same `service.update_order` and `service.delete_order`.
- All 15 acceptance criteria are met. The gate passed (2634 tests), both reviews passed, and I found no bug.
- Saves are stricter in three cases: a plate id from another order, a repeated plate id, and an existing plate with no type are refused and nothing is written.
- The recommendation is to hold for a person's check, because the change adds permission-gated endpoints that edit and delete orders and moves the code that decides plate prices.

## Why
The code matches the spec, stays inside intake's Scope, and adds no migration, dependency or config change. The project rules still ask for a person's check when a change touches route permissions or prices, and this one does both. The hold comes from those rules, not from a defect.

## Acceptance criteria
I read the service, route and API diffs and re-ran `tests/api/test_orders_edit_api.py`, `tests/web/test_records.py` and `tests/api/test_openapi.py` on the PR commit: 98 passed, none skipped.

1. Header: met. `TestHeader` saves the ten fields, compares the body with `GET`, and saves without a payment method.
2. Customer: met. `TestCustomer` covers a new customer and an existing one keeping its type and phone.
3. Plates: met. `TestPlates` covers edit in place, add, remove, remove all, and void on every plate.
4. Flags and inventory: met. `TestPlates` covers the duplicate flag, the inventory and the ownership card links.
5. Prices: met. `TestPrices` covers all four rules. In the diff, the pricing steps are the ones the old route ran.
6. Reposición batch: met. One row of 3 becomes three single plates with the expected prices.
7. Refusals: met. Each case answers 400 and the stored order is compared before and after; in the code, every check runs before the first write.
8. Foreign id in Jinja: met. The test gets 400 with the message and both orders are unchanged.
9. Delete: met. `TestDelete` covers plates, events, the unlinked declaration and the inventory.
10. Delivered order: met. 409 for an active and a voided delivery, and the order stays.
11. Access: met. `TestAccess` covers 401, both 403 cases and 404 for both methods.
12. Shared service: met. The tests spy on both functions, and my search for the six names in `routes/records.py` found nothing.
13. Log: met. A test finds the `record saved` line after a PUT.
14. Contract: met. `test_openapi.py` passed in my run. `gen:api:check` is the builder's result; I did not re-run it, but CI's frontend job is green.
15. Docs: met. I read the changes in `WEB.md`, `DOMAINS.md`, `DATABASE.md`, `CLAUDE.md` and the API and service docstrings.

## For the human
Recommendation: don't merge yet. Merge once you have checked the two points below; I have no code change to ask for.

**Check before merging**
1. **Prices and the `/records` screen.** Nobody opened the page in a browser; only tests cover it. On a local copy, edit an order in `/records`: change a plate number (the price must stay), change a plate type (it must take the current tariff), and add a plate without a price (it must take the tariff). Then delete a test order. Code: `update_order` and `delete_order` in `app/orders/service.py`, and `app/orders/routes/records.py`.
2. **Permissions.** Confirm that `orders.capture` for PUT and `records.delete` for DELETE are what you want. They match the Jinja routes. A custom role with `orders.capture` but not `records.view` gets the full order back from a PUT, as `POST /api/orders` already does. Code: the last two endpoints in `app/orders/api.py`.

**Good to know, not blocking**
- Saving an order still clears the "reposición" mark of an untouched placeholder row. That is today's behaviour, and the PR lists it as a follow-up.
- Deleting an order writes no application log line, from either door. That was already so, but a line with the user and order id would help trace deletions.
- A comment in `app/web/templates/record_detail.html` (line 132) still names `_edit_rows_from_form`, which this PR removed.
