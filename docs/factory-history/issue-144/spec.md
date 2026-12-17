# Production order detail panel; retire the Flask detail page

> Issue #144: Build the production order detail panel and retire the Jinja detail page

## Summary
- The order detail moves from the Flask page `/produccion/<id>` into a side panel on the Next `/production` board, opened with `?order=<id>`.
- `GET /api/production-orders/{id}` gains the linked declarations' data (declarant, which photos exist, ownership cards) and each plate's material, so the panel can show everything the Jinja page shows. No file paths are exposed.
- The panel shows the header, plates, timeline, state actions (same rules as the card), the declaration blocks with photo thumbnails and zoom, and the *Entrega* block with the signature or the legacy text.
- nginx answers `/produccion/<id>` with a 301 to `/production?order=<id>`. `app/production/routes.py`, `production_detail.html` and their web tests are deleted. `_production_badge.html` stays.
- The status labels move out of `routes.py` before it is deleted. The docs that describe the Flask detail are updated.

## Context

Back end:
- `app/production/routes.py`: the Flask detail `GET /produccion/<int:order_id>` (renders `app/web/templates/production_detail.html`) and two photo routes (`.../declarations/<id>/file/<kind>`, `.../declarations/<id>/cards/<card_id>/photo/<side>`). It also defines `PRODUCTION_STATUS_LABELS`, which `app/web/app.py` (lines ~103-104, 195, 270) imports and exposes as the Jinja global `production_status_labels` for `_production_badge.html` (still used by `declarations.html`, `declaration_detail.html` and `record_detail.html`).
- `app/web/navigation.py` line 35 names the endpoint `production.order_detail` as an active endpoint of the Producción nav entry. `app/web/templates/record_detail.html` line 60 links "Ver en Producción" with `url_for('production.order_detail', ...)`.
- `app/production/api.py`: `_order_out()` builds `ProductionOrderOut` (`app/production/schemas.py`) with `plates`, `events` (from `service.timeline`), `declaration_ids` and `delivery` (`ProductionDeliveryOut`: `legacy`, `received_by_name`, `received_by_document`, `delivered_at`, `delivered_by`, `has_signature`). `GET /api/production-orders/{id}/delivery/signature` serves the signature PNG (`production.view` or `records.view`).
- `app/declarations/repository.py`: `list_declarations_by_production_order(conn, order_id)` and `list_declaration_cards(conn, declaration_id)` return `DeclarationRecord` / `DeclarationCardRecord`. The declarant is in `submitted_data["declarant"]` (`name`, `document_type`, `document_number`, `phone`). Photos: `declarant_id_front_path`, `declarant_id_back_path`, and per card `card_front_path`, `card_back_path`, `used_plates_photo_path`. `REASON_LOSS` marks the loss reason.
- `app/declarations/api.py` already serves `/api/declarations/{id}/files/{kind}`, `/cards/{card_id}/photos/{side}` and `/pdf`. `service.may_download` lets `production.view` open only the cédula and card photos of a linked declaration, and lets only `declarations.review` open the PDF (approved declarations only).
- The Jinja page derives each plate's material with `app/shared/normalize.inventory_category(plate_type)`. The API's `ProductionPlateOut` has no material today.
- Tests: `tests/web/test_production.py` (detail, photos and the badge tests `TestBadges`, which cover the declarations and records screens and must survive), `tests/api/test_production_api.py`, `tests/api/test_openapi.py`.
- Routing: `deploy/nginx/routes/production.conf` sends `= /production` to Next and 301s `= /produccion`. `deploy/nginx/routes/users.conf` has the regex-redirect pattern to copy (`location ~ ^/usuarios/(\d+)$ { absolute_redirect off; return 301 /users?user=$1; }`).

