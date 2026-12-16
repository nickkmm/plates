STATUS: READY

# Build: Point-of-sale screen at /orders/new

## Summary
- `/orders/new` is a working one-screen point of sale: order form, customer search with inline creation, plate lines, sticky summary, early duplicate warnings, a local draft and shortcuts.
- The only API addition is `GET /api/orders/cities`. No schema, nginx, menu or `/ingest` change.
- The draft belongs to one user and is removed by a save, a discard or a logout (Next and Jinja).
- Saved, duplicated and replaced an order against the real Flask API. That run found and fixed a `Combobox` bug.
- Rebased onto origin/main (`4b7077d`). Draft PR: https://github.com/nickkmm/plates/pull/261

## Changes
- `app/orders/{api,service,schemas}.py`, `openapi.json`, `schema.d.ts`: `GET /api/orders/cities`.
- `app/web/templates/_nav.html`, `features/shell/components/shell-user-menu.tsx`, `src/lib/order-draft-storage.ts`: logging out removes the draft.
- `src/components/`: `Combobox` (search error, field error, `id`, `onBlur`, asks again on reopen), `toastSuccess` link, `FormField` `required`, `PlateInput` `preview`, new `SuggestInput`. `ApiError.details` in `src/lib/api/errors.ts`.
- `src/features/orders/`: rules (`line-rules`, `customer-rules`, `totals`, `validate-draft`, `order-body`), draft (`draft-schema`, `draft-reducer`, `draft-storage`), `context/`, `hooks/`, `api/`, `components/` with stories.
- `src/app/(app)/orders/new/`: `page`, `loading`, `error`.
- Tests and docs: see Validation and criterion 19.

PR #255 is still open, so `orderKeys` was created here with the shape the spec asks for. Whichever PR merges second will conflict in `features/orders/{index,schemas}.ts` and `api/order-keys.ts`.

## Design plan
- **Pattern:** Form (`page-patterns` no. 3, page variant). Two columns from `xl`; one column with a sticky bottom bar below.
- **Hierarchy:** three titled sections set apart by hairlines, one bordered list of lines, one raised summary. The only yellow action is *Guardar pedido*; the drawn plates are the other yellow.
- **References (structure only, no code):** Checkout Cart (lines left, total and one button right), Checkout Form (hairline groups, total beside the action), Invoice Form with Line Item Dialog (full-width add button, lines kept inline), Invoice Line Items Table (right-aligned tabular amounts), Primitive Combobox. Links in the spec.

## Acceptance criteria
Playwright: `npx playwright test e2e/orders-new.spec.ts`, 12 passed.

1. [x] New customer and two lines: toast, order in the stubbed list, blank form, no draft after a reload.
2. [x] Existing plate and order number warn before saving; the dialog then saves.
3. [x] Both conflicts: two confirmations, and the last request carries both flags. Cancelling forgets them.
4. [x] *Reemplazar* shows the order and "con 3 placas" before `replace: true`; `order_delivered` shows the API's message and keeps the form.
5. [x] Draft kept on reload; gone after discarding, for another user id and after logging out.
6. [x] `tests/web/test_nav_logout.py` passes.
7. [x] Two `Ctrl+Enter` send one `POST`; `Alt+N`, `Enter` and `/` as specified.
8. [x] A network error and a `400` with `lines.1.city` keep everything; the message is on the second line.
9. [x] No link without `records.view`; "Sin permiso para esta pantalla" without `orders.capture`.
10. [x] `axe` clean in light and dark, filled in and with a dialog open; no sideways scroll at 375 px.
11. [x] `test/orders-rules.test.ts` (totals) and `test/orders-draft.test.tsx` (the hook throws).
12. [x] `test/orders-rules.test.ts`: six line types, prefills, seven formats, customer fields per type, locked values still sent.
13. [x] `test/orders-draft.test.tsx`: corrupt, other version, other user, throwing `localStorage`.
14. [x] `test/combobox.test.tsx` and `test/orders-screen.test.tsx`.
15. [x] `TestCities` in `tests/api/test_orders_api.py` passes.
16. [x] `npm run gen:api:check` and `tests/api/test_openapi.py` pass.
17. [x] Lint, typecheck, tests (378) and build pass. Storybook build and its `axe` scan: 869 passed. See the two notes in Validation.
18. [x] The `git diff` is empty; `command-palette.tsx` still opens `/ingest`.
19. [x] `docs/FRONTEND.md`, `docs/WEB.md`, `docs/MIGRATION_PLAN.md`, `frontend/README.md` and `CLAUDE.md` updated; requirement 35 is below.

## Validation
- `gate --quick` on the orders API, OpenAPI, nav logout and CSRF tests: PASS (ruff, mypy, 79 tests).
- `npm run lint`, `typecheck`, `gen:api:check`, `build`: pass.
- `npx vitest run`: 378 passed in the last full run. Three earlier full runs had one failure, always the first case of `test/boundaries.test.ts`, on its 5 s limit. It takes about 4.1 s here with and without this job's tests, because it loads the whole ESLint config. It is an existing test and wasn't changed.
- The Storybook scan ran before the rebase and before the `Combobox` reopen fix; it wasn't repeated. No markup or story changed after it, only story types and that hook.
- Real Flask run on port 5721 with a scratch database (`plates_test_62_manual`, dropped afterwards): `201`; `409`, `409`, `201` with both confirmations; `409`, count, `201` with `replace`, leaving one order.

## UX audit
Scope: `/orders/new`, its dialogs and the changed shared components. Profile: `.ux-profile.md`. Install root: `.claude/skills/`.

