ESCALATE

## Summary

- Customers get *Enviados*: every sent pedido with its state, a search by plate, its progress, and a returned pedido corrected and resent on its own page.
- CI is green and the three reviews are PASS with no findings, in one round.
- The screens and the API are each tested, but not together: the browser tests use a simulated API.
- Three small gaps from the reviews are left open, listed below.

## Why

The change stays inside the accepted scope, touches only the front end and its docs, and has no migration, dependency or permission change. What is missing is one try with a real portal user, because nobody has seen these screens against the real API.

## Acceptance criteria

1. Returned pedido edited and resent with the same number: met. I reran the Playwright test at ea91060.
2. *Entregado* with the recipient's name, and no "Recibió" without one: met. Playwright rerun, and vitest.
3. Search by plate, kept in the URL: met. Playwright rerun, including reload and back.
4. Empty list with its link to *Mi pedido*: met (vitest rerun).
5. The six states: met for the progress step of each. The badge's label is asserted for two of them; it prints the API's label as received.
6. 404 and other errors: met (vitest and Playwright).
7. `PATCH` only when the method changed: met (vitest asserts the exact writes).
8. `pedido_not_editable` on saving a line: met (vitest).
9. *Enviados* marked on a detail, banner linked: met (vitest).
10. The open pedido's tests: met. The vitest file was rerun and passes; its Playwright file passed during the build.
11. axe at 375 px, light and dark: met. Rerun: list, returned, delivered and the resend dialog.
12. A story per new component: met (files).

## For the human

Recommendation: don't merge yet

**Try it once with a portal user** on http://localhost:8090: send a pedido, search one of its plates in *Enviados* and open it. Nothing in the app can return a pedido yet (that screen is #180), so to see the correction part the pedido has to be returned through the API (`PATCH /api/customer-pedidos/{id}`). If that works, merge.

Known gaps, none of which loses data. Say so if you want them fixed in this PR:

- **Keyboard focus** goes back to the top of the page after *Ver todos*, and when the editor closes because a colleague already resent the pedido.
- **A colleague deletes every line while you resend:** the dialog says to add a plate, but the old lines stay on screen until the window regains focus. See `use-resubmit-pedido.ts`.
- **Tests:** adding and deleting a line on a returned pedido has no front-end test. The API side is tested.
- *Por revisar* is drawn with a different sign in the header than in the progress. See `customer-state-badge.tsx`.