Front end (`frontend/src/features/production/`):
- `url-state.ts`: `PRODUCTION_URL_STATE` (nuqs). `components/production-content.tsx` reads it, wires the board/list/wall views and mounts `ProductionDialogs`. The list's `onOpen` does `window.location.assign('/produccion/<id>')`. `components/order-card.tsx` links the number to `/produccion/<id>`.
- `context/production-board-context.tsx`: `deliveringId` (opens `DeliveryPanel`) and `voidingOrder` (the `ConfirmDialog` before undoing a delivery), both rendered by `components/production-dialogs.tsx`.
- `api/use-production-order.ts` (`useProductionOrder(id)`, the detail query), `api/use-move-order.ts`, `steps.ts` (`mayAdvance` / `mayUndo`), `components/order-card-actions.tsx` (the card's step buttons and menu), `schemas.ts` (`PRODUCTION_STATUS_LABELS`, `ADVANCE_LABELS`).
- `components/delivery-panel.tsx` is the pattern for a connected side panel (`SidePanel`, skeleton, 404 "No encontramos este pedido" with *Cerrar*, error with *Reintentar*). `features/customers/components/customer-panel.tsx` and `customers-view.tsx` show the `?customer=<id>` panel-in-URL pattern (`parseAsInteger`, the last id stays mounted while the panel closes).
- Shared: `src/components/side-panel.tsx`, `plate.tsx` (`<Plate>`), `status-badge.tsx`, `empty-state.tsx`, `skeleton-variants.tsx`, `confirm-dialog.tsx`, `ui/dialog.tsx`, `ui/table.tsx`; `src/lib/format.ts` (`formatDate`, `formatDateTime`, `formatPlate`); `usePermission` / `<Can>` from `@/lib/auth`.
- Tests: Vitest in `frontend/test/*.test.tsx` (e.g. `delivery-panel.test.tsx`), Storybook stories next to components (`*.stories.tsx`, fixtures in `components/story-fixtures.ts`), Playwright in `frontend/e2e/production.spec.ts` (stubs `/api/auth/me` and `/api/production-orders**`, runs axe).
- `frontend/src/features/shell/nav.ts` already has the production entry as a Next link (`legacy: false`); nothing to flip there.

Design references (21st.dev, inspiration only):
1. Resizable Drawer, https://21st.dev/@haassiib/components/drawer-panel: a right-side record panel with title, subtitle and the primary actions pinned in the footer.
2. Key Value List, https://21st.dev/@corr/components/key-value-list: label/value rows with hairlines for the order data, declarant and card fields.
3. Activity Timeline, https://21st.dev/@olewandowski1/components/timeline-3: a compact vertical event list with actor, action and time aligned right.
4. Timeline, https://21st.dev/@kuratlielia/components/timeline: the connector line and a muted secondary line per event, for telling undo steps apart.
5. Thumbnail image viewer, https://21st.dev/@ibrandify/components/thumbnail-image-viewer: a row of thumbnails that opens one large image, for the photo zoom.

## Requirements

API
1. Add `material: str | None` to `ProductionPlateOut`, filled with `inventory_category(plate_type)` (the same value the Jinja page shows).
2. Add `declarations: list[ProductionDeclarationOut]` to `ProductionOrderOut` (keep `declaration_ids` unchanged). It holds the declarations from `list_declarations_by_production_order`, ordered by id. Each `ProductionDeclarationOut` has: `id`, `status`, `declarant_name`, `declarant_document_type`, `declarant_document_number`, `declarant_phone` (all `str | None`, read from `submitted_data["declarant"]`), `has_id_front`, `has_id_back` (bool), and `cards: list[ProductionDeclarationCardOut]` in `position` order. Each card has `id`, `plate_number`, `vehicle_type`, `reason`, `is_loss` (`reason == REASON_LOSS`), `plate_quantity`, `transit_license`, `engine_number`, `chassis_number`, `registered_in`, `vehicle_brand`, `has_front`, `has_back`, `has_used_plates` (bool). Put the models in `app/production/schemas.py`. Build them in `app/production/api.py` or a helper in `app/production/service.py`; keep the route thin. No stored file name or path, no signature, notarized PDF, review data, IP or owner data in the response.
3. The new fields come back from every endpoint that returns `ProductionOrderOut` (detail, `events`, `delivery`).
4. Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`npm run gen:api`).
5. Move `PRODUCTION_STATUS_LABELS` to `app/production/service.py`. `app/web/app.py` imports it from there and keeps the `production_status_labels` Jinja global. Update the comment in `frontend/src/features/production/schemas.ts` that points at `routes.py`.

