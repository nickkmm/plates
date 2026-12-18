STATUS: READY

# Build: Deliver ready orders from the point of sale

## Summary
- `GET /api/production-orders` accepts `customer_id`, an exact match on `production_orders.customer_id`. Values that are not a whole number of 1 or more get 400 `invalid_filter`, and a blank value is ignored.
- The point of sale's summary column shows a *Listos para entregar* section for users with `production.view` and `production.deliver`. It lists the chosen stored customer's ready orders, and each one's *Entregar* opens the existing `DeliveryPanel`.
- The section keeps its own state (the query and the open order) and never touches the draft or saves the order.
- Tests: pytest for the filter, Vitest, Storybook stories, and Playwright with axe in light and dark.
- Round 1: first build. Draft PR #270.

## Design plan (frontend-design)
- **Colour:** tokens only. The section sits on the aside's `bg-card` (L1) with hairlines (`divide-y border-y`), the same separators as the order lines above it. Its *Entregar* buttons are ghost pills, so the yellow `primary` stays reserved for *Guardar pedido* (60-30-10: neutral card, ink text, one yellow CTA).
- **Type:** system stack. The heading is an `h3` `text-sm font-semibold`, one level under the aside's *Resumen* `h2`. Each row is "Pedido <n.º>" in `text-sm font-medium`, with the plates as `<Plate>` chips through `CardPlates`.
- **Layout (wireframe, inside the summary aside):**
```
Resumen
Cliente ............ MARIA LOPEZ
Forma de pago ...... Sin elegir
------------------------------
lines ... / Total
Listos para entregar
------------------------------
Pedido 4127              (Entregar)
[KWD91G]
------------------------------
Pedido 4133              (Entregar)
[ABC123][DEF456] y 2 placas más
------------------------------
[ Guardar pedido  Ctrl Enter ]
( Descartar borrador )
```
  The text is left-aligned and the action sits on the trailing edge (references: Item Action List, Item List with Actions, List Group Badge, Pin List from the spec).
- **Memorable element:** the yellow plate chips (`<Plate>`), which repeat the board card, so the counter and the workshop read an order the same way. There is no other decoration.
- **Template check:** no eyebrow label, no card per row, no middle-dot meta and no arrow glyphs, so I made no changes.