### Hard gate
1. Banned anti-aesthetics: pass, with one accepted exception (nested scroll, below).
2. Modal only where needed: pass. Dialogs only for conflicts and destructive actions, never stacked.
3. Single-field rename: n/a.
4. Destructive confirmation: pass. *Reemplazar pedido* names each order and its plates; *Descartar borrador* says what is lost.
5. Copy: pass.
6. Validation on blur, cleared on change: pass (Playwright and unit tests).
7. Motion: pass. No new animation; only the existing primitives.
8. Page pattern: pass, Form.
9. 375 px: pass. No overflow, 44 px controls, focus never under the bar.
10. Visual finish: pass from the screenshots.

### Visual
Screenshots, light and dark, blank, filled and with a dialog: `C:/Users/nicol/AppData/Local/Temp/claude/s/834863302997/scratchpad/{light,dark}-{375,1280}-{blank,filled,viewport,dialog}.png`. Accent (yellow) is well under 10% of the screen.

### Domain skills
| Skill | Result | Evidence |
|---|---|---|
| anti-slop | pass | tokens only, no decoration |
| colour-palette | pass | lines and summary on bordered surfaces, one accent |
| defaults | pass | date, plate type, city and price prefilled; draft with *Descartar* |
| empty-states | n/a | the form is never an empty list; no permission has its own state |
| errors | pass | what happened and what to do, with *Reintentar* |
| forms | pass | blur validation, button always clickable |
| icon-buttons | n/a | every button has text |
| keyboard | pass | Playwright: focus moves, shortcuts, dialogs return focus |
| labels | pass | every field has a visible label; placeholders only show a format |
| loaders | pass | skeletons for the page and the customer, inline on buttons |
| motion, reduced-motion, transitions | n/a | no new animation |
| page-patterns | pass | Form |
| spacing | pass | 4/8 px steps |
| surfaces | pass | see gate 2 and 4 |
| typography | pass | weights up to 600, 12 px only for counts and hints |
| verbs | pass | verb + object, except *Quitar* (its accessible name is "Quitar línea N") and the glossary labels |
| viewports | pass | see gate 9 |

### Fixes applied
*Quitar* was 32 px tall and is now 44 px.

### Accepted exceptions
- The summary's line list scrolls inside the sticky panel when long, so the total and the save button stay visible.
- `defaults` says not to keep sensitive fields locally; the spec requires the draft, so it is tied to one user and removed on logout.

### Unproven
An expired session in the middle of an order, and tablet widths between 375 and 1280 px, weren't checked in a browser.

## Review checklist
1. **Parity with today:** compared field by field with `ingest.html` and `ingest.py`; the list and every intentional removal are below.
2. **Every state of every component:** stories for loading, error, disabled, locked, long list, one and several items; screenshots of the screen blank, filled, with an error and with a dialog at 375 and 1280 px in light and dark.
3. **Every flow end to end:** one run against the real Flask API and a scratch Postgres database: sign in as `point_of_sale`, save an order with a new customer (201), save the same number and plate again (409, 409, 201 with both confirmations), then *Reemplazar* (409, count, 201; one order left). The network error, `400` and `order_delivered` are stubbed in Playwright. An expired session wasn't driven in a browser: the draft is only removed by a save, a discard or a logout.
4. **Keyboard and accessibility:** `axe` clean in light and dark with the form filled in and with a dialog open; Tab at 375 px never leaves a field under the bottom bar; `Ctrl+Enter`, `Alt+N`, `/` and `Enter` covered by Playwright.
5. **Writing rules:** "tú", verb + object buttons, real plurals, no "Ojo:" and the glossary words.
6. **Components in Storybook:** every new presentational component has stories in each state; the Storybook `axe` scan passed on all of them in both themes.

## Parity with `/ingest`
Kept: every header field, the customer fields with their locks and per-type rules, the six line types, the plate format example and message, the city and price prefill, "sin número" plates, the future-date and digits-in-name checks, the duplicate order and duplicate plate confirmations, and replacing an order.

Removed or changed on purpose:
- File upload, declaration prefill and `declaration_id`: the next task.
- The post-save counters (orders, plates, reposiciones, voided, duplicates): the `201` doesn't return them; a toast links to the order.
- The plate type and quantity beside each duplicated plate: the `409` doesn't carry them; order, date and customer show.
- The whole customer list embedded in the page: replaced by the API search.
- The note that replacing takes today's tariff again: the screen sends the price it shows.
- *Guardar como orden nueva* is now *Guardar de todas formas* in the same dialog as *Reemplazar*.
- *Orden* is now *Pedido*, *Pedido # (cliente)* is *Referencia del cliente*, *Guía #* is *Guía* (glossary).
- *Tipo de placa* and *Tipo de línea* can no longer be blank: the API silently skips a line without a plate type.

## Improvements, with reasons
- The warning for a repeated plate also covers the same plate typed twice in this order, before saving.
- *Reemplazar* counts the plates it deletes again when it opens, and can't be confirmed without the count.
- The draft holds personal data, so it belongs to one user and logging out removes it, also from the Jinja pages.
- A failed customer search says so and offers no creation, which avoids creating a customer who already exists.
- `Combobox` asks again when it reopens with the same text. The run against the real API showed the old answer, so a customer just created looked missing.
- A draft left overnight is dated the day it is saved.

## Log
### Round 1
- Resumed a job with no commits; built the endpoint, the shared additions, the screen, its tests and docs.
- Rebased onto origin/main twice (#147 and #161), resolving conflicts in `app/orders/api.py`, `tests/api/test_openapi.py` and `CLAUDE.md` by keeping both sides.
- The run against real Flask showed `Combobox` reusing the last answer when reopened with the same text. Fixed, with a test.
- A save that can't load the chosen customer had nowhere to put the focus. Fixed, with a test.
