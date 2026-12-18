STATUS: READY

# Build: Prefill the point of sale and retire /ingest

## Summary
- `/orders/new` fills itself from a dropped pedido (PDF or Excel) or `?declaration_id=N` through `POST /api/order-drafts`, asks before replacing typed data, and shows notices under their fields.
- The drafts API returns `{field, message}` notices and `customer_id`; the save's `409 declaration_unusable` carries `attended_order`.
- The browser draft keeps its source (`DRAFT_VERSION` 2), allows a blank plate type (asked for on save) and sends `declaration_id`.
- nginx (`pos.conf`), `next.config.ts`, menu, palette, Flask landing and *Crear pedido* move to `/orders/new`; `/ingest` templates, routes and tests are deleted.
- Round 2: merged `origin/main` (#266, the Next.js duplicates review at `/orders/duplicates`, `/review` retired) and kept both sides; Flask tests no longer use `/review` or `/ingest` as a sample page.
- Round 3: merged `origin/main` again (#268, the Next.js public declaration form at `/declaracion`, Jinja `/declaracion` retired) and kept both sides.
- Draft PR #267; merge outside point-of-sale hours.

## Design plan (frontend-design)
- Subject: the counter's order capture; the job of this change is to turn a pedido or a declaration into a filled form fast and make the gaps obvious.
- Color: the project tokens only. Info tint (`--info`/`--info-tint`) for the "loaded" banner, danger tint for refusals, `text-warning` for field notices (same tone as the existing "Ya está en el pedido" warning). No new colors.
- Type: the app's family and scale; notices at the field-hint size, one banner sentence.
- Layout: a *Cargar pedido* section at the top of the existing form column (reference 2: the drop zone as one labelled block of a longer form; reference 1: formats and size on one line), the banner as a thin tinted strip with one sentence and one inline link (reference 3), the summary column unchanged (reference 4). At 1280x800 N.º de pedido stays above the fold (checked on the screenshot).
- Principles: the boldness is the per-field notice (warnings live where they are fixed); everything else reuses existing components (FileDropzone, ConfirmDialog, FormSection, OrderLink).
- Review against the brief: the first idea, a separate upload step page, read like the old two-page flow; changed to the in-form section so nothing navigates away.

## Changes
- `app/orders/drafts.py`, `schemas.py`, `drafts_api.py`, `api.py`, `service.py`, `pdf_extract.py`: notice shape, `customer_id`, Spanish texts, 409 with `attended_order` (race included). `openapi.json`, `frontend/src/lib/api/schema.d.ts` regenerated.
- Deleted `app/orders/routes/ingest.py`, `app/web/templates/ingest.html`, `ingest_pdf.html`, `tests/web/test_ingest.py`, `test_ingest_pdf.py`; blueprint unregistered; `app/web/navigation.py` NAV_ITEMS first entry `/orders/new`; comments that named `/ingest` as live fixed.
- Tests: `tests/declaration_fixtures.py` gains `two_card_declaration`; `tests/api/test_order_drafts_api.py`, `test_orders_create_api.py`, `test_openapi.py` and the web tests that used `/ingest` as a sample page moved to remaining pages; `tests/test_nginx_conf.py` checks `pos.conf`.
- `deploy/nginx/routes/pos.conf` + README; `frontend/next.config.ts` redirects.
- Front end: `draft-schema.ts` (source, blank plate type), `draft-storage.ts` (v2), `draft-reducer.ts` (notices, `load`, `unlinkDeclaration`), `draft-from-api.ts`, `order-banner.ts`, `api/use-order-drafts.ts`, `hooks/use-prefill.ts`, `context/order-prefill-context.tsx`, `components/load-order-section.tsx`, `components/order-form-banner.tsx` (+ stories), `use-save-order.ts` (structured banner, declaration refusal, toast, declarations refresh), `order-body.ts`, `line-rules.ts`, `validate-draft.ts`, field components and shared `FormField`/`Combobox`/`FileDropzone` gain `notice`/`error`, `plate-line.tsx` (exempt plates), save button and Ctrl+Enter wait while reading, page in Suspense.
- Shell: `nav.ts` (`pos` entry, `activeHref` longest match), sidebar, palette, `order-block.tsx` (`next/link`).
- Docs: CLAUDE.md, README.md, frontend/README.md, docs WEB, FRONTEND, DOMAINS, ARCHITECTURE, PRODUCTION, DATABASE, MIGRATION_PLAN, SIIGO_INTEGRATION.

### Round 2 (merge of origin/main)
- Conflicts resolved keeping #266 and this PR together: `nav.ts`, `sidebar-nav.tsx`, `shell/index.ts` take #266's `activeNavEntry` (longest matching href, which also makes *Punto de venta* the only active entry on `/orders/new`), replacing this PR's `activeHref`; `shell-nav.test.ts` keeps #266's tests plus the `/orders/new` cases (three `/orders` entries now).
- `app/orders/__init__.py`, `app/orders/routes/__init__.py`, `README.md`, `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/DOMAINS.md`, `docs/WEB.md` (the `/orders/new` and `/orders/duplicates` rows, no `/ingest` or `/review` rows, no `review.html`), `deploy/nginx/routes/README.md` (`duplicates.conf` and `pos.conf`), `tests/test_nginx_conf.py` (both route tests): both sides kept, no `review.py` or `ingest.py` left.
- `ingest.html` and `tests/web/test_ingest.py` (modified on main) stay deleted.
- Sample pages: `tests/web/test_login.py` uses `/records/42/edit` (redirect to login with `next`, stale session) and `/records/search-pdf` (200 after login) instead of `/review`; `tests/web/test_permissions.py` role-change test now starts a user with an inventory-only role (403 on `/records/search-pdf`), switches it to `production` and gets 200 after the token refresh, and the old-cookie test uses `/records/42/edit` instead of `/ingest`; `test_login.py`, `test_permissions.py`, `test_roles.py` merge #266's `/orders/duplicates` and `/api/plates` samples with this PR's `/orders/new` and `/api/orders/cities`.
- `frontend/test/shell.test.tsx`: no nav entry is legacy any more, so the full-page-load palette test registers a legacy command (`/records/41/edit`); `isLegacyHref` cases drop `/review` and add `/orders/new?declaration_id=3` as a router href.

### Round 3 (second merge of origin/main)
- `app/web/app.py`: neither `ingest_bp` (this PR) nor `public_declaration_bp` (#268) is registered any more.
- `tests/web/test_ingest_pdf.py` (deleted here, changed on main) and `tests/web/test_public_declaration.py` (deleted on main, changed here) stay deleted; #268's "a multi-megabyte pedido is not refused for its size" test, which main had moved into `test_ingest_pdf.py`, now lives in `tests/web/test_records_search_pdf.py` against `/records/search-pdf`.
- `tests/web/test_csrf.py` docstring: no `/ingest/pdf` nor `/declaracion` bullet.
- `docs/WEB.md`: only the Next `/orders/new` row (no `/ingest` or Jinja `/declaracion` rows), no `ingest*.html` or `declaration*.html` template rows, and the body-size paragraph names `POST /api/order-drafts` plus #268's 40 MB `/api/public/declarations`.
- `frontend/README.md`: this PR's `/orders/new` sentence plus #268's `/declaracion` rewrite sentence. `next.config.ts` auto-merged: this PR's `/ingest` redirects beside #268's rewrites and headers.

## Acceptance criteria
1. [x] Drafts API tests (one notice per line with `field`, no "—"/"(s)", `customer_id` known/unknown/declaration): gate quick on `tests/api` passed.
2. [x] Save with an attended declaration answers 409 with `attended_order`, a rejected one null, nothing saved: `tests/api/test_orders_create_api.py` (gate quick: 67 passed with test_openapi).
3. [x] Dropping the pedido fills header and lines, banner, save sends those values: e2e "dropping the pedido fills the form..." passed.
4. [x] Ask first, cancel keeps, confirm replaces: e2e passed.
5. [x] `invalid_file` and aborted request keep the data, second try works: e2e passed.
6. [x] Second-line notice under its field, gone once filled; blank plate type sends no request, "Elige el tipo de placa.": e2e passed.
7. [x] `/ingest?declaration_id=3` ends on `/orders/new`, banner, no plate warning, sends `declaration_id: 3`: e2e passed.
8. [x] Reload keeps edits and 3; after save, discard and file load the next save sends null: same e2e.
9. [x] Attended declaration on opening and on saving with `/orders?order=41` link; next save null; `abc` not found: e2e passed (vitest also covers `0`, `-1`).
10. [x] axe light and dark with the loaded banner and notices, no sideways scroll at 375 px: e2e passed.
11. [x] `tests/test_nginx_conf.py` checks the three locations of `pos.conf`: 18 passed.
12. [x] `shell-nav.test.ts` (Punto de venta `/orders/new`, not legacy, `activeHref`), `shell.test.tsx` (only active entry on `/orders/new`, `/orders` activates Pedidos), `declarations.test.tsx` and e2e: new *Crear pedido* link; vitest 577 passed.
13. [x] `tests/web/test_roles.py`: a `point_of_sale` user lands on `/orders/new` and the Jinja menu links there (gate quick on tests/web passed).
14. [x] `git ls-files | grep -E 'ingest(_pdf)?\.html|routes/ingest\.py|web/test_ingest'` prints nothing; `git grep -n '/ingest' -- app frontend/src` shows no link or comment presenting it as live (only the applied migration `0020` comment, which the spec excepts).
15. [x] Deleted test classes mapped below; the three texts of requirement 30 are below.
16. [x] `git grep -n 'not routed yet' -- CLAUDE.md docs/FRONTEND.md` only matches the public declaration form; `docs/WEB.md` documents the notice shape, `customer_id` and the save's 409.

### Deleted test classes and their coverage
- test_ingest.py: TestIngestPostRoute -> TestCreate/TestFieldErrors (test_orders_create_api); TestIngestDuplicateWarning, TestIngestOrderDuplicateWarning -> TestConflicts; TestIngestPaymentMethodRequired -> TestFieldErrors; TestIngestCustomerCapture -> `test_every_header_and_customer_field_is_saved`, `test_a_stored_customer_only_gets_what_it_lacks`, TestCustomerFields; TestIngestCustomerFieldset -> gone with the page markup (customer fields tests and stories of the screen); TestIngestPlateLineFieldsPersist -> `test_per_line_city_reason_brand_and_price`; TestIngestStickyRoundTrip -> e2e "a network error and a 400 ... keep everything typed" and the refused-file/declaration e2e; TestIngestFromDeclaration -> TestDeclarationDraft (drafts API), TestDeclarations (create API), e2e declaration tests; TestIngestCustomerDocumentRequired -> TestFieldErrors and the stored customer test.
- test_ingest_pdf.py: TestFormFromDraftHeaderShape -> gone with the form helpers (the drafts API tests check the key sets); TestAuth -> TestAccess; TestUploadForm -> e2e drop zone tests; TestParsedReview, TestNotices, TestFase4FooterPrefill, TestExcelUpload -> TestFileDraft, core pdf/xlsx extract tests, `test_nothing_is_written`; TestGracefulFailure -> TestBadFiles; TestSavingWhatThePdfProduced -> `test_a_completed_draft_creates_the_order`; TestManualFlowUnchanged -> the screen's existing e2e and vitest.
- test_orders_create_api.py TestParity: removed, `/ingest` no longer exists to compare against.

## PR description text (requirement 30)

### Review checklist

1. **Parity with today.** Every field, action, message and permission of `ingest.html` and `ingest_pdf.html` (and `routes/ingest.py`) is listed below as present or removed with its reason; every rule only the deleted tests covered has an API test (`tests/api/test_orders_create_api.py`, `tests/api/test_order_drafts_api.py`).
2. **Every state of every component.** Stories: `OrderFormBanner` (file, file with notices, declaration linked and as text, attended, refused on save, not found, network failure, retrying), `FileDropzone` (`RefusedByTheScreen` added to idle, drag over, wrong type, too large, disabled), `TextField`/`ChoiceField`/`Combobox`/`FormField` `WithNotice`. Screenshots at 375 and 1280 px, light and dark.
3. **Every flow end to end.** `e2e/orders-new.spec.ts` (21 tests, API stubbed): file drop, ask-first, `invalid_file`, aborted request, notices, blank plate type, `/ingest?declaration_id=3`, reload, save/discard/file unlinking, attended declaration on opening and on save, `abc`. pytest covers the real parsing and saving.
4. **Keyboard and accessibility.** axe clean in light and dark with the loaded banner and notices; the banner takes the focus; notices tied by `aria-describedby`; Ctrl+Enter waits while a file is read; no sideways scroll at 375 px.
5. **Writing rules.** Notice texts use tú, "pedido", "N.º de pedido", dd/mm/yyyy, no em dashes, no "(s)" (asserted in `test_order_drafts_api.py`); "orden" texts of the declaration refusals and file errors say "pedido".
6. **Components in Storybook.** New `OrderFormBanner` stories; `notice` states added to the shared field components.

### Parity with the old screens

**`ingest.html`**
- Fecha, N.º de pedido, Forma de pago (required), Tipo/N.º de comprobante, Guía, Pedido # del cliente (*Referencia del cliente*), Fecha de entrega, Fecha de pago, Responsable del despacho, Quien recibe, Observaciones: present (`OrderHeaderSection`).
- Customer fieldset (type, document, relation, phone, email, address, neighborhood, municipality; stored values locked; link to *Clientes* for `customers.manage`): present (`CustomerSection`).
- Lines table (line type, plate type, desde/hasta, city, quantity, reason, brand, value, Quitar, add a line), tariff prefill, COLOMBIA suggestion, format hints: present (`PlateLine`).
- Pre-filled from a declaration (`?declaration_id=`), with its own notices and a link to it: present (banner, link for `declarations.review`).
- Notices list from the file or declaration: present, now under each field, the rest in the banner.
- Attended declaration error with a link to the attending order: present (link for `records.view`).
- Order number duplicates (save as new / Reemplazar with confirm): present (`SaveConflictDialog`, `ReplaceOrderDialog`).
- Plate duplicates confirmation: present (dialog), plus early warnings while typing.
- Sticky values across a refused save: present (the draft is never cleared by a failure).
- Saved summary panel (counts, reposiciones, anuladas, possible duplicates link to *Revisión*, replaced counts, attended declaration, review notes): replaced by the toast with *Ver pedido* (and "La declaración #N quedó atendida."); the order panel in `/orders` shows the rest. Removed: the per-save counts panel, because the order panel already shows the saved plates and flags.
- Upload link to `/ingest/pdf`: replaced by the *Cargar pedido* zone on the same screen.
- `orders.capture` permission: present (screen and API).

**`ingest_pdf.html`**
- File field (PDF or .xlsx): present (`FileDropzone`, drag or choose, 12 MB).
- "No scans" hint: removed; the API's message for an unreadable file says what to do.
- Percentage progress bar: removed on purpose (spec): `fetch` reports none; "Leyendo el archivo" instead.
- "Ingresar manualmente": removed, the form is on the same page.
- Steps list: removed, the screen is one page.
- Network error alert: present, next to the zone.
- Legacy field name `pdf`: removed with the page; the API takes `file`.

### Improvements
- Notices sit under the field they are about and go away when it changes, instead of a list at the top: the person fixes them where they are.
- A file with no readable date leaves the date blank (required) instead of today, so a wrong date is never saved silently.
- A line with no plate type asks for it instead of being skipped by the save.
- The read happens before the question, so a failed file never asks pointlessly.
- On `/orders/new` only *Punto de venta* is active in the menu (longest matching entry).

## UX audit
```text
# UX audit
Scope: /orders/new (Cargar pedido section, form banner, field notices, blank plate type), shell nav active entry, Crear pedido link
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no banned aesthetics; project tokens only (screenshots).
2 pass: no new modal for an edit; the only dialog is the replace confirmation.
3 n/a: no rename.
4 pass: replacing typed data is confirmed: "Reemplazar los datos del pedido", verb "Reemplazar datos", names the source.
5 pass: verb-first labels (Reemplazar datos, Reintentar, Cancelar); messages name the fix, no blame.
6 pass: validation unchanged (blur); notices clear on change; errors replace notices.
7 pass: only the existing spinner, with motion-reduce:animate-none.
8 pass: Form pattern, page variant (docs/FRONTEND.md, Point of sale).
9 pass: e2e checks no sideways scroll at 375 px with a loaded file; 44 px targets via shared components.
10 pass: screenshots look finished: banner strip, dashed zone, notices in warning tone.

## Visual
Screenshots: pos-empty-1280.png, pos-loaded-1280-light.png, pos-loaded-1280-dark.png, pos-loaded-375-light.png, pos-loaded-375-dark.png (stubbed API on next dev, port 5800)
60-30-10 estimate: neutral surfaces ~60, ink text/borders ~30, yellow primary + info/warning accents ~10.
Glyph / paint issues: none.

## Domain skills
forms | pass (note: Guardar pedido is disabled while a file is read, as the spec requires; docs/FRONTEND.md and the spec win over the skill)
labels | pass: every new control is labelled; the zone keeps its visible prompt
errors | pass: refusals say what happened and what to do; network failure offers Reintentar
verbs | pass
keyboard | pass: banner takes focus; dialog focus starts on Cancelar and returns; Ctrl+Enter waits while reading
viewports | pass (375 and 1280 screenshots, e2e overflow check)
loaders | pass: inline "Leyendo el archivo" with spinner, no fake percentage
empty-states | n/a: no empty view added
surfaces | pass: inline section and banner, one confirm dialog for a destructive replace
motion | pass
colour-palette, typography, spacing, anti-slop | pass from screenshots
defaults | pass: the source survives reload, cleared by save/discard/logout/other source
icon-buttons, transitions, reduced-motion, page-patterns | n/a or unchanged

## Fixes applied
- flushSync warning when the not-found banner was shown from the URL effect: the load now runs in a microtask.

## Unproven
- none
```

## Validation
- `factory/bin/gate 070-prefill-the-point-of --quick -n auto tests/api tests/web tests/core/test_pdf_extract.py tests/core/test_xlsx_extract.py tests/core/test_ingestion.py tests/core/db/test_customers.py tests/core/db/test_orders.py tests/test_nginx_conf.py`: ruff and mypy pass, 1560 passed, 2 failed (contract oneOf constant and a test helper argument clash), both fixed; rerun of the two files: 67 passed.
- `pytest tests/test_nginx_conf.py`: 18 passed.
- `npm run lint`: pass. `npm run typecheck` (tsc): pass. `npm run test -- --run`: 53 files, 577 passed. `npm run gen:api:check`: matches. `npm run build`: pass.
- `PORT=5800 npx playwright test e2e/orders-new.spec.ts`: 21 passed. `e2e/declarations.spec.ts e2e/shell.spec.ts e2e/dashboard.spec.ts`: 29 passed.
- Round 2: `factory/bin/gate 070-prefill-the-point-of --quick -n auto tests/api tests/web tests/test_nginx_conf.py tests/core`: ruff, mypy pass; 2538 passed, 2 failed (`test_permissions.py`: `/review` and `/ingest` samples brought in by the merge), fixed; rerun of `test_permissions.py test_login.py`: 43 passed.
- Round 2: `npm run lint`, `typecheck`, `gen:api:check`, `build`: pass. `npx vitest --run`: 607 of 608 passed, the one failure (`boundaries.test.ts`, an eslint run under load) passes alone (4 passed). `PORT=5800 npx playwright test e2e/orders-new.spec.ts e2e/shell.spec.ts e2e/declarations.spec.ts e2e/dashboard.spec.ts e2e/duplicates.spec.ts`: 62 passed.
- Round 3: `factory/bin/gate 070-prefill-the-point-of --quick -n auto tests`: ruff, mypy pass, 2585 passed. `npm run lint`, `typecheck`, `gen:api:check`, `build`: pass. `npx vitest --run`: 55 files, 628 passed. `PORT=5800 npx playwright test e2e/orders-new.spec.ts e2e/shell.spec.ts e2e/declarations.spec.ts`: 38 passed; `e2e/declaration.spec.ts e2e/declaration-stack.spec.ts`: 30 passed, 1 skipped.

## Log
### Round 1
- Backend: notice shape, `customer_id`, the save's 409 with `attended_order`, Spanish texts; removed `/ingest` routes, templates and tests after mapping each test to API coverage; moved the sample-page tests.
- Restored `tests/declaration_fixtures.py`, which an earlier write had replaced, and added `two_card_declaration` to it.
- Fixed the two gate failures (contract `oneOf` now lists `DeclarationUnusableResponse`; `_declaration_body` takes its id positionally).
- Front end: source-aware draft, blank plate type, notices, file and declaration prefill, banner, routing switch, nav active entry, stories, vitest and Playwright tests; docs.
- Stopped by an API rate limit mid-build and resumed from the uncommitted worktree.

### Round 2
- Feedback 1 (merge origin/main, keep #266 and this PR together, no `/review` sample pages): merged `origin/main` into the branch (merge commit 3fa8de9), resolved 18 conflicts as listed under Changes, "Round 2", and fixed the stale `/review` references in `CLAUDE.md` that auto-merged.
- Moved every Flask test that used `/review` (or `/ingest`, reintroduced by the merge) as a sample page to `/records/search-pdf` or `/records/<id>/edit`, which still exist; the role-change test needed a role without `records.view`, since every remaining Flask page asks for it.
- Ran the checks above and pushed.

### Round 3
- Feedback 2 (merge origin/main again for #268, keep both sides): merged `origin/main` (merge commit e23425d) and resolved the 6 conflicts as listed under Changes, "Round 3"; kept #268's rewrites, headers, nginx routes, deleted templates and routes and docs.
- Moved #268's multi-megabyte upload test to `/records/search-pdf`, since both files it lived in are deleted.
- Ran the checks above and pushed.
