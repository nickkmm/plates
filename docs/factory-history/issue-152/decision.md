ESCALATE

## Summary
- Adds an exact `customer_id` filter to `GET /api/production-orders`. Anything that is not a whole number of 1 or more gets 400 `invalid_filter`, and a blank value is ignored.
- Adds a *Listos para entregar* section to the point of sale summary column (`/orders/new`). It lists the chosen stored customer's ready orders, and *Entregar* opens the existing `DeliveryPanel`.
- The section has its own state. The draft context, reducer and schema are unchanged.
- Gate PASS on 832244f (2611 pytest passed). All four reviews (code, security, UI, UX) are PASS with no findings.
- The factory always escalates here so a person merges. Recommendation: merge.

## Why
Every acceptance criterion is met, and the evidence in build.md and the tests is convincing. The final round's gate and all of its reviews pass, and the change stays inside intake's Scope. It adds no migration, environment variable, dependency or deploy config, and it changes no login, role, route permission, price or cuadre logic. The only reason this is ESCALATE is the project rule that a person always merges.

## Acceptance criteria
1. Exact `customer_id` filter, alone and with `status=ready`: met. I checked the diff myself: `repository.search_production_orders` adds a parameterized `o.customer_id = %s`. The pytest cases `test_customer_id_is_exact` ("ANA" against "JUANA", NULL never matches) and `test_customer_id_with_status` ran in the gate's full pass.
2. `abc`, `1.5`, `0` and `-3` give 400 `invalid_filter`, and a blank value is ignored: met. I checked `_parse_customer_id` in `app/production/service.py`, and the pytest cases cover it.
3. `openapi.json` lists `customer_id` and `gen:api:check` passes: met. Both `openapi.json` and `schema.d.ts` were regenerated, and `tests/api/test_openapi.py` passed in the gate.
4. The section shows rows with "Pedido <n.º>", `<Plate>` chips and *Entregar*: met. Covered by Vitest (the request carries `status=ready` and `customer_id`) and by Playwright.
5. Delivering closes the panel, removes the row, sends no `POST /api/orders`, keeps the draft and shows the order as *Entregada* on the board: met. Covered by Playwright (16a).
6. The section stays hidden without `production.deliver`: met. I checked the nested `<Can>` in `order-summary-panel.tsx`, and Playwright and Vitest cover it.
7. Hidden with no customer, a new customer or an empty list, with no request without a stored customer: met. Covered by Vitest. `ReadyOrdersSection` returns null when there is no customer id.
8. The error line and *Reintentar* refetch: met. Covered by Vitest.
9. Storybook has all 7 states: met (`ready-order-list.stories.tsx`).
10. axe is clean in light and dark: met. Playwright passed.
11. The draft context, reducer and schema are unchanged: met. I checked that `git diff --stat` on those paths is empty.
12. The docs describe the filter and the section: met (`docs/WEB.md`, `docs/PRODUCTION.md`, `docs/FRONTEND.md`).
13. The PR description has the Review checklist and the improvements: met, according to build.md. I did not read PR #270's body myself.

## For the human
Recommendation: merge

- None of this project's hold triggers apply: there is no migration, environment variable or Docker/CI change, and no change to auth, roles, route permissions, prices, the declaration form or cuadre. The `<Can>` wrappers only hide UI. The list and delivery endpoints keep their server-side `permission_required` checks, and this branch does not change them.
- Before merging, check PR #270's description for the Review checklist (criterion 13). I took it on build.md's word.
- An optional live check that the UI reviewer flagged: open `/orders/new` with a stored customer that has ready orders, at 375 and 1280 px in light and dark, and look at the spacing and whether the yellow plate chips compete with *Guardar pedido*.
- An optional follow-up, not a blocker: in `app/production/service.py`, `_parse_customer_id` gives a 500 instead of a 400 for a digit string longer than 4300 characters, because of Python's int-conversion limit. A length cap would fix it. Only logged-in `production.view` users can reach it, and it leaks nothing.
- Files to look at: `app/production/service.py`, `app/production/repository.py`, `frontend/src/features/orders/components/ready-orders-section.tsx`, `frontend/src/features/orders/components/ready-order-list.tsx`, `frontend/src/features/orders/components/order-summary-panel.tsx`, `frontend/e2e/orders-new.spec.ts`.
