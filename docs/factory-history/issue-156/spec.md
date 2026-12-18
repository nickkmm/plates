# Duplicates review in Next

> Issue #156: Build the duplicates review in Next and retire /review

## Summary
- New split-pane screen `/orders/duplicates`: flagged plates on the left, the open plate beside its match on the right, with differences marked.
- *Editar*, *No es duplicado* (with *Deshacer*) and *Eliminar* (with confirmation) use the existing `/api/plates`; the next plate opens after each one. No API, schema or business-rule change.
- It copies the pattern of the declarations review, merged to `main` after this branch was cut, so the branch starts by merging `origin/main`.
- nginx and every link move to the new path, `/review` redirects, and the Jinja page, its routes and its tests go away in the same PR.

## Context

**Base.** The branch is at `4f0ac31`. `origin/main` (`de87108`) already has the declarations review (#160), which this screen should follow and which edits the same menu, nginx, docs and test files. The paths under `features/declarations/` below exist only after merging it. The orders list (#153, branch `factory/058-build-the-orders-list`) is not merged: it changes the *Pedidos* menu entry to `/orders` and adds `deploy/nginx/routes/orders.conf`.

**Today.** `app/orders/routes/review.py` serves `GET /review` and `POST /review/update|resolve|delete`; `app/web/templates/review.html` is a table with Orden, Fecha, Solicitado, editable Tipo, Placa, Cant. and Anulada, and the buttons Guardar, Revisada and Eliminar (with a `confirm()`). Unknown ids silently return to the queue.

**API (unchanged).** `app/orders/plates_api.py`, all behind `duplicates.review`; documented in `docs/WEB.md`, "Plates endpoints".
- `GET /api/plates?possible_duplicate=true`: `{"items": [ReviewPlateOut]}` ordered by plate number, order date, id. Each has `plate_type`, `plate_number` (may be null), `quantity`, `city`, `is_voided`, `order` (`order_number`, `order_date`, `customer`, ...) and `collisions`: every other non-voided plate with the same number, flagged or not, possibly `[]`.
- `PATCH /api/plates/{id}`: either an edit (any of `plate_type`, `plate_number`, `quantity`, `is_voided`, at least one; omitted fields keep their value; it also clears the flag) or only `{"is_possible_duplicate": bool}`. Bad fields answer `400` with `error.fields`.
- `DELETE /api/plates/{id}`: `204`. If exactly one other flagged plate with that number remains, its flag is cleared too. An unknown id is `404` on both writes.

**Front-end pieces to reuse.**
- `frontend/src/features/declarations/`: the model for this screen. `declarations-view.tsx` (grid, *Volver a la lista*, focus moves below `lg`), `declaration-list.tsx` and `declaration-row.tsx` (arrow keys, Enter, accent bar on the open row), `declaration-pane.tsx` (keyed by id), `hooks/use-review-shortcuts.ts` (when a shortcut is ignored), `url-state.ts`, `api/use-declarations.ts` (30 s refetch, `retryUnlessClientError`).
- `frontend/src/components/`: `PageHeader`, `EmptyState`, `Plate`, `PlateInput`, `FormField`, `FormBanner`, `ConfirmDialog`, `KeyboardHint`, `StatusBadge`, skeletons, and `toastSuccess(message, { undo })` / `toastError` in `toast.ts`. `features/orders/index.ts` exports `PLATE_TYPES`.
- `frontend/src/lib/api/client.ts` already refreshes the session on a `401` and redirects to `/login` when that fails; `lib/api/errors.ts` gives `ApiError` (`status`, `message`, `fields`).
- `frontend/src/features/shell/nav.ts`: entry `review` (*Revisión*, `/review`, `legacy: true`). `isActiveHref` matches by path prefix, so once #153 lands, `/orders` would also count as active on `/orders/duplicates`.

**Links to the old page.** `nav.ts`, `app/web/navigation.py` (`review.review`), `app/dashboard/service.py` (`possible_duplicates` item), `app/web/templates/ingest.html` (line shown after saving).

**Design references** (21st.dev; inspiration only, no code):
1. Shortwave, "Inbox experience introduction", https://21st.dev/community/sites?site=www.shortwave.com&section=11-section: compact list with the open item beside it and its actions at the top of the pane.
2. Missive, "Coordinate work from the inbox", https://21st.dev/community/sites?site=missiveapp.com&section=05-section: dense rows with one clearly marked selection.
3. Bun, "Toolkit comparison", https://21st.dev/community/sites?site=bun.sh&section=12-section: comparison table, one row per attribute and one column per item.
4. Shortwave, "Keyboard productivity", https://21st.dev/community/sites?site=www.shortwave.com&section=17-section: key caps shown next to the action they run.

## Requirements

**Base**
1. Merge `origin/main` into the branch before building, and again before the PR if it has moved. If #153 is merged by then, keep its `/orders` routing and menu entry as they are.

**Screen**
2. `frontend/src/app/(app)/orders/duplicates/` has a thin `page.tsx` (title "Posibles duplicados", `Suspense`), `loading.tsx` (skeleton of the split pane) and `error.tsx`. The screen lives in a new feature, `frontend/src/features/duplicates/`, following the issue's front-end rules.
3. Page pattern: **8, Split Pane** (`page-patterns`), laid out like `/declarations`. From `lg` up, list and open plate side by side; below it, the list at full width, and opening a row shows the plate at full width with *Volver a la lista*. The page never scrolls sideways at 375px.
4. Without `duplicates.review` the screen shows "Sin permiso para esta pantalla" and makes no `/api/plates` request.
5. **List:** API order; each row shows the plate (`<Plate>`, or "Sin número" when it has none), order number, order date and customer, plus an *Anulada* badge when voided. It shows how many plates are waiting, with a real plural. It refetches every 30 s and on window focus.
6. **Selection** is in the URL as `?plate=<id>` (`nuqs`), so a reload or shared link opens the same plate. With no selection the pane says "Elige una placa de la lista". An id that is not in the loaded list says the plate is no longer in the review, with a button that clears the selection.
7. **Comparison:** the flagged plate and one match side by side, one labelled row each for type, quantity, city, order, date and customer, with both plate numbers drawn by `<Plate>`. Each row that differs is marked with text or an icon with accessible text as well as color. Missing values show as a readable placeholder and compare as values.
8. With several matches, the pane says which one is shown ("Coincidencia 1 de 3") and has controls to reach every one. With none, it shows the flagged plate alone and says no other active plate has that number; the three actions still work.
9. **Empty, loading and error:** "Sin posibles duplicados" when the queue is empty (on arrival and after the last plate), a skeleton while loading, and the API message with *Reintentar* when the list fails.

**Actions**
10. ***No es duplicado*** sends `{"is_possible_duplicate": false}` with no confirmation, then shows a success toast with *Deshacer*. *Deshacer* sends `true`, refreshes the list and opens that plate again, also when the queue had become empty.
11. ***Editar*** turns the pane's flagged plate into an inline form (React Hook Form + Zod, no dialog) with *Tipo* (select of `PLATE_TYPES`), *Placa*, *Cantidad* and *Anulada*, plus *Guardar cambios* and *Cancelar*. It sends `is_voided` plus only the other fields the user changed, so an old stored type or number never blocks a save and saving without changes still takes the plate out of the queue. A cleared *Placa* is sent as `null`. *Cantidad* is a whole number from 0 to 100.000.
12. `error.fields` messages appear under their field with everything typed kept. A background refetch never overwrites an open form.
13. ***Eliminar*** opens `ConfirmDialog`, which names the plate and its order and says it can't be undone. Only its confirm button sends the `DELETE`; there is no *Deshacer*.
14. **Next plate:** after any successful action, the list is refetched and the plate that followed the resolved one in the list that was on screen opens, skipping any that left the queue (the remaining match after a delete); if none follows, the first one left; if the queue is empty, the empty state. Keyboard focus moves with it to the new row (or to the pane below `lg`) and is never lost to the page body.
15. While a write is running, the three actions are disabled, so a double click or key press sends one request.
16. **Failures:** on `404`, a message says the plate no longer exists, the list refreshes and the selection moves on as in 14. A network error, a `403` or any other failure shows the `ApiError` message, keeps the plate open and keeps the form's values. A failed *Deshacer* shows an error toast. An expired session uses the client's existing refresh and login redirect, which returns to the same URL.
17. **Keyboard:** Up and Down in the list open the previous or next plate and Enter moves focus to the pane, as in declarations. `E` edits, `N` marks *No es duplicado* and `Supr` (`Delete`) opens the delete confirmation; each button shows its key with `KeyboardHint` and carries `aria-keyshortcuts`. They do nothing without an open plate, during a save, while typing, with a modifier key, or while a dialog, menu or dropdown is open or the edit form is showing.

**Switching over**
18. `deploy/nginx/routes/duplicates.conf`: `location = /orders/duplicates` goes to `$front`, and `location = /review` answers a relative `301` to `/orders/duplicates` (`absolute_redirect off`, like `prices.conf`). Nothing else is routed there. `deploy/nginx/routes/README.md` describes it.
19. The `review` entry in `nav.ts` keeps its id, label, permission and position, with `href: "/orders/duplicates"` and `legacy: false`. `navigation.py`, the *Inicio* item and the `ingest.html` line point to `/orders/duplicates`; `LANDING_ORDER` and `NAV_ITEMS` stay in the same order.
20. When several menu entries match a path, only the most specific one is active and decides `legacy`: on `/orders/duplicates` only *Revisión* is active, even with a `/orders` entry.
21. Delete `app/web/templates/review.html`, `app/orders/routes/review.py`, its registration in `app/web/app.py`, `tests/web/test_review.py` and `TestJinjaReview` in `tests/api/test_plates_api.py`. Before deleting a test, check that `tests/api/test_plates_api.py` covers the same rule and add what is missing. Keep the service and repository functions and `/api/plates`.
22. Update the other tests that use `/review` (`tests/web/test_csrf.py`, `test_login.py`, `test_permissions.py`, `test_roles.py`, `tests/api/test_dashboard_api.py`, `frontend/test/shell-nav.test.ts`) without losing what they check: the CSRF case moves to another remaining form and the permission cases to `/api/plates`. Update `frontend/src/features/dashboard/story-fixtures.ts` and the docstrings and comments that describe the Jinja `/review`.

**Tests and docs**
23. `frontend/e2e/duplicates.spec.ts`, with `/api/plates*` stubbed by an in-memory store like `inventory.spec.ts`; Vitest tests in `frontend/test/`; a Storybook story with the states of each presentational component; a test in `tests/test_nginx_conf.py` for the new route file.
24. Docs: `docs/FRONTEND.md` ("Duplicates review" describes the built screen, and the routes tree), `docs/WEB.md` (route table, templates table, "Plates endpoints"), `docs/DOMAINS.md`, `docs/ARCHITECTURE.md`, `docs/MIGRATION_PLAN.md`, `docs/DATABASE.md`, `docs/SIIGO_INTEGRATION.md` (its locks named `/review/update` and `/review/delete` now belong to `PATCH` and `DELETE /api/plates/{id}`), `docs/LOCAL_DEVELOPMENT.md`, `README.md`, `frontend/README.md` and `CLAUDE.md`.
25. `build.md` has the material for the PR description: the "Review checklist" (the issue's 6 points, each with how it was verified), the parity list against `review.html` and its routes, and every improvement over the issue or docs with its reason, or that there were none.

## Acceptance criteria

In `frontend/`, "e2e" means `npx playwright test e2e/duplicates.spec.ts` and "unit" means `npm run test -- --run`.

1. e2e: with two or more flagged plates, *No es duplicado* sends `{"is_possible_duplicate": false}`, opens the next plate and changes `?plate=`; *Deshacer* sends `true`, and the first plate is back in the list and open. The same works when it was the last plate and "Sin posibles duplicados" was showing.
2. e2e: *Eliminar* opens a dialog that names the plate. *Cancelar* sends no request. Confirming sends one `DELETE` and opens the next plate. When the stub also clears the remaining match, that match is not opened.
3. e2e: *Editar* shows the four fields inline; a `400` with `error.fields.plate_number` shows that message under *Placa* and keeps the typed values; a valid save removes the plate from the list and opens the next one.
4. unit: the edit body has `is_voided` plus only the changed fields, a cleared number is `null`, and a form without changes still produces a valid body.
5. unit or e2e: each of the six compared fields is marked, with accessible text, when it differs and not when it is equal.
6. unit or e2e: with three matches all three can be shown; with none, the pane says so and the three actions are enabled. A voided plate shows *Anulada* in the list.
7. e2e: opening `/orders/duplicates?plate=<id>` shows that plate, and an id outside the queue shows the "no longer in the review" message.
8. e2e: Up and Down change the open plate; `E`, `N` and `Supr` run their actions; none of them acts while typing in the edit form or with the confirmation open. After *No es duplicado*, focus is on the next row.
9. e2e or unit: a `404` on a write refreshes the list with a message; a network error and a `403` show their message and keep the plate open.
10. e2e: without `duplicates.review` the page shows "Sin permiso para esta pantalla" and no `/api/plates` request is made.
11. e2e: `axe` finds no violations in light and dark with a plate open, with the edit form open and with the confirmation open; at 375px the page has no horizontal scroll and *Volver a la lista* returns to the list.
12. `pytest tests/test_nginx_conf.py` checks that `duplicates.conf` has exactly the two locations of requirement 18.
13. unit: `nav.ts` has *Revisión* at `/orders/duplicates` with `legacy: false`, and with entries for both `/orders` and `/orders/duplicates` only the second is active on `/orders/duplicates`.
14. `tests/api/test_dashboard_api.py` expects `/orders/duplicates` for `possible_duplicates`, and a test in `tests/web/` finds `href="/orders/duplicates"` in the Jinja menu for a user with `duplicates.review` and not for one without it.
15. `app/web/templates/review.html`, `app/orders/routes/review.py` and `tests/web/test_review.py` do not exist, and `git grep -n "review\.review" -- app tests` finds nothing. A test checks that Flask answers `404` to `/review` for a signed-in user with the permission.
16. `git diff origin/main -- openapi.json app/migrations init.sql` is empty.
17. In `docs/` (without `docs/factory-history/`), `README.md` and `CLAUDE.md`, `/review` appears only as the old URL that redirects or as history, and `docs/FRONTEND.md` describes `/orders/duplicates`.
18. `build.md` contains the review checklist, the parity list and the improvements of requirement 25.

## Out of scope
- Automatic duplicate rules, or any change to when a plate is flagged.
- Changes to `/api/plates`, the service rules, prices, inventory, permissions or the database.
- The orders list and its `/orders` routing (#153), the switch of the point of sale to `/orders/new`, and the declarations screen. Don't refactor declarations code into shared components here; note it as a follow-up if it is worth it.
- Search, filters, sorting or bulk actions in the list, a pending count in the sidebar, and links from the plate to its order.
- Editing the matching plate, or fields other than the four of today.
- Redirects for the old `POST /review/*` URLs.

## Assumptions
- The branch merges `origin/main` first: the declarations review landed after it was cut, and building without it would mean conflicts and a second version of the same pattern.
- Page title "Posibles duplicados", menu label still *Revisión*: the title says what the list holds, and the issue only asks to move the entry.
- No plate opens by itself on arrival, as in declarations: below `lg` it would hide the list.
- Up and Down work with the focus in the list, as in declarations, so they still scroll the pane elsewhere.
- `E`, `N` and `Supr`: the issue asks for shortcuts without naming them; these match the labels, and `Supr` only opens the confirmation.
- *Editar* and *Eliminar* have no *Deshacer*: the issue gives it only to *No es duplicado*, and the API can't restore a deleted plate.
- The edit follows the API's checks, stricter than the old form (which saved any number): that is the API's documented rule and intake asks for its errors under each field.
- Only the most specific menu entry is active: #153 would otherwise light up two entries on this screen, whichever PR merges first.
