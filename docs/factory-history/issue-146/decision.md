ESCALATE

## Summary
- The whole `POST /ingest` save flow now lives in one `app.orders.service.create_order`. The Jinja route calls it, and so does the new `POST /api/orders` (`orders.capture`), which answers 201/400/409.
- The declaration is now linked to the id of the order the call inserted, not found again by its number. Save-flow messages moved from voseo to tú.
- Gate PASS on d5c04d4 (ruff, mypy, 2574 tests). All four reviews (code, security, UI, UX) PASS with no findings.
- No migrations, env vars, Docker, CI or dependency changes. The change stays inside intake's scope.
- Factory policy escalates every job. This one also adds a route permission to the point-of-sale write path, which carries prices and customer data, so a person should check it before it is merged.

## Why
Every spec acceptance criterion is met, with tests named in build.md. I spot-checked criteria 1, 2 and 12 myself, and they hold. The gate and all reviews pass, and nothing in the change is out of scope. The project rules still require a human check before merging, because the change adds a new route permission (`POST /api/orders` behind `orders.capture`) and rewrites the money and data write path, including per-line unit prices.

## Acceptance criteria
1. `create_order` exists and ingest.py no longer calls the save functions: met. I checked: `def create_order` is at service.py:800, and the grep in ingest.py only finds the form field name `replace_order`, which the spec keeps unchanged.
2. The service doesn't import `app.web`, and `_validate_order_header` is gone from helpers.py: met. I checked: both greps are empty.
3. 201 with the GET shape: met, by `TestCreate::test_one_plate_answers_the_get_shape`. The body comes from `_order_out`, the same builder `get_order` uses.
4. 409 `order_number_exists`, then 201 when confirmed: met, by `TestConflicts`.
5. 409 `duplicate_plates`, then 201 when confirmed: met, by `TestConflicts`.
6. Replace merges the orders, and a delivered order gives 409 `order_delivered`: met, by tests.
7. Field errors (payment method, lines, `lines.0.city`) write nothing: met, by `TestFieldErrors`.
8. Declaration-backed order: the plates are exempt, the declaration is linked, and posting it again gives 409 `declaration_unusable`: met, by `TestDeclarations`.
9. The same-number link goes to the new order's id: met, by an API test and a direct service test. `_link_declaration` links by the inserted id and rolls back if the declaration was attended meanwhile.
10. Parity between `/ingest` and the API: met, by `TestParity::test_ingest_and_the_api_save_the_same_rows`.
11. 401, 403, and 403 without the header: met, by `TestAccess`.
12. No voseo left in the save flow: met. I checked: the grep over app/orders and app/web/helpers.py is empty.
13. The existing test_ingest.py cases still pass: met. Full suite green, and only the reworded strings changed.
14. openapi.json has the POST, and the client is regenerated: met. The openapi test passes, and build.md reports `gen:api:check` passing.
15. docs/WEB.md and CLAUDE.md are updated: met. Both are in the diff.

## For the human
Recommendation: merge, once you have checked the points below.

All automated criteria pass. The project rules ask for a person's check because this change:
- adds a route permission on a write endpoint: `POST /api/orders` is behind `orders.capture`, the same permission as `POST /ingest`. Confirm that point-of-sale users should be able to create orders through the API as well as through the form.
- rewrites the point-of-sale save path, which carries per-line unit prices, customer data and the declaration links. Merging deploys straight to production.

What to check:
- `app/orders/service.py` (`create_order`, `_build_rows`, `_blocking_duplicates`, `_link_declaration`): the checks should run in today's order, and the declaration link should use the inserted id.
- `app/orders/routes/ingest.py`: the thin caller should still give the same banners, keep the form filled in after a refusal, and keep the confirm and *Reemplazar* buttons. A quick manual pass on /ingest is worth doing: save an order, trigger a duplicate and confirm it, and try a declaration-backed order.
- `app/orders/api.py` and `app/orders/schemas.py`: the new endpoint and its 409 bodies.
- The copy changes from voseo to tú: the validation banners on /ingest now read, for example, "Elige una forma de pago." and "Agrega al menos una placa.", without the old "Error: " prefix.
- Optional follow-ups from the reviews: put a `max_length` on the `OrderCreate` strings and the `lines` list. Some voseo is left outside the save flow (the prefill notices and the PDF and upload errors, listed in review-ux.md).