## Changes
- `app/production/schemas.py`: `ProductionOrderQuery.customer_id: str | None`.
- `app/production/service.py`: `_parse_customer_id` and `MSG_INVALID_CUSTOMER_FILTER` ("El cliente no es válido."). `search_orders` takes `customer_id`.
- `app/production/repository.py`: `search_production_orders(customer_id=...)` adds `o.customer_id = %s`.
- `app/production/api.py`: passes `customer_id` through, and the summary mentions it.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts`: regenerated.
- `tests/api/test_production_api.py`: `_order(customer_id=...)`, a `_customer` helper, and the exact, combined, invalid and blank `customer_id` cases.
- `frontend/src/features/production/schemas.ts` and `api/use-production-orders.ts`: `customer_id?: number` in `ProductionOrderFilters`, forwarded in the query.
- `frontend/src/features/production/index.ts`: exports `CardPlates`.
- `frontend/src/features/orders/api/use-ready-orders.ts`: `useReadyOrders(customerId)`. It is keyed under `productionKeys.list({status: "ready", customer_id})`, enabled only with an id, uses `retryUnlessClientError` and has no `keepPreviousData`.
- `frontend/src/features/orders/components/ready-order-list.tsx`: a props-only list with the loading, error and rows states, and renders nothing once it has loaded empty.
- `frontend/src/features/orders/components/ready-orders-section.tsx`: reads only `useDraftCustomer()`, holds the open order id, and keeps one `DeliveryPanel` mounted with the last order so focus returns to the row's button.
- `frontend/src/features/orders/components/order-summary-panel.tsx`: mounts the section inside `Can production.view` > `Can production.deliver`.
- `frontend/src/features/orders/components/ready-order-list.stories.tsx`: Loading, Failed, OneOrder, SeveralOrders, ManyPlates, PlateWithoutNumber, LongOrderNumber.
- `frontend/test/ready-orders.test.tsx`: 7 Vitest cases.
- `frontend/e2e/orders-new.spec.ts`: the delivery flow, the case without `production.deliver`, and axe in light and dark.
- `docs/WEB.md`, `docs/PRODUCTION.md`, `docs/FRONTEND.md`: the filter and the section.

## Acceptance criteria
1. [x] `customer_id` returns only that customer's orders, and `status=ready&customer_id` only that customer's ready ones. Gate `--quick` with `tests/api/test_production_api.py tests/api/test_openapi.py`: 125 passed once Postgres had recovered. `test_customer_id_is_exact` checks "ANA" against "JUANA" and that a NULL `customer_id` never matches; `test_customer_id_with_status` checks the combined filter.
2. [x] `abc`, `1.5`, `0` and `-3` give 400 `invalid_filter`, and a blank value is ignored: `test_invalid_customer_id_is_400` and `test_blank_customer_id_is_ignored` (same run as 1).
3. [x] `openapi.json` lists the `customer_id` query parameter, and `npm run gen:api:check` printed "src/lib/api/schema.d.ts matches openapi.json."
4. [x] The section shows one row per order with "Pedido <n.º>", `<Plate>` chips and *Entregar*. Vitest "lists the stored customer's ready orders..." checks the request carries `status=ready` and `customer_id=12`. Playwright "a ready order of the chosen customer is delivered..." passed.
5. [x] In the same Playwright test the panel closes, the row disappears, the only POST is `/api/production-orders/41/delivery` (`api.posts` is empty), N.º de pedido, Placa and the document keep their typed values, and `/production` shows the order under *Entregada*.
6. [x] Without `production.deliver` the section never appears: Playwright "without production.deliver..." and Vitest "renders nothing without production.deliver" (no request either).
7. [x] Vitest: with no customer and with a new customer nothing renders and `/api/production-orders` is never called; a stored customer with an empty list renders nothing.
8. [x] Vitest "says the load failed and refetches with Reintentar" shows the error line, and *Reintentar* sends one more request and the row appears.
9. [x] `ready-order-list.stories.tsx` has all 7 states of requirement 14.
10. [x] Playwright "the ready orders of the chosen customer have no accessibility violations" passed in light and dark (`violations` equals `[]`).
11. [x] I didn't touch `frontend/src/features/orders/context`, `draft-reducer.ts` or `draft-schema.ts` (`git diff origin/main --` on them is empty).
12. [x] `docs/WEB.md` and `docs/PRODUCTION.md` describe `customer_id`, and `docs/FRONTEND.md` has the *Listos para entregar* bullet in "Point of sale" (page pattern unchanged: form, page variant).
13. [x] The PR #270 description has the "Review checklist" (six points, each with how it was verified) and "Improvements over the issue and docs".

## UX audit
```text
# UX audit
Scope: ready-order-list.tsx, ready-orders-section.tsx, order-summary-panel.tsx (the /orders/new summary column); DeliveryPanel reused unchanged
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned look. Hairline list, ghost pill buttons, tokens only, no gradients, eyebrows or middle dots.
2 pass: the delivery is a slide-over (SidePanel), as the board does it; no modal.
3 n/a: no rename.
4 n/a: no destructive action (a delivery has the existing confirm and Deshacer).
5 pass: verb-first Entregar and Reintentar; "No pudimos cargar..." doesn't blame the user and offers Reintentar.
6 n/a: no new field; the panel's form is unchanged.
7 pass: no new motion (SidePanel's existing transitions).
8 pass: the page pattern stays Form, page variant; the section is a component of its summary column.
9 pass: scrollWidth - clientWidth = 0 at 375 px (light and dark); buttons are h-11 (44 px).
10 pass: in the screenshots the list sits in the L1 aside with hairlines, the order number is at body size, and the buttons have a resting border.

## Visual
Screenshots (scratchpad, not committed): aside-375-light, aside-1280-light, aside-1280-dark, focus-375-light, focus-1280-dark (yellow focus ring), panel-375-light, panel-1280-dark, aside-error
60-30-10: neutral card and background ~85%, ink text and plate chips ~10%, one yellow CTA (Guardar pedido) plus the chips.
Glyph / paint issues: none. At 375 px "y 1 placa más" wraps to its own line under the chips, which reads fine.

## Domain skills
anti-slop | pass | no decoration, no card per row
colour-palette | pass | tokens only, elevation through the aside border, one accent
typography | pass | h3 text-sm semibold under h2 text-lg, two weights
spacing | pass | gap-2/gap-3/py-2 on the 4/8 grid, same as the order lines
viewports | pass | 375 and 1280 checked, no overflow, 44 px targets
page-patterns | pass | form, page variant unchanged
surfaces | pass | slide-over for the delivery
keyboard | pass | buttons type=button, focus visible, SidePanel focus trap and restore (panel stays mounted to restore)
loaders | pass | 2-line SkeletonText with a status label
empty-states | pass | an empty list renders nothing (spec), no cartoon
errors | pass | one line plus Reintentar; the rest of the screen keeps working
verbs | pass | Entregar, Reintentar
labels | pass | Entregar's accessible name is "Entregar pedido <n.º>"; the section is labelled by its heading
forms | n/a | no new inputs
defaults | n/a | no new inputs
icon-buttons | n/a | no icon-only buttons
motion / transitions / reduced-motion | n/a | no new motion

## Fixes applied
none needed

## Unproven
none
```

## Validation
- `factory/bin/gate 073-deliver-ready-orders-from --quick tests/api/test_production_api.py`: ruff passed and mypy passed. Gate `--quick` with `tests/api/test_production_api.py tests/api/test_openapi.py`: 125 passed once Postgres had recovered.
- `python -m app.openapi_export` then `npm run gen:api` and `npm run gen:api:check`: passed.
- `npm run typecheck`: passed. `npm run lint` (eslint ., boundaries included): passed.
- `npx vitest --run test/ready-orders.test.tsx test/delivery-panel.test.tsx test/orders-screen.test.tsx test/production-board.test.tsx test/production-filters.test.tsx test/boundaries.test.ts`: all passed after one fix (7 of 7 in ready-orders).
- `PORT=5830 npx playwright test e2e/orders-new.spec.ts -g "ready order|production.deliver|ready orders of the chosen"`: 4 passed.

## Log
### Round 1
- Built the spec: the API filter, the front-end filter type, the `CardPlates` export, the hook, the two components, the mount in the summary, stories, Vitest, Playwright and docs. Opened draft PR #270.
- The local Postgres container (`plates-db-1`) was in crash recovery ("syncing data directory (fsync)") for most of the round, so the first `--quick` run errored at setup with "Postgres test database not reachable". Once it was healthy I reran the `--quick` gate on `tests/api/test_production_api.py tests/api/test_openapi.py`, and ruff, mypy and pytest (125 passed) all passed.
- Vitest: the Reintentar test first expected exactly 2 list requests, but `retryUnlessClientError` retries a 500, so the count was 4. I changed it to count only the request *Reintentar* adds.
- `next dev` (the Playwright web server) re-added a block to `frontend/AGENTS.md`. I reverted it because it isn't part of this change.
