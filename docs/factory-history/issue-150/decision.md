ESCALATE

## Summary
- `/orders/new` is built as specified: order form, customer search with inline creation, plate lines, sticky summary, early duplicate warnings, a local draft and shortcuts.
- The gate and the four reviews passed in round 1, and CI is green on the same commit (`cd9cea2`).
- I ran the Playwright spec again. 11 of 12 tests passed; the new-order test hit its 30 s limit on a cold dev server, then passed 4 of 4 in a separate run.
- The screen isn't routed: nginx, the menu and "Nuevo pedido" still open `/ingest`. The logout change in `_nav.html` goes live with the merge.
- The recommendation is to hold the merge for a short human check, because the change touches logout, order prices and stored customer data.

## Why
I found no blocking defect, and the change stays inside intake's Scope. The project rules still ask for a person to check any change to sessions, prices or personal data before it merges. Two behaviors also haven't been tried in a browser: an expired session in the middle of an order, and tablet widths.

## Acceptance criteria
"Re-run" means I ran the test myself. "Builder" means the evidence is `build.md`.

1. New customer, two lines, toast, blank form, no draft: met. Re-run; timed out once on the cold first run, then passed 4 of 4. The API is stubbed in this test; the builder also saved an order through real Flask.
2. Warnings for an existing plate and order number, then confirmation: met. Re-run.
3. Both conflicts, with both flags in the last request: met. Re-run, and read in `use-save-order.ts`.
4. *Reemplazar* shows the order and its plate count first; `order_delivered` keeps the form: met. Re-run.
5. Draft kept on reload; gone after discard, for another user and after logout: met. Re-run.
6. The Jinja logout removes the same key: met. I read the test and the handler; the gate's pytest run passed.
7. One `POST` for two `Ctrl+Enter`, plus `Alt+N`, `Enter` and `/`: met. Re-run.
8. A network error and a `400` on line 2 keep everything typed: met. Re-run.
9. No link without `records.view`; no screen without `orders.capture`: met. Re-run.
10. `axe` clean in light and dark; no sideways scroll at 375 px: met. Re-run.
11. Totals, and the hook throwing outside its provider: met. Re-run (Vitest).
12. Line types, prefills, plate formats, customer fields and locks: met. Re-run (Vitest).
13. Corrupt, old or foreign drafts, and failing storage: met. Re-run (Vitest).
14. A failed customer search shows an error and no create option: met. Re-run (Vitest).
15. `GET /api/orders/cities` order, `no-store`, `401` and `403`: met. I read the tests; the gate passed.
16. The API contract is current: met. The gate ran `test_openapi.py`; `gen:api:check` is from the builder.
17. Lint, typecheck, tests, build and Storybook: met, with a gap. The CI `frontend` job passed. The Storybook scan is from the builder, and ran before the rebase and the last `Combobox` fix.
18. nginx, the menu and `/ingest` unchanged: met. I ran the diff and it is empty.
19. Docs and the PR material: met. The docs are updated, and the PR has the review checklist, the parity list and the improvements.

## For the human
Recommendation: don't merge yet. Do the checks below first; if they pass, I see no other reason to hold it.

**Check in a browser**
1. **Logout.** Type an order in `/orders/new`, then sign out from a Jinja page (*Salir*) and, separately, from the Next menu. Both must sign out normally and remove `orders.draft` from `localStorage`.
   Files: `app/web/templates/_nav.html`, `frontend/src/features/shell/components/shell-user-menu.tsx`.
2. **Prices.** Save one order with the suggested price, one with an edited price and one with the price cleared, and compare them with `/ingest`. A cleared price is saved with the tariff.
   Files: `frontend/src/features/orders/totals.ts`, `order-body.ts`.
3. **Expired session.** Let the session expire with an order half typed, sign in again and confirm the draft is still there.
4. **Tablet.** Look at the screen between 375 and 1280 px wide.

**Decide**
1. **Is the draft's exposure on shared computers acceptable?** It holds the customer's name, document, phone and email.
   - If a session expires without a logout, the draft stays in the browser with no time limit. Another user's draft is deleted only when that user opens `/orders/new`.
   - If you sign out in one tab while `/orders/new` is open in another, typing in that tab stores the draft again.
   - Both fit the spec. I would fix them, or file an issue, before the next task routes the screen.
   Files: `frontend/src/features/orders/draft-storage.ts`, `hooks/use-draft-autosave.ts`.
2. **Is it right that *Reemplazar* saves the prices shown on screen?** The PR lists this as a deliberate change from `/ingest`, which tells staff that replacing takes today's tariff again.
3. **Is it fine to lose the counters shown after saving?** The new screen shows only a toast with a link to the order.

**When merging**
- PR #255 is still open and also creates `frontend/src/features/orders/`. The second one to merge will conflict in `index.ts`, `schemas.ts` and `api/order-keys.ts`, and should keep one set of query keys.
- Merging deploys to production. There is no migration, new dependency, environment variable or hosting change.
