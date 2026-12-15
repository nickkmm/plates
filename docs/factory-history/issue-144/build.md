STATUS: READY

# Build: Production order detail panel; retire the Flask detail page

## Summary
- `GET /api/production-orders/{id}` returns the linked declarations' data (`declarations`, no file paths) and each plate's `material`.
- The Flask `/produccion/<id>` detail, its photo routes and template are deleted; nginx 301s `/produccion/<id>` to `/production?order=<id>`.
- Next `/production` gets `OrderDetailPanel` (`?order=<id>`) with data, plates, history, declarations with photo zoom, delivery and the card's steps.
- Docs, OpenAPI and the typed client are updated; draft PR #250.
- Round 3: a failed photo or signature now shows on a muted token surface (no white block in dark mode); an empty card reason shows "Sin dato".

## Design plan (frontend-design)
- Pattern: Kanban / Board (unchanged); the detail is a slide-over laid out as a Detail / Record: name and status, key metadata, then sections.
- Colour: project tokens only (`background`, `foreground`, `muted-foreground`, `border`, status tints for the badges, `bg-white` only behind a loaded photo or signature so they read in dark mode; a failed load uses `bg-muted`). No new accent.
- Type: the app's family; section headings `text-base font-semibold`, rows `text-sm`, labels in muted foreground. No all-caps labels, no eyebrows.
- Layout (ASCII):
  ```
  | Pedido 8001                 (x) |
  | TRANSITOS SAS                   |
  |---------------------------------|
  | (o Por realizar) (Pedido anulado)|
  | Fecha ........... 01/12/2026    |   key/value rows, hairlines (ref 2)
  | ...                             |
  | Placas  [scrolling table frame] |
  | Historial  o--- step / user time|   connector line, undo marker (refs 3, 4)
  | Declaración #12   [Descargar PDF]|
  |   rows + [thumb][thumb]         |   thumbnails open a zoom (ref 5)
  |   [card frame: rows + thumbs]   |
  | Entrega rows + signature on white|
  |---------------------------------|
  |        [Devolver a ...] [Avanzar]|   actions pinned in the footer (ref 1)
  ```
  Left aligned; values in a second column at 40 %.
- Memorable element: the history's connector line with a distinct undo marker ("Devolución"), so a step back never reads as an advance. Everything else stays quiet.
- Review against the brief: dropped a first idea of cards per section (the SaaS-card tell); sections are headings plus hairline rows, only an ownership card gets a frame because it is a distinct record inside a declaration.
- References: the five 21st.dev references from the spec (Resizable Drawer, Key Value List, Activity Timeline, Timeline, Thumbnail image viewer), used for structure only.

## Changes
- `app/production/schemas.py`: `material` on `ProductionPlateOut`; new `ProductionDeclarationCardOut`, `ProductionDeclarationOut`; `declarations` on `ProductionOrderOut`.
- `app/production/api.py`: `_declarations_out()` builds the declarations from `list_declarations_by_production_order` / `list_declaration_cards` with flags instead of paths; plates get `inventory_category(plate_type)`.
- `app/production/service.py`: `PRODUCTION_STATUS_LABELS` moved here; `app/web/app.py` imports it and no longer registers the production blueprint; module docstrings updated (`app/production/__init__.py`, `app/web/app.py`, `app/shared/uploads.py`, `app/declarations/service.py`).
- Deleted `app/production/routes.py`, `app/web/templates/production_detail.html`.
- `app/web/navigation.py`: no `production.order_detail`; `record_detail.html`: "Ver en Producción" links to `/production?order=<id>`.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- `deploy/nginx/routes/production.conf`: the `^/produccion/(\d+)$` 301 and the header comment.
- Front end: `url-state.ts` (`order`, `productionUrl` serializer); new `order-detail-panel.tsx`, `order-detail-summary.tsx`, `order-plates-table.tsx`, `order-timeline.tsx`, `declaration-section.tsx`, `declaration-card-details.tsx`, `order-delivery-details.tsx`, `order-detail-actions.tsx`, `detail-list.tsx`, `order-number-link.tsx` and `src/components/photo-thumbnail.tsx`, each with stories; `order-card.tsx` uses `OrderNumberLink` (plain text on the wall display); `production-content.tsx` mounts the panel and the list row sets `order` (no more `window.location.assign`); `schemas.ts` types and comment; `index.ts` exports the panel; story fixtures; NuqsTestingAdapter in the OrderCard and BoardColumn stories.
- Tests: `tests/api/test_production_api.py` (`TestDetailDeclarations`, new keys), `tests/web/test_production.py` rewritten (retired detail, `TestBadges` kept), `frontend/test/order-detail-panel.test.tsx` (new), `production-board.test.tsx` and `delivery-panel.test.tsx` updated, `frontend/e2e/production.spec.ts` extended.
- `tests/test_nginx_conf.py`: the production.conf test (renamed `test_production_is_routed_to_next_and_the_old_urls_redirect`) also expects the `~ ^/produccion/(\d+)$` block, a 301 to `/production?order=$1`.
- Round 3: `photo-thumbnail.tsx` (wrapper `bg-muted text-muted-foreground`, `bg-white` only on the loaded `<img>`, failed-state accessible name includes "No pudimos cargar la foto"); `order-delivery-details.tsx` (client component; a signature that fails to load shows "No pudimos cargar la firma" on `bg-muted`); `declaration-card-details.tsx` (empty `reason` shows "Sin dato" instead of an empty badge).
- Docs: `docs/PRODUCTION.md`, `docs/FRONTEND.md`, `docs/WEB.md`, `docs/MIGRATION_PLAN.md`, `deploy/nginx/routes/README.md`, `README.md`, `CLAUDE.md`.