Flask removal
6. Delete `app/production/routes.py` and its blueprint registration in `app/web/app.py`, and `app/web/templates/production_detail.html`. Keep `_production_badge.html`. Afterwards no Flask URL rule starts with `/produccion`.
7. Remove `production.order_detail` from `app/web/navigation.py`. Point "Ver en Producción" in `record_detail.html` at `/production?order={{ order.id }}` (a plain href).
8. Update the comments and docstrings that describe the Flask detail: `app/production/__init__.py`, the `app/web/app.py` module docstring, `app/shared/uploads.py` (line ~8), `app/declarations/service.py` ("Shared by ... the production detail").
9. Rewrite `tests/web/test_production.py`: drop the detail and photo tests, keep `TestBadges` (update the two `href="/produccion/{id}"` assertions to `href="/production?order={id}"`), and add a test that `/produccion/<id>` and both old photo URLs answer 404 from Flask and that no URL rule in `app.url_map` starts with `/produccion`.
10. Add API tests to `tests/api/test_production_api.py`: a linked declaration with photos and two cards comes back with every field and the right `has_*` flags; a declaration not linked to the order is not listed; a declaration without photos gives false flags; `is_loss` is true only for the loss reason; plate `material` is set; the JSON contains no `_path` key and no stored file name; a `production.view`-only user gets the same data (and still gets 404 on the declaration PDF through `/api/declarations/{id}/pdf`).

nginx
11. In `deploy/nginx/routes/production.conf` add `location ~ ^/produccion/(\d+)$` with `absolute_redirect off; return 301 /production?order=$1;`, and update the file's header comment. Nothing else under `/produccion/` is routed (the old photo URLs reach Flask and 404).

Front end (page pattern: **Kanban / Board** (6), unchanged; the detail is a slide-over surface on it, laid out like a **Detail / Record**: name and status, key metadata, then sections)
12. Add `order: parseAsInteger` to `PRODUCTION_URL_STATE`. When it is set, `/production` shows the order panel over the current view (board or list; not in wall display). Closing the panel (X, `Esc`, *Cerrar*) sets it to null. Reload or a shared link reopens it. The last opened id stays mounted while the panel closes (as `customers-view.tsx` does).
13. The card's order number becomes a link to `/production?order=<id>` that keeps the other params, and opens the panel without a full page load (client navigation / nuqs). A list-view row click or `Enter` sets `order`. Remove the `window.location.assign` and its eslint-disable.
14. Build `OrderDetailPanel({ orderId, open, onClose })` in `features/production/components/`, connected through `useProductionOrder`, following `delivery-panel.tsx`: `SidePanel` titled "Pedido <n.º>" with the customer as description; skeleton while loading; 404 shows "No encontramos este pedido" with *Cerrar*; any other error shows its message with *Reintentar*. The body is presentational components (one per file, under ~150 lines, each with Storybook stories) receiving props:
    - **Header / data:** `StatusBadge` with the status label; "Pedido anulado" when any plate `is_voided`; Fecha, Cliente, Fecha de entrega, Referencia del cliente, Guía, Observaciones, Recoge (`received_by`). Missing values show "Sin dato" style text consistently (no em dashes). Dates through `formatDate`.
    - **Placas:** every plate, voided ones included: Tipo, Placa (`<Plate>`; a range `plate_number`–`plate_to` shows both plates), Cantidad, Ciudad, Material, Motivo, Marca del vehículo, Placa anulada (Sí when `is_plate_annulled`). Voided plates are visibly marked. Scrolls horizontally inside its frame on narrow screens. No plates: one line "Este pedido no tiene placas".
    - **Historial:** `events` oldest first: `formatDateTime` (Bogotá), username (or "Sin usuario"), "<from label> → <to label>"; an `undo` event is visibly and textually marked as "Devolución". Empty: "Sin cambios todavía".
    - **Declaración #<id>** (one section per `declarations` item): Declarante, Documento (type and number), Teléfono; "Cédula del declarante" with thumbnails for the photos whose flag is true (`/api/declarations/{id}/files/id_front|id_back`); each card as "Tarjeta de propiedad <n> · placa <plate>" with Placa (through `<Plate>`; the card has no plate type, so it gets the neutral `unknown` style), Tipo de vehículo, Motivo (a `danger` badge when `is_loss`, neutral otherwise), Cantidad de placas, Licencia de tránsito, N.º de motor, N.º de chasis, Matriculado en, Marca, and thumbnails for front, back and used plates (`/api/declarations/{id}/cards/{card_id}/photos/front|back|used_plates`). "Descargar PDF" (`/api/declarations/{id}/pdf`) shows only when `usePermission("declarations.review")` and `status === "approved"`.
    - **Entrega** (only when `delivery` is not null): Recibió, Documento, Fecha (`formatDateTime`), Entregó, and the signature `<img>` from `/api/production-orders/{id}/delivery/signature` (alt "Firma de quien recibió"), on a light surface so it is readable in dark mode. When `delivery.legacy` is true, it shows only "Entregado sin firma (antes de la firma digital)".
