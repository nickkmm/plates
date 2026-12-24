ESCALATE

## Summary
Staff get *Pedidos de clientes*: they check what a customer sent from the portal, return it with a note, or open the point of sale already filled in with it. The number waiting shows in the sidebar and on *Inicio*. The change also corrects times that several screens showed 5 hours late.

## Why
CI and the four reviews pass on the final commit, and the full path from the customer's send to the signed delivery passes against a real API. It should still wait: the return dialog promises something customers can only do once #298 is merged.

## Acceptance criteria
1. *Inicio* API by permission: met. `test_dashboard_api.py`, in CI.
2. *Inicio* words, count and link: met. Vitest and Playwright.
3. Tabs, counts and reload: met. Playwright.
4. Line checks, links by permission, total and missing tariff: met. Vitest.
5. Returning with and without a note, and the focus: met. Playwright.
6. `409` on return: met. Vitest.
7. *Crear pedido* only when it applies: met. Vitest.
8. Prefill, banner, URL and save: met. Vitest.
9. Pedido already attended, on load and on save: met. Vitest.
10. The declaration prefill still works: met. Vitest in round 2, Playwright in round 1.
11. Sidebar count and no request without the permission: met. Vitest and Playwright.
12. `axe` at 375 px, light and dark: met. Playwright.
13. Full path against a real API: met. Rerun on the final commit just before this decision, 1 passed. The note is read from the portal API, because the portal has no screen for it until #298.
14. A story per component: partly met. The three components that load data (screen, view and pane) have none, as in *Declaraciones*.

## For the human
Recommendation: don't merge yet

1. **Merge #298 first.** Without it, a customer whose pedido is returned sees neither the note nor a way to fix it. The two branches conflict, so this one needs updating after that merge: see the files below.
2. **Confirm the word "Pedido de cliente"** (the other option was *Solicitud*). It is used on every staff screen and in the glossary.
3. **Expect times to move 5 hours earlier** in *Declaraciones*, *Producción*, *Pedidos*, *Precios*, *Inventario*, *Usuarios* and portal access. They were wrong before; the stored data doesn't change. Compare one recent order with the time you remember.
4. **Check the pedido you create** from *Crear pedido*: prices come from the current tariffs, as for any order.

*Inicio* now runs 21 queries instead of 20, and the limit in its test was raised to match.

Files to look at: `frontend/src/lib/format.ts`, `frontend/src/features/orders/draft-links.ts`, `frontend/src/features/customer-pedidos/components/customer-pedidos-view.tsx`, `app/dashboard/service.py`.

Conflicts with #298:
- CONFLICT (content): Merge conflict in docs/CUSTOMER_PORTAL.md
