STATUS: READY

# Build: Duplicates review in Next

## Summary
- New Next.js split-pane screen `/orders/duplicates`: the flagged plates on the left, the open one beside its match on the right, with the rows that differ marked.
- *No es duplicado* (with *Deshacer*), inline *Editar* and *Eliminar* (with confirmation) use the existing `/api/plates`; the next plate opens and the keyboard focus moves with it.
- nginx routes the new URL and answers `/review` with a 301. Every link points there, and the Jinja page, its routes and its tests are gone.
- Shell fix: when several menu entries match a path, only the most specific one is active.
- Round 1: the full build. No API, schema or migration change.

## Design plan (frontend-design, written before coding)
- **Pattern:** 8, Split Pane, laid out like `/declarations`.
- **References:** Shortwave inbox (actions at the top of the pane), Missive (dense rows, one marked selection), Bun toolkit comparison (one row per attribute, one column per item), Shortwave keyboard (key caps beside actions); all listed in the spec.
- **Colour:** tokens only. Card surfaces and ink text; one yellow primary (*No es duplicado*); `warning-tint` only on the rows that differ; danger only on *Eliminar*.
- **Type:** system stack. The two plate numbers (`<Plate size="lg">`) are the headline; everything else is text-sm.
- **Memorable element:** two real-looking plates heading the comparison table.
- **Wireframe (lg):**
```
Posibles duplicados
3 placas por revisar      [No es duplicado N] [Editar E] [Eliminar Supr]
+--------------------+    +---------+---------------+---------------+
|[ABC123]    Anulada |    |         | Placa marcada | Coincidencia  |
|Pedido 1001  04/12  |    |         | [ABC123]      | [ABC123]      |
|TRANSITOS SAS       |    | Cantidad| 1             | 2             |
+--------------------+    | ≠Diferente (tinted row)                 |
```
- **Template check:** no card grid, no eyebrows, no middle-dot strings, no numbered markers; left aligned; no decorative motion (only the shared dialog's).

## Changes
- `frontend/src/features/duplicates/` (new):
  - `schemas.ts`: the comparison (`comparePlates`), `nextPlateId`, the edit schema and `toEditBody` (is_voided plus the changed fields, a cleared number as null), and the plurals.
  - `api/`: the list query (30 s and window-focus refetch), the three actions (`usePlateAction`, which stays pending until the list is fresh and the next plate is chosen) and `useRestorePlate` for *Deshacer*.
  - `hooks/`: the review state (the open plate in the URL, and a snapshot of the edited plate so a refetch never touches an open form), the focus rules and the E / N / Supr shortcuts.
  - `components/`: view, list, row, pane, comparison table, match switcher, plate card, actions, edit form, type select, delete dialog, skeleton and no-permission state, each with Storybook stories (light and dark).
- `frontend/src/app/(app)/orders/duplicates/`: `page.tsx`, `loading.tsx` and `error.tsx`.
- `frontend/src/features/shell/nav.ts` and `sidebar-nav.tsx`: the *Revisión* entry points to `/orders/duplicates` with `legacy: false`. A new `activeNavEntry` picks the most specific matching entry, used both for the active state and for `isLegacyHref`.
- `app/web/navigation.py`, `app/dashboard/service.py`, `app/web/templates/ingest.html` and the dashboard story fixture link `/orders/duplicates`.
- Deleted `app/web/templates/review.html`, `app/orders/routes/review.py` and its registration in `app/web/app.py`, `tests/web/test_review.py` and `TestJinjaReview`. Docstrings that described the Jinja `/review` were updated.
- `deploy/nginx/routes/duplicates.conf` (new) and its README entry.
- Tests: `tests/test_nginx_conf.py` (new route), `test_roles.py` (permission cases moved to `/api/plates`; new `TestDuplicatesNav`: the menu link with and without the permission, and `/review` is 404), `test_csrf.py` (the CSRF case moved to `/records/<id>/save`), `test_permissions.py`, `test_login.py` and `test_dashboard_api.py`. The shared-connection caveat moved into `tests/web/_helpers.py`.
- Frontend tests: `test/duplicates.test.tsx` (new), `e2e/duplicates.spec.ts` (new), `shell-nav.test.ts` and `dashboard.test.tsx`.
- Docs: FRONTEND (the "Duplicates review (`/orders/duplicates`)" section, the routes tree, the sidebar rule), WEB, DOMAINS, ARCHITECTURE, MIGRATION_PLAN, DATABASE, SIIGO_INTEGRATION, LOCAL_DEVELOPMENT, README and frontend/README.

## Acceptance criteria
1. [x] *No es duplicado*, its next plate and *Deshacer*, also for the last plate: e2e "No es duplicado opens the next plate and Deshacer brings it back" and "Deshacer also brings back the last plate" pass (body `{"is_possible_duplicate": false}`, then `true`; `?plate=` changes; plate 1 back, open and focused).
2. [x] *Eliminar*: e2e "Eliminar asks first, and skips the match whose flag was cleared". The dialog names ABC123 and order 1001, *Cancelar* sends nothing, confirming sends one DELETE and opens plate 3 rather than the cleared match 2.
3. [x] *Editar*: the e2e test of that name. Four inline fields; a 400 `plate_number` message shows under *Placa* with ABC12 and 4 kept; the valid save removes plate 1 and opens 2.
4. [x] Edit body: unit "the edit body" (only is_voided without changes, only the changed fields, cleared number is null, quantity bounds).
5. [x] Differences: unit "marks %s alone when it differs" for all six fields and "marks nothing between equal plates"; the e2e axe test reads "Diferente" in the row header.
6. [x] Three matches, none, and voided: unit "reaches each of several matches", "says when no other plate has the number, with the three actions on", and "shows the queue with its count and the voided mark".
7. [x] Links: e2e "a link opens its plate, and one outside the queue says so".
8. [x] Keyboard: e2e "the keyboard moves through the list ...". Up and Down, Enter to the pane, E, Supr and N; nothing fires while typing in Cantidad or with the confirmation open; focus is on the next row after N.
9. [x] Failures: e2e "a failed write keeps the plate open; a 404 refreshes the list" (network error and 403 keep the plate and focus in the pane; a 404 refetches the list and moves on); unit tests cover the same.
10. [x] No permission: e2e "without duplicates.review it asks for no plates" (zero `/api/plates` requests) and the unit equivalent.
11. [x] axe in light and dark with a plate open, the form open and the confirmation open: e2e passes. At 375px there is no horizontal scroll and *Volver a la lista* returns to the row: e2e "at 375 px ..." passes.
12. [x] `tests/test_nginx_conf.py::test_duplicates_is_routed_to_next_and_the_old_url_redirects` passes.
13. [x] unit `shell-nav.test.ts`: the entry list (`/orders/duplicates`, `false`) and `activeNavEntry` (only *Revisión* on `/orders/duplicates`, in either order). The e2e "only Revisión is active in the menu" also passes.
14. [x] `test_dashboard_api.py` expects `/orders/duplicates`; `tests/web/test_roles.py::TestDuplicatesNav` checks the Jinja menu with and without the permission.
15. [x] The three files are gone (`ls` fails), `git grep -n "review\.review" -- app tests` finds nothing, and `TestDuplicatesNav::test_the_flask_screen_is_gone` checks the 404.
16. [x] `git diff origin/main -- openapi.json app/migrations init.sql` is empty.
17. [x] `git grep "/review"` in docs, README and CLAUDE.md shows it only as the redirected old URL or as history (the MIGRATION_PLAN tables of old routes). FRONTEND.md describes `/orders/duplicates`. CLAUDE.md is a protected file; its two `review.py` mentions are listed under Follow-ups.
18. [x] The review checklist, the parity list and the improvements are below.

## Review checklist (for the PR)
1. **Parity with today:** see the parity list below; each field, action and edge case is present or its removal is recorded.
2. **Every state:** empty ("Sin posibles duplicados"), loading (skeleton), list error with *Reintentar*, refetch error over a loaded list (banner), one and many rows (stories, "1 placa"/"N placas"), long customer (truncated row, wrapped table), no number, voided, disabled while saving, no permission, 375 / 1280 screenshots: Storybook stories, unit and e2e.
3. **Every flow end to end:** e2e with an in-memory stub for every action, `Deshacer`, 400 fields, 404, 403 and a network error. An expired session uses the client's existing refresh and redirect (unchanged `lib/api/client.ts`).
4. **Keyboard and accessibility:** e2e keyboard test, focus after every action (row, pane below lg, never body), axe clean in light and dark in three states, `aria-keyshortcuts` and `KeyboardHint` on each action.
5. **Writing rules:** tú, verb-first buttons (*Guardar cambios*, *Eliminar placa*, *Elegir otra placa*), real plurals, no exclamation marks or em dashes, stored values as stored; checked by reading every string.
6. **Storybook:** one story file per presentational component (list, row, skeleton, comparison, card, match switcher, actions, type select, edit form, delete dialog, no permission), each with its states, in light and dark.

## Parity with review.html and app/orders/routes/review.py
| Old | New |
|---|---|
| Columns Orden, Fecha, Solicitado | Row: order number, date, customer; also in the comparison |
| Editable Tipo (free text) | *Tipo* select of `PLATE_TYPES`, plus the stored type when it is an old one |
| Editable Placa | *Placa* (`PlateInput`, normalised); cleared means `null` |
| Editable Cant. (min 0) | *Cantidad*, a whole number from 0 to 100.000 (the API's rule) |
| Anulada checkbox | *Anulada* checkbox; *Anulada* badge in the list |
| Guardar | *Guardar cambios*; still takes the plate out of the queue, even without changes |
| Revisada | *No es duplicado*, now with *Deshacer* |
| Eliminar with `confirm()` | *Eliminar* with `ConfirmDialog` naming the plate and its order |
| "No hay registros marcados." | "Sin posibles duplicados" |
| `duplicates.review` on every route | The screen asks for it, and the API enforces it |
| Unknown id silently back to the queue | A toast saying the plate no longer exists; the list refreshes and the next plate opens |
| Saved any typed number | The API's validation, with errors under the field (documented decision in the spec) |
| Old `POST /review/*` URLs | No redirect (out of scope); they answer 404 |

## Improvements over the issue and docs
- **Only the most specific menu entry is active** (`activeNavEntry`). Without it, *Pedidos* and *Revisión* would both light up on `/orders/duplicates`, and `isLegacyHref` would depend on entry order.
- **Comparison against every match**, with "Coincidencia N de M", instead of only "the existing one". The API returns them all.
- **The edit sends only the changed fields**, so an old stored type or number never blocks a save.
- **The form keeps the plate it started from**, so a 30 s refetch (or another user resolving the plate) never wipes what was typed.
- ***Cancelar* doesn't blur the field.** Found in e2e: a blur error appearing under the field moved *Cancelar* out from under the pointer, so the click missed.
- **Focus after *Deshacer*** is taken a second time, because the toaster returns focus to where it was when its button blurs.
- **Follow-ups:** `CLAUDE.md` (protected) still lists `review.py` under `app/orders/routes/` and `/review` as sharing the plate writes; update it in a non-factory PR. The split-pane list, row and focus logic now exist in both `declarations` and `duplicates` and could become shared components.

## UX audit (ux-audit)
Scope: `/orders/duplicates` and `features/duplicates`. Profile: `.ux-profile.md`. Install root: `.claude/skills/`.
Screenshots (Playwright, light and dark): `C:/Users/nicol/AppData/Local/Temp/claude/s/392310392484/scratchpad/shots/{list,plate,edit,delete}-{375,1280}-{light,dark}.png`.

Hard gate:
1. Banned anti-aesthetics: pass. No glass, gradients, pastel pills or cartoon art; the badge uses status tokens.
2. Modal where inline was required: pass. The edit is inline in the pane; the only dialog is the destructive confirmation.
3. Single-field rename: n/a.
4. Destructive confirmation: pass. "¿Eliminar la placa ABC123?" names the plate and its order; red *Eliminar placa*; focus starts on *Cancelar*; Esc cancels (e2e).
5. Verb-first copy, no blame: pass.
6. Validation on blur, cleared on edit: pass. RHF `mode: "onTouched"`; server errors go under the field.
7. Motion: pass. None added; the dialog uses the shared one.
8. Page pattern named: pass. Split Pane (8).
9. No overflow at 375 and chrome collapsed: pass (e2e overflow check, screenshots); targets 44px (h-11, icon buttons size-11).
10. Visual finish: pass. The list and the table sit on L1 card surfaces with hairlines, the plate numbers lead, and rows have a hover and an accent bar.

Domain skills: forms pass, labels pass (every field labelled), surfaces pass, keyboard pass (e2e), verbs pass, errors pass (what happened plus what to do; the API's messages), loaders pass (skeleton for the list, inline spinner on the buttons), empty-states pass (one line, with the next action where there is one), viewports pass, motion n/a (none added), colour-palette pass (60/30/10 from the shots: surface, ink, one yellow), typography pass, anti-slop pass, spacing pass, page-patterns pass, icon-buttons pass (match switcher buttons have aria-labels), defaults n/a, transitions n/a, reduced-motion n/a.
Fixes applied: the *Cancelar* blur shift and the *Deshacer* focus (above).
Unproven: none.

## Validation
- `factory/bin/gate 068-build-the-duplicates-review --quick -n 4 tests/test_nginx_conf.py tests/web tests/api/test_plates_api.py tests/api/test_dashboard_api.py tests/core/db/test_plates.py`: ruff, mypy, 757 passed.
- `npm run typecheck`: pass. `npm run lint`: pass. `npm run gen:api:check`: pass.
- `npm run test -- --run`: 593 tests pass. `boundaries.test.ts` timed out once under full-suite load and passes on its own.
- `PORT=5780 npx playwright test e2e/duplicates.spec.ts`: 12 passed. The shell, orders, declarations and dashboard specs: all passed.

## Log
### Round 1
A first session was stopped by a rate limit before committing anything. This session built the feature, the switch-over, the tests and the docs.
- The first unit run had two failures: the "Diferente" row header's accessible name had no space (a space was added), and the dashboard test still expected the duplicates item to be a Flask link (it now expects the router link to `/orders/duplicates`).
- The first e2e run had four failures. Focus after *Deshacer* was lost to the toaster's blur handling (fixed by focusing a second time). *Cancelar* was missed because a blur error moved it (fixed with `onMouseDown` preventDefault). One expectation was too strict about which element holds focus after a failed write; it now checks that focus stays inside the pane.
- Opened draft PR #266.
