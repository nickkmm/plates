STATUS: READY

# Build: Declarations review inbox in Next, staff Jinja pages retired

## Summary
- `/declarations` is a Next split-pane inbox: stage tabs with counts, the list, the open declaration with zoomable photos, `A` approve, `R` reject with a reason, auto-advance, the notarized switch with Undo, and *Crear pedido*.
- One additive API field (`cards.plate_types`). The nginx switch, both navs, the sidebar count and the `ingest.html` links are in place; the staff Jinja routes, templates and tests are gone.
- Round 2: `A` and `R` are now ignored while the focus is in a dropdown or menu, so pressing `a` in the open *Motivo* list no longer approves the declaration. Two new tests cover it, and both fail without the fix.
- Round 2: merged `origin/main` (#256, #258 and #259) and resolved the conflicts, which were all in docs and one docstring.
- Unchanged, per the feedback: `A` still approves at once with no confirmation, and the API can't undo it. The screen has not been run against a real Flask and database.

## Changes
- **API:** `plate_types` in `service.summarize_cards`, `schemas.py` and `api.py`; `openapi.json` and `schema.d.ts` regenerated.
- **Front end:** route `src/app/(app)/declarations/`, feature `src/features/declarations/`, zoom in `components/photo-thumbnail.tsx`, the count in the shell (`nav-link`, `sidebar-nav`, `desktop-sidebar`, `mobile-nav`, `app-shell`, `nav.ts`).
- **Shortcut guard (round 2):** `hooks/use-review-shortcuts.ts` also ignores keys inside `listbox`, `menu` and `combobox`; tests in `frontend/test/declarations.test.tsx`; `docs/FRONTEND.md` says so.
- **Routing:** `deploy/nginx/routes/declarations.conf` and its README bullet; `app/web/navigation.py`; two hrefs in `ingest.html`.
- **Deleted:** `app/declarations/routes.py`, `declarations.html`, `declaration_detail.html`, `tests/web/test_declarations.py`, and the other tests of those pages.
- **Docs:** `FRONTEND.md` (new section, sidebar count, photo zoom), `WEB.md`, `DOMAINS.md`, `ARCHITECTURE.md`, `PRODUCTION.md`, `MIGRATION_PLAN.md`, `README.md`, `CLAUDE.md`.

### Server tests moved to `tests/api/test_declarations_api.py`
Search through any card; one cards query per page; point of sale approves with reassign and is the reviewer; all-or-nothing approval naming the card; only the ticked card moves; customer type conflict as 409; point of sale rejects; notarized by point of sale and refused to production; what the PDF generator receives, with and without a signature; no PDF when rejected, PDF for `DETERIORO` only; a stored name with a path is never served; no file name in the URL. Pure rendering checks are covered by Vitest.

## Design plan
Written on resume from the built screen; no plan from the first session was on file.
- **Pattern:** Split Pane. References: the five 21st.dev ones in the spec (approval queue, support inbox, email app, image viewer, tabs with count).
- **Colour:** canvas page, card surfaces with 1px borders, ink count chips; `brand-yellow` only on *Aprobar* / *Crear pedido*, the selected-row bar and the plates. Status tokens for badges and notices.
- **Type:** system stack, 600 headings, 14px rows, 12px metadata.
- **Memorable element:** real-looking plates in the queue.

```
Declaraciones
[Por revisar 3][Falta autenticación 1][Lista para pedido 2]...
[search..................] Motivo [Todos v]
+--------------------+  Declaración #12 (Por revisar)
| #12  date   stage  |  [ Nota            Rechazar R | Aprobar A ]
| name  ABC123  +1   |  [ Retenida por 1 de 2 tarjetas ]
|--------------------|  [ Declaración ] [ Declarante ] [ Archivos ]
| #13 ...            |  [ Tarjeta de propiedad N de M ] ...
+--------------------+
```

## Acceptance criteria
1. [x] e2e: `npx playwright test e2e/declarations.spec.ts` passes: approve and advance, reject with the empty-reason error, *Crear pedido* navigation, 375 px, axe in light and dark.
2. [x] `declarations.test.tsx` passes (shortcuts, textarea, 409 banner, notarized Undo, customer link, 30 s refetch).
3. [x] Checked on `npm run dev` with a stubbed API: six tabs with counts, list and detail; a URL with `stage`, `reason`, `q` and `declaration` survives a reload; in the zoom `+` `+` gives 200 %, `-` 150 %, `0` 100 %. Not run against a real Flask and database.
4. [x] At 375 px the page overflow is 0 px on the list, the detail and the notarization view; *Volver a la lista* works and returns focus to the row.
5. [x] `shell-nav.test.ts` and `shell.test.tsx` pass; with only `production.view` the page shows "Sin permiso para esta pantalla" and made 0 `/api/declarations` requests.
6. [x] `declarations.conf` has the three blocks; `nginx -t` passes locally (nginx:1.30.8-alpine) and in the CI `nginx` job.
7. [x] The four files are gone; `git grep` for the old module, blueprint and `url_for` in `app tests` returns nothing.
8. [x] The `git diff origin/main --stat` of the public form files is empty.
9. [x] `tests/web/test_roles.py` asserts 404 for `/declaraciones`; `tests/web/test_ingest.py` covers the new href.
10. [x] `test_declarations_api.py` covers `plate_types`; `npm run gen:api:check` passes.
11. [x] Stories for the list, row, tabs, detail (which renders its sections), review bar, reject dialog, notarization, order block, photo zoom and `NavLink` count. Storybook axe scan: 935 passed; after the later style fixes, the 188 matching the touched components passed.
12. [x] `FRONTEND.md` has the section. `/declaraciones` is left in it, in the nginx README and in `docs/MIGRATION_PLAN.md`, whose table maps old URLs to the API and now marks them as retired.
13. [x] PR #257 has the review checklist, the parity list and the improvements.

## Validation
### Round 2 (after the merge and the fix)
- `factory/bin/gate 059-build-the-declarations-review --quick tests/api/test_declarations_api.py tests/api/test_openapi.py tests/core/test_declarations.py tests/web tests/test_nginx_conf.py`: ruff and mypy pass, 901 passed.
- `npx vitest run test/declarations.test.tsx`: 18 passed. With the new selectors removed, exactly the 2 new tests fail (in the *Motivo* one, `a` sends the approve PATCH), so the bug was real.
- `npm run lint`, `npm run typecheck`, `npm run gen:api:check`: passed.
- `PORT=5690 npx playwright test e2e/declarations.spec.ts e2e/shell.spec.ts` (stubbed API): 18 passed.
- Not run by hand: the full suite (the Stop hook runs `checks.sh`), Storybook, and the UX audit below, which is from round 1. This round changes no markup or styles.

- First full `checks.sh` run (Stop hook): 2567 passed, 1 collection error in `tests/api/test_orders_edit_api.py`. After the fix, `gate --quick` on that file passes (40 passed).

### Round 1
- `factory/bin/gate 059-build-the-declarations-review --quick` on the declarations, web, nginx and OpenAPI tests: 888 passed, 1 failed (a test still requesting `/declaraciones`). Fixed; `test_permissions.py` and `test_login.py` then passed (43). Ruff and mypy passed.
- CI on the commit before that fix: `frontend`, `nginx` and CodeQL passed; `test` failed only on that same test (2444 passed).
- `npm run lint`, `npm run typecheck`, `npm run gen:api:check`: passed.
- Full Vitest: 351 of 352 passed locally. `boundaries.test.ts` hit its 5 s timeout on this loaded machine; it passes with `--testTimeout=60000`, and the CI `frontend` job passed.
- Full Playwright run: 74 passed, 5 skipped, 1 failed (the contrast issue below). After the fix, the declarations and shell specs passed.

## UX audit
```text
# UX audit
Scope: /declarations (list, detail, reject dialog, photo zoom), sidebar count
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass  no banned decoration
2 pass  the reject dialog is a short task the spec asks for
3 n/a   no inline rename
4 pass  "Rechazar la declaración #12" / "Rechazar declaración"
5 pass  verb-first, no blame
6 pass  reason validated on blur and submit; error clears on edit
7 pass  no new animation
8 pass  Split Pane
9 pass  scrollWidth - clientWidth = 0 at 375 and 1280; targets 44px
10 pass after the list frame fix

## Visual
Screenshots, 375 and 1280, light and dark: C:/Users/nicol/AppData/Local/Temp/claude/s/073291458503/scratchpad/shots
(list, detail, zoom, reject, conflict, ready, notary, notfound)
60-30-10 estimate: about 65 canvas/card, 30 ink and muted, 5 yellow
Glyph / paint issues: none seen

## Domain skills
anti-slop        pass  list keeps its frame and dividers
colour-palette   pass  after fix: list and cards are bordered card surfaces
defaults         pass  default tab and reason; the note is not stored locally
empty-states     pass  stage-empty and filtered-empty, with Limpiar filtros
errors           pass  API messages, Reintentar / Cerrar
forms            pass  submit stays clickable and shows the error
icon-buttons     pass  zoom buttons: 44px, tooltip equals accessible name
keyboard         pass  A, R, arrows, Enter, Esc, zoom keys; focus moves on narrow
labels           pass  search named by icon and placeholder as in the shared FilterBar
loaders          pass  skeleton rows and skeleton detail
motion           n/a   nothing new animates
page-patterns    pass  Split Pane
reduced-motion   n/a   nothing new animates
spacing          pass  4/8 scale
surfaces         pass  one dialog at a time
transitions      n/a   shared dialog unchanged
typography       pass  after fix: nothing under 12px
verbs            pass  Aprobar, Rechazar, Crear pedido, Descargar
viewports        pass  one pane below lg

## Fixes applied
- Flag and loss text in rows: text colour with a coloured icon (was 3.98:1 on the selected row)
- List framed with dividers; detail sections on the card surface
- Hold summary links and the reassign box are 44px targets
- Collapsed-rail count chip from 10px to 12px
- Below lg, Enter focuses the detail and Volver a la lista focuses the row

## Unproven
- Real photos and signatures (stubbed images only)
- Screen reader output beyond axe and accessible names
```

## Log
### Round 1
- An earlier session committed the API field, the retirement, the nginx route, the zoom, the screen and the shell count, without a build.md.
- This session committed the pending e2e spec and tab-name fix, then merged `origin/main` (cash summary move, `POST /api/orders`) and resolved the conflicts in the navs, the nginx README, `app.py` and the tests.
- Fixed the contrast failure axe found, the audit findings above, and the leftover `/declaraciones` in `test_permissions.py`.
- Discarded the block `next dev` adds to `frontend/AGENTS.md`: it is not part of this job.

### Round 2
Feedback 1:
1. **Shortcut guard:** fixed. The guard now also skips `[role='listbox']`, `[role='menu']` and `[role='combobox']`. One test presses `a` and `r` in the open *Motivo* list and `a` on its closed trigger; another presses both in an open Radix menu, the component the user menu uses. Side effect: after choosing a *Motivo* the focus returns to its trigger, so `A` and `R` do nothing until the focus moves elsewhere.
2. **Up to date with `origin/main`:** merged. Conflicts in `CLAUDE.md`, `README.md`, `app/declarations/__init__.py`, `docs/ARCHITECTURE.md`, `docs/DOMAINS.md` and `docs/WEB.md`: kept main's new text (`public_api.py`, `submission.py`, the portal domain) and this branch's removal of the staff Jinja screens.
- **Full check failure:** `tests/api/test_orders_edit_api.py`, new from main, imported `_approved` from the deleted `tests/web/test_declarations.py`. It now imports it from `tests/declaration_fixtures.py`.
- No confirmation step was added to `A`, as the feedback asks.
- Discarded again the block `next dev` adds to `frontend/AGENTS.md`.