15. Photo thumbnails: a shared presentational component in `src/components/` (e.g. `photo-thumbnail.tsx`) renders a lazy `<img>` button with an accessible name ("Cédula, frente", "Tarjeta de propiedad 1, atrás", ...) that opens a `ui/dialog` with the full-size image and a link to open it in a new tab. A failed load shows "No pudimos cargar la foto" in place of the image. Keyboard: the thumbnail is focusable, `Esc` closes the zoom, focus returns.
16. State actions in the panel footer, with the same rules as the card (`mayAdvance` / `mayUndo` from `steps.ts`, `ADVANCE_LABELS`, "Devolver a <estado anterior>"), reusing `useMoveOrder` (and `OrderCardActions` or its logic where it fits). After a move the panel shows the new status (the query cache already updates). *Entregar* on a ready order opens the existing `DeliveryPanel` through `setDeliveringId` and closes the order panel (one sheet at a time). Undo of a delivered order goes through the existing `setVoidingOrder` confirm flow. A `production.view`-only user sees no buttons.
17. Any panel state that several of these components need goes through `ProductionBoardProvider` or props of the panel, never prop drilling through components that don't use it; server data stays in TanStack Query, the open order in nuqs.
18. Copy follows `docs/FRONTEND.md` "Writing the interface (UX copy)": tú, real plurals, no em dashes or exclamation marks, glossary words (Pedido, N.º de pedido, Referencia del cliente).
19. Vitest (`frontend/test/order-detail-panel.test.tsx` and component tests as needed): loading, 404, error with retry, a voided order, plates with a range and an annulled plate, timeline with an undo event and empty, a declaration with and without photos, loss badge, PDF link shown only with `declarations.review` on an approved declaration, signed delivery vs. legacy delivery, actions hidden without permission.
20. Playwright (`frontend/e2e/production.spec.ts`): extend the stub so the detail returns `material`, `declarations` and `delivery`, and stub the signature and declaration photo URLs with a small PNG. Scenarios: (a) opening a delivered order (`/production?order=<id>`) shows the signature image and the recipient's name; an order with `delivery.legacy: true` shows "Entregado sin firma (antes de la firma digital)"; (b) a user with only `production.view` clicks a card number, the panel opens, and opening a declaration photo thumbnail shows the zoomed image whose `src` is the `/api/declarations/.../files/id_front` (or card photo) URL; (c) closing the panel removes `order` from the URL; (d) axe is clean on the open panel in light and dark mode.