## Acceptance criteria
1. [x] Declarations, flags, cards, `is_loss`, `material`, no `_path`: `TestDetailDeclarations` (linked declaration with photos and two cards, unlinked not listed, no photos gives false flags, loss only for PÉRDIDA, material per type, no `_path` key or stored name, `production.view`-only user gets the same data and 404 on the PDF, fields on events/delivery responses) passes in `factory/bin/gate --quick tests/api/test_production_api.py ...` (174 passed).
2. [x] `openapi.json` and `schema.d.ts` contain `ProductionDeclarationOut` and `ProductionDeclarationCardOut`; `tests/api/test_openapi.py` is in the gate's full run; `npm run gen:api:check`: "schema.d.ts matches openapi.json".
3. [x] `routes.py` and `production_detail.html` deleted; `rg "/produccion" app` finds only docstrings; `TestRetiredDetail` asserts no `url_map` rule starts with `/produccion` and `/produccion/<id>` plus both photo URLs answer 404 (passed).
4. [x] `TestBadges` passes with `href="/production?order=<id>"`.
5. [x] `tests/test_nginx_conf.py` asserts the three blocks (passed, round 2); `production.conf` has `location ~ ^/produccion/(\d+)$ { absolute_redirect off; return 301 /production?order=$1; }`; the two existing blocks unchanged.
6. [x] Playwright "closing it removes order from the URL, and a reload reopens it" and the other panel scenarios pass (`npx playwright test e2e/production.spec.ts`: 18 passed).
7. [x] Playwright: order 4 shows "JUAN PEREZ" and the loaded signature image; order 5 shows "Entregado sin firma (antes de la firma digital)".
8. [x] Playwright: a `production.view` user clicks "N.º de pedido 8001", the panel opens in the same document, zooms "Cédula, frente" whose src is `/api/declarations/12/files/id_front` and loads; no step buttons and no "Descargar PDF".
9. [x] Card number and list row open the panel without a page load (Playwright `sameDocument` marker; Vitest row click); `rg "produccion/" frontend/src` finds nothing.
10. [x] Vitest `order-detail-panel.test.tsx`: *Entregar* opens "Entregar pedido 8001" and closes the order panel with no event posted; undoing a delivered order shows the "¿Anular la entrega del pedido 8001?" confirmation before posting.
11. [x] (Round 3) `npm run storybook:a11y -g "Photo|Declaration|Delivery Details"`: 48 passed in light and dark; dark screenshots of DeclarationSection / Loss And Pdf at 375 px and OrderDeliveryDetails / Signed at 1280 px show the failed tiles and signature on the dark muted surface. Stories exist for each new presentational component (loading is the panel's SkeletonBlock; empty/one/many, voided, loss, signed and legacy delivery, failed photo); they typecheck and lint.
12. [x] Playwright "the open order panel has no accessibility violations" in light and dark passes.
13. [x] `rg "produccion/<" docs README.md CLAUDE.md deploy` finds only the redirect descriptions and historical notes (DATABASE.md legacy delivery, MIGRATION_PLAN.md retired URLs).
14. [x] PR #250 has the "Review checklist" (six points, parity list) and the improvements list.

## Validation
- Round 3: `npx eslint` on the three changed files and `npm run typecheck`: PASS; `npm run test -- --run`: PASS (37 files, 307 tests); `npm run build-storybook` then `STORYBOOK_PORT=5610 npx playwright test --config playwright.storybook.config.ts -g "Photo|Declaration|Delivery Details|DeliveryDetails"`: PASS (48), after fixing a `label-content-name-mismatch` on the failed thumbnail.
- Round 2: `factory/bin/gate 051-build-the-production-order --quick tests/test_nginx_conf.py`: PASS (14 passed).
- `factory/bin/gate 051-build-the-production-order --quick tests/api/test_production_api.py tests/web/test_production.py tests/web/test_records.py tests/web/test_permissions.py`: PASS (ruff, mypy, 174 passed).
- `cd frontend && npm run lint && npm run typecheck && npm run gen:api:check && npm run test -- --run`: PASS (37 files, 307 tests).
- `cd frontend && PORT=5610 npx playwright test e2e/production.spec.ts`: PASS (18 tests; the axe-on-panel test failed first on the scrollable table, fixed by making the frame a focusable region).

## UX audit
```text
# UX audit
Scope: the /production order panel (order-detail-panel and its sections), PhotoThumbnail, the card number link
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1. pass: no banned aesthetics (no glass, gradients, cartoon empty states); screenshots.
2. pass: read-only record detail in a slide-over (surfaces), photo zoom in a dialog.
3. n/a: no inline rename.
4. pass: undoing a delivery reuses the named ConfirmDialog "Anular entrega" (Vitest).
5. pass: verb-first buttons (Empezar realización, Devolver a ..., Descargar PDF, Reintentar, Cerrar); errors use the API message, no blame.
6. n/a: no form fields.
7. pass: no new motion; Sheet and Dialog keep their motion-reduce classes.
8. pass: Board (6) with a Detail / Record slide-over, as the spec names.
9. pass: 375 px screenshots, scrollWidth <= clientWidth, the plates table scrolls inside its frame; buttons 44 px.
10. pass: screenshots show framed table, hairline rows, section headings above meta size.

## Visual
Screenshots (scratchpad, light/dark, 375/1280): panel-1-*, panel-4-*, bottom-*, zoom-dark-375.
60-30-10: neutral surface dominates, muted labels secondary, status tints and plate colors the accent.
Glyph / paint issues: none seen.

## Domain skills
anti-slop | pass | no decoration, sections are headings + hairlines
colour-palette | pass | tokens only; photos and signature on white
typography | pass | two sizes, one weight for headings
spacing | pass | 4/8 rhythm (gap-2/3/6, py-2)
viewports | pass | 375 screenshots, no page overflow
page-patterns | pass | Board + Detail slide-over
surfaces | pass | slide-over for the record, dialog for the zoom, one sheet at a time
keyboard | pass | focus trap/return in SidePanel; Esc closes the zoom and focus returns (Playwright)
loaders | pass | skeleton in the panel; images lazy
empty-states | pass | "Este pedido no tiene placas", "Sin cambios todavía", 404 with Cerrar
errors | pass | API message with Reintentar; "No pudimos cargar la foto", "No pudimos cargar la firma"
verbs | pass | verb-first labels
labels | n/a | no inputs
forms, defaults | n/a | no form
icon-buttons | pass | close buttons have sr-only "Cerrar"
motion, transitions, reduced-motion | pass | no new animation

## Fixes applied
- Plates table frame made a focusable labelled region (axe scrollable-region-focusable).
- Round 3: failed photo and signature states on `bg-muted` / `text-muted-foreground` (colour-palette, dark mode); failed thumbnail's accessible name includes its visible text (axe label-content-name-mismatch).

## Unproven
- none
```

## Log
### Round 1
- Implemented the spec: API fields and tests, Flask detail removal and its tests, nginx redirect, the Next order panel with stories and tests, docs.
- Decisions: the card number is plain text on the wall display (the panel never shows there); voided plates carry an "Anulada" badge; the plates table frame is a focusable region for keyboard scrolling (axe).
- `frontend/AGENTS.md` is rewritten by `next dev` during Playwright runs; restored it each time, not committed.
- Opened draft PR #250.

### Round 2
- Gate failure: `tests/test_nginx_conf.py::test_production_is_routed_to_next_and_the_old_board_url_redirects` listed only the two old blocks of `production.conf`, so the new `/produccion/<id>` redirect (requirement 11) made it fail. Updated the test to expect the new block (`absolute_redirect off; return 301 /production?order=$1;`) and renamed it; `--quick tests/test_nginx_conf.py` passes. Pushed 75a2206.

### Round 3
- review-ui (CHANGES) finding 1: the failed-photo tile was `bg-white text-neutral-700` in both themes, a white block in dark mode. The thumbnail wrapper is now `bg-muted text-muted-foreground` and `bg-white` sits only on the loaded `<img>`. The signature well, which could also fail to load, now catches `onError` and shows "No pudimos cargar la firma" on `bg-muted`. Checked with dark screenshots of the stories at 375 and 1280 px.
- The Storybook axe scan then reported `label-content-name-mismatch` on the failed thumbnail (visible text not in its `aria-label`); the failed thumbnail's name is now "<label>: No pudimos cargar la foto". 48 Storybook a11y checks pass.
- review-ux note (optional, done): an empty card `reason` now shows "Sin dato" instead of an empty Motivo badge.
- Not changed: review-ui note on a fade hint for the plates table at 375 px (non-blocking follow-up); review-security note on step-permission POSTs returning the declarant's data (pre-existing response shape, roles grant view together with the step permissions); review-code cosmetic import-order note.
- Pushed df41663, 15edda9, cc6127b.
