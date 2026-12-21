ESCALATE

## Summary

- Adds INGSE's review API for customer pedidos (`/api/customer-pedidos`: tabs with counts, a detail with checks, the estimated value and the audit, and the return with a note), and lets the point of sale draft and save an order from a customer pedido.
- `POST /api/orders` with `customer_pedido_id` locks the pedido, creates the order and attends the pedido in one transaction. A second try answers 409 and creates no order.
- One round: the gate passed (CI green on 0ea4cda) and the code and security reviews passed with no findings.
- I recommend holding it for a person's check: it puts new endpoints behind a permission, shows tariff-based estimates, and changes the repo's no-comments checker.

## Why

Every acceptance criterion has a test in `tests/api/test_customer_pedidos_api.py` that passed in CI. I checked criterion 8 myself: `app/orders` has no import of `app.portal`; the one mention is a docstring. The change stays inside intake's scope, with no migration and no screens. It does touch permissions, shows tariff-based values, and changes `scripts/check_new_comments.py`, which `factory/checks.sh` runs, so a person should confirm those three points before merging.

## Acceptance criteria

1. List by tab with the three counts, open pedidos never shown, unknown tab 400: met (`TestList`, CI).
2. Detail with the other-order flag, the format flag, tariff × quantity (null without a tariff), the total and audit usernames; 404 for open and unknown ids: met (`TestDetail`).
3. Return needs a non-blank note (400), records `returned_by` and the note, a second return is 409, the portal then shows "Devuelto para corregir": met (`TestReturn`).
4. Draft from a customer pedido (lines, customer, payment method, tariff, `customer_pedido_id`); 409 for returned or attended; 404 for unknown: met (`TestDraft`).
5. `POST /api/orders` with `customer_pedido_id` attends the pedido (`production_order_id`, `attended_by`), it is listed under `attended`, and the portal shows "Recibido · pedido 4123": met (`TestAttend`).
6. A second save is 409 with no new order; with `declaration_id` or `replace` 400; a returned pedido 409: met (`TestAttend`).
7. 401, 403 `forbidden`, 403 `portal_user` and the CSRF 403: met (`TestAccess`, `test_without_the_csrf_header_is_403`).
8. Import boundaries hold: met, checked by hand (`rg "app.portal" app/orders` finds only a docstring) and by `tests/test_import_boundaries.py`.
9. Contract and client current: met (`test_openapi.py` and `npm run gen:api:check` in CI).
10. `docs/WEB.md` and `docs/CUSTOMER_PORTAL.md` describe the endpoints: met (new "Customer pedido staff endpoints" section; the order-draft and order rows updated; `docs/DOMAINS.md` too).

## For the human

Recommendation: don't merge yet

Please confirm these points first:

1. **Permissions.** The three new endpoints require `customer_pedidos.review`. Drafting and saving an order from a customer pedido keep `orders.capture`, so a role with `orders.capture` alone can read a sent pedido's customer and lines through `POST /api/order-drafts`. Today both permissions belong to `admin` and `point_of_sale`. Is that split right? Files: `app/portal/staff_api.py`, `app/orders/drafts_api.py`.
2. **Tariffs.** The detail shows the current tariff × quantity per line, null and flagged `missing_tariff` when a type has no tariff. It only displays a value and never stores one. Is that the "valor estimado" you want staff to see? File: `app/portal/staff_service.py`.
3. **Order number.** The draft puts the portal number (`P-0001`) in `client_order_number` and leaves `order_number` for staff to type, with a notice. That number is what the customer later sees in "Recibido · pedido <n.º>". File: `app/orders/drafts.py::draft_from_customer_pedido`.
4. **Repo checker change.** `scripts/check_new_comments.py` now skips the generated `frontend/src/lib/api/schema.d.ts`. Without that, every `/api` change fails the check on openapi-typescript's generated comments.
5. **Stale docstring.** The blueprint list in `app/main.py`'s module docstring doesn't name `app/portal/staff_api.py`. Editing it would count as a new comment under the checker, so it was left as is. Accept the stale list, or allow edits to existing docstrings.

Minor reviewer notes, not blocking: an unregistered gateway would surface as 404/409 when it should fail loudly, and `customer_summaries` reads customers one by one. Neither matters with today's wiring and volumes.