Docs
21. Update the places that describe the Flask detail: `docs/PRODUCTION.md` (intro, flow step 4, routes table: remove the three `/produccion/<id>...` rows, mention the 301), `docs/FRONTEND.md` "Production (`/production`)" (the card link, list view, a new "Order panel" bullet with its sections and `?order` in URL state), `docs/WEB.md` (line ~18), `docs/MIGRATION_PLAN.md` (mark the production row's old URLs as retired), `deploy/nginx/routes/README.md` (the `production.conf` bullet), `docs/DATABASE.md` only if it refers to the detail page, `README.md` (line ~54) and `CLAUDE.md` (the `app/production/` bullet: no `routes.py`, no Jinja detail). `docs/WEB.md` / `docs/PRODUCTION.md` document the new `declarations` and `material` fields of the detail endpoint.
22. The PR description has the "Review checklist" section (the six points of `docs/FRONTEND.md` "Mandatory review", each with how it was verified, including the parity list against `production_detail.html`) and lists the improvements made over the issue and docs with their reasons (or says there were none).

## Acceptance criteria
1. `GET /api/production-orders/{id}` for an order with a linked declaration returns `declarations[0]` with declarant fields, `has_id_front`/`has_id_back`, and `cards` with ids, fields, `is_loss` and photo flags; each plate has `material`; no key ends in `_path`. Verify: the new tests in `tests/api/test_production_api.py` pass (`.venv/Scripts/python -m pytest tests/api/test_production_api.py`).
2. `openapi.json` and `frontend/src/lib/api/schema.d.ts` contain `ProductionDeclarationOut` and `ProductionDeclarationCardOut`; `tests/api/test_openapi.py` and `cd frontend && npm run gen:api:check` pass.
3. No Flask route under `/produccion` is left: `app/production/routes.py` and `app/web/templates/production_detail.html` do not exist, `rg "/produccion" app` finds no route decorator, and the new test in `tests/web/test_production.py` asserts no `url_map` rule starts with `/produccion` and that `/produccion/<id>` answers 404 from Flask.
4. The declarations list/detail and record detail still render the production badge: `TestBadges` in `tests/web/test_production.py` passes, with the record detail linking to `/production?order=<id>`.
5. `deploy/nginx/routes/production.conf` contains a `location ~ ^/produccion/(\d+)$` block with `absolute_redirect off;` and `return 301 /production?order=$1;` (and the existing blocks unchanged).
6. Opening `/production?order=<id>` on next dev shows the side panel "Pedido <n.º>" with data, plates, Historial and, if linked, the declaration sections; closing it removes `order` from the URL; reloading with the param reopens it. Verify with the Playwright spec (`cd frontend && npx playwright test e2e/production.spec.ts`).
7. Playwright: a delivered order shows the signature image and the recipient's name; a legacy delivered order shows "Entregado sin firma (antes de la firma digital)".
8. Playwright: a user with only `production.view` opens a linked declaration photo from the panel and sees the zoomed image loaded from `/api/declarations/...`; that user sees no step buttons and no "Descargar PDF".
9. Clicking a card's N.º de pedido or a list row opens the panel without a full page load; `rg "produccion/" frontend/src` finds nothing.
10. In the panel, the step buttons follow the card's rules: *Entregar* on a ready order opens the delivery panel, undoing a delivered order asks for confirmation first. Verify with Vitest tests in `frontend/test/` (`npm run test -- --run`).
11. Storybook has stories for each new presentational component, covering loading/empty/one/many, voided order, loss badge, signed and legacy delivery, and a failed photo (`npm run build-storybook` or the stories files exist and typecheck).
12. Axe reports no violations on the open panel in light and dark mode (Playwright scenario).
13. The docs listed in requirement 21 no longer describe `/produccion/<id>` as a Flask page: `rg "produccion/<" docs README.md CLAUDE.md deploy` only finds the redirect description and historical notes.
14. The PR description has the "Review checklist" section with six points and the improvements list.

## Out of scope
- Orders domain screens (`/records`), the declarations review screen and `_production_badge.html` (kept as is).
- Redirects for the old `/produccion/<id>/declarations/...` photo URLs.
- Changing `service.may_download` or any declarations API permission; giving `production.view` the PDF.
- Removing `declaration_ids` from `ProductionOrderOut`.
- A new `/production/<id>` route or a Next redirect in `next.config.ts` (nginx does the redirect).
- Prices, payment, receipt, the declarant's signature or the notarized PDF in the panel.
- Editing order data from the panel, a photos ZIP button, or stacking the delivery panel over the order panel.
- Changes to `factory/checks.sh` or `factory/config.json`, and to migrations (no schema change is needed).

## Assumptions
- *Entregar* in the order panel closes it and opens `DeliveryPanel` instead of stacking two sheets: one modal at a time keeps focus handling simple and reuses `DeliveryPanel` unchanged.
- `declaration_ids` stays in the response next to `declarations`: other code or tasks may read it, and removing it is not needed.
- The detail endpoint exposes the declaration `status` only so the panel can gate the PDF link; it is not displayed.
- The PDF link shows only for `declarations.review` on approved declarations, as intake decided, because `production.view` cannot download it.
- Undo events are labelled "Devolución" in the timeline: the issue asks that undo steps be distinguishable and gives no wording.
- "Pedido anulado" replaces the Jinja "Orden anulada", following the glossary (Pedido).
- Photos and the signature load through plain `<img src>` on the same-origin `/api` GET endpoints (cookie auth, no `X-Requested-With` needed for GET); a failed load shows a fallback line rather than refreshing the token.
- Plate `material` is added to the API rather than computed in the front end, so the rule stays in one place (`inventory_category`).
- The panel is not shown in wall display mode: that mode is a read-only full-screen board.
