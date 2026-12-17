# Declarations review inbox in Next, staff Jinja pages retired

> Issue #160: Build the declarations review in Next and retire the staff Jinja pages

## Summary
- Builds `/declarations` in Next as a split-pane review inbox. It has stage tabs with counts, the list on the left and the declaration on the right with zoomable photos. *Aprobar* (`A`) and *Rechazar* (`R`, asks for the reason) open the next pending declaration. A *Notarizada* switch has a Undo toast, and *Crear pedido* opens `/ingest?declaration_id=<id>`.
- Everything goes through the existing `/api/declarations` API from #159. The only API change is one additive field (`cards.plate_types` in the list) so list rows can draw plates in their real colour with `<Plate>`.
- Moves the route: a new `deploy/nginx/routes/declarations.conf` (301s from `/declaraciones` and `/declaraciones/<id>`), the `nav.ts` and `app/web/navigation.py` entries, a pending count in the sidebar, and the two `ingest.html` links repointed.
- Deletes `app/declarations/routes.py`, `declarations.html`, `declaration_detail.html` and their `tests/web/` tests, after moving any behaviour they alone cover into API tests. The public form stays untouched.
- Follows intake's scope: *Crear pedido* targets `/ingest`, not `/orders/new`, which does not exist yet.

## Context

**Back end (stays, except the one additive field):**
- `app/declarations/api.py` (models in `app/declarations/schemas.py`, all gated by `declarations.review` via `service.REVIEW_PERMISSION`):
  - `GET /api/declarations?stage=&reason=&q=` returns `DeclarationList`: `items: DeclarationSummaryOut[]` and `counts: StageCountsOut` (`to_review`, `awaiting_notarization`, `ready`, `attended`, `rejected`, `all`). The counts ignore the reason and search. `stage` defaults to `to_review`; `reason` is `all`/`loss`/`deterioration`; an unknown stage or reason is `400 invalid_filter`.
  - `GET /api/declarations/{id}` returns `DeclarationOut`. It holds the declarant and `gestor`, `stage`, `review_note`, `reviewed_at`, `reviewed_by`, `accepted_data_policy_at`, `accepts_marketing` and `plate_total`. Each card has `flag_details`, `can_reassign`, `plates_lost`, `customer`, `ownership_card` and `photos`. It also has `files` (signature, notarized_pdf, id_front, id_back URLs), `pdf_url` (approved only), `photos_zip_url`, `notarization` (`needed`, `received`, `received_at`, `received_by`) and `attended_order` (`id`, `order_number`, `production_status`).
  - `PATCH /api/declarations/{id}` takes one of three bodies:
    - `{"status":"approved","note"?,"reassign_card_ids"?}`
    - `{"status":"rejected","note"}`: a blank note is `400 invalid_fields` with `fields.note`.
    - `{"notarized":true|false}`
    A failed rule is `409 review_conflict` / `notarization_conflict` with the Spanish message. The answer is the updated `DeclarationOut`.
  - The file, card photo, PDF and ZIP endpoints already replace the Jinja downloads.
- `app/declarations/service.py` `summarize_cards` builds `CardSummary` (`plates` is `[card.plate_number for card in cards]`). The list view maps it to `CardSummaryOut`. Each card's `vehicle_type` is a plate type (`CARRO PARTICULAR`, `MOTO PARTICULAR`, ...), so it can colour `<Plate>`.
- Stage values and flag codes are in `app/declarations/repository.py` (`STAGE_*`, `FLAG_*`, `REASON_LOSS = "PÉRDIDA"`, `REASON_DETERIORATION = "DETERIORO"`). The Spanish labels live today only in `app/declarations/routes.py` (`STAGE_LABELS`, `STAGE_FILTERS`, `REASON_FILTERS`, `FLAG_LABELS`), which is being deleted.

**What is being retired:**
- `app/declarations/routes.py`: `GET /declaraciones`, `/declaraciones/<id>`, `/file/<kind>`, `/cards/<id>/photo/<side>`, `/photos.zip`, `/pdf`, and `POST` `/approve`, `/reject`, `/notarized`, `/notarized/undo`.
- Its templates `app/web/templates/declarations.html` and `declaration_detail.html`, and its registration in `app/web/app.py` (import line 99, `register_blueprint(declarations_bp)` line 200, module docstring lines 6-9).
- No other module imports anything from `routes.py`, except one monkeypatch in `tests/web/test_declarations.py`.

**Code that points at the retired routes:**
- `app/web/navigation.py` `NAV_ITEMS` (`"declarations.declarations"` endpoint).
- `app/web/templates/ingest.html` lines 111 and 134 (`url_for('declarations.declaration_detail', ...)`).
- `frontend/src/features/shell/nav.ts`: entry `id: "declaraciones"`, `href: "/declaraciones"`, `legacy: true`, plus `LANDING_ORDER`.
- Tests:
  - `frontend/test/shell-nav.test.ts` and `frontend/e2e/shell.spec.ts`.
  - `tests/web/test_roles.py` `TestDeclarationsNav`.
  - `tests/web/test_permissions.py:154` and `tests/web/test_login.py:132`, which loop over `/declaraciones`.
  - `tests/web/test_not_found.py:40` (`/declaraciones/999999/pdf`, `/file/signature`).
  - `tests/web/test_csrf.py` `TestDeclarations`.
  - `tests/web/test_production.py` `TestBadges`, the two declarations list/detail tests.
  - `tests/web/test_declarations.py` (whole file).
- Docs: `CLAUDE.md` (the `app/declarations/` bullet, "staff screens (`routes.py`)"), `README.md:31`, `docs/WEB.md` (route table rows for `/declaraciones*`, lines ~26-30 and 59+), `docs/FRONTEND.md`, `docs/DOMAINS.md:41`, `docs/ARCHITECTURE.md:78`, `docs/PRODUCTION.md:19,66`, `app/shared/uploads.py` docstring, and any other hit of `rg -n "/declaraciones|declarations.routes|routes.py" docs README.md CLAUDE.md app`.
- Keep: `tests/web/test_declaration_template.py` and `test_public_declaration.py` (public form).

**Pattern to copy, the `/production` move (#143, commits 912f431, 4e2f7fd, 458c9e5):**
- Route: `frontend/src/app/(app)/production/{page,loading,error}.tsx`; the page renders the screen inside `Suspense`.
- Feature folder: `frontend/src/features/production/` (`api/` key factory + one hook per endpoint, `components/`, `context/`, `schemas.ts`, `url-state.ts` with `nuqs` parsers, `index.ts`).
- `use-production-orders.ts` refetches every 30 s and on window focus (`REFRESH_INTERVAL_MS`).
- `deploy/nginx/routes/production.conf` (exact-match `proxy_pass $front` + `absolute_redirect off; return 301`, including the regex `/produccion/(\d+)$`) and `deploy/nginx/routes/README.md`.
- `frontend/e2e/production.spec.ts` stubs the session and the API with an in-memory store, scans with `@axe-core/playwright`, and is skipped when `E2E_BASE_URL` is set.

**Shared pieces to reuse (`frontend/src/components/`):**
- `PhotoThumbnail` (a lazy thumbnail; a dialog with the full photo and "Abrir en una pestaña nueva"; Esc returns focus). It has **no zoom control today**.
- `Plate` / `plateStyle`, `StatusBadge`, `PageHeader`, `EmptyState`, `FilterBar`, `FormField`, `FormBanner`, `KeyboardHint`, skeleton variants, `toastSuccess(msg, { undo })` / `toastError`, and `components/ui/{switch,textarea,checkbox,dialog,tooltip}`.
- From other features, through their `index.ts` only:
  - `PRODUCTION_STATUS_LABELS` from `@/features/production`, for the attended order's production status.
  - `usePermission` / `<Can>` from `@/lib/auth`.
- `features/production/components/declaration-section.tsx` and `declaration-card-details.tsx` render a read-only declaration in the order panel. They are internals of another feature and are not exported, so the declarations feature builds its own detail.
- Shell: `features/shell/components/nav-link.tsx` / `sidebar-nav.tsx` (used by the desktop sidebar and the mobile drawer) have no count slot today. `eslint-plugin-boundaries` (`frontend/eslint.config.mjs`) lets a feature import another feature only through its `index.ts`.

**Design references (21st.dev, searched with text queries only):**
1. Approval Queue, https://21st.dev/@my/components/approval-queue: stage tabs with counts above a queue, and the `A` approve / `R` reject keyboard hints shown in the UI.
2. Support Inbox, https://21st.dev/@infiniterraetincelle/components/support-inbox: the split pane, a compact list with status chips on the left and the selected item's detail on the right.
3. Email Application (shadcn studio), https://21st.dev/@clevision/components/shadcn-studio-email-application-01: list-pane density, the selected-row treatment, and a sticky action bar at the top of the detail pane.
4. Image Viewer (gooseui), https://21st.dev/@goosen-x/components/gooseui-image-viewer: a zoom viewer with zoom-out / percentage / zoom-in / reset controls under the photo.
5. Tabs with Count Badge (coss.com), https://21st.dev/@coss.com/components/tabs-count-badge: the count chip inside each tab, also the model for the sidebar count.

## Requirements

### API (one additive field)
1. Add `plate_types: list[str]` to `CardSummaryOut` and to `service.CardSummary`: one entry per card, in the same order as `plates`, each the card's `vehicle_type` or `""`. Fill it in `summarize_cards` and map it in `api.list_declarations`.
2. Extend the list test in `tests/api/test_declarations_api.py` to cover the new field.
3. Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`npm run gen:api`).
4. No other API change.

### Route and feature
5. Add `frontend/src/app/(app)/declarations/page.tsx` (metadata title "Declaraciones", screen inside `Suspense` with `loading.tsx` as fallback), `loading.tsx` (skeleton of the split pane) and `error.tsx`. Add the feature `frontend/src/features/declarations/`:
   - `api/declaration-keys.ts`, a key factory with `all`, `lists()`, `list(filters)` and `detail(id)`.
   - One hook per call: `useDeclarations(filters)`, `useDeclaration(id)`, `useReviewDeclaration()` and `useSetNotarized()`.
   - `components/`, `context/` (only if needed), `schemas.ts` and `url-state.ts`.
   - `index.ts`.
   - Follow `docs/FRONTEND.md` "Rules": one component per file under ~150 lines, presentational vs connected, tokens only, no inline styles.
6. **Page pattern: Split Pane (pattern 8).**
   - `PageHeader` "Declaraciones" with one line of help.
   - Under it, the stage tabs, then the `FilterBar` (search + *Motivo* select).
   - Then a compact list on the left (no table, no headers) and the selected declaration's detail on the right.
   - Selecting a row updates only the right pane (no navigation). Up/Down arrows move the selection in the list, and Enter moves focus to the detail.
   - Below `lg`, the list is full width. Opening a row shows the detail full width with a *Volver a la lista* button that clears `declaration`.
7. **Permission:** the screen is for `declarations.review`. A signed-in user without it sees the shell's "Sin permiso para esta pantalla" state, as `/customers` and `/production` do. No declarations request is made for that user.
8. **URL state (`nuqs`, `url-state.ts`):**
   - `stage`: `to_review` by default, or `awaiting_notarization` | `ready` | `attended` | `rejected` | `all`; an unknown value falls back to the default.
   - `reason`: `all` by default, or `loss` | `deterioration`.
   - `q`: the search, written 300 ms after the last keystroke.
   - `declaration`: the id of the open declaration.
   - A reload or shared link restores all of them. Changing the tab, reason or search keeps `declaration`.
9. **Tabs:** *Por revisar*, *Falta autenticación*, *Lista para pedido*, *Atendidas*, *Rechazadas* and *Todas*, in that order. Each shows its `counts` value from the latest list response. They are an accessible tablist, or links with `aria-current`.
10. **Freshness:** `useDeclarations` refetches every 30 s and on window focus (`refetchInterval: 30_000`, `refetchOnWindowFocus: true`, `placeholderData: keepPreviousData`, `retryUnlessClientError`), like `useProductionOrders`.
11. **List rows** show the fields `declarations.html` shows today:
   - `#id` and the date (`formatDateTime` from `lib/format.ts`).
   - The declarant's name, with `acting_as` as stored.
   - Up to two plates through `<Plate number type>` (type from `cards.plate_types`), then "+N".
   - The reasons per card ("2 pérdida, 1 deterioro"; loss marked with more than colour).
   - The stage as a `StatusBadge` with the tab's label.
   - Review flags as labels, with "en la tarjeta 1, 3" from `flagged_numbers`.
   - For an attended one, the order number and its production status label (`PRODUCTION_STATUS_LABELS`).
   - The selected row is marked with weight plus an accent, not colour alone.
   - Empty states: "Sin declaraciones en esta etapa"; with a search or reason on, "Sin declaraciones que coincidan con la búsqueda" plus "Limpiar filtros".
   - Loading is skeleton rows; an error shows the `ApiError` message with *Reintentar*.
12. **Flag and stage labels** live as constants in `schemas.ts`, equal to today's `routes.py` values:
   - `plate_made_recently` "Placa reciente", `card_other_owner` "Tarjeta de otro dueño", `card_data_mismatch` "Datos no cuadran", `customer_type_mismatch` "Tipo de cliente", `customer_document_mismatch` "Documento distinto".
   - The stage labels from requirement 9; a single declaration's badge uses the singular (*Atendida*, *Rechazada*).
   - An unknown code is shown as is.
13. **Detail pane** (`useDeclaration(id)`): skeleton while loading; "No encontramos esta declaración" with *Cerrar* on a 404; the error with *Reintentar* otherwise. It shows everything `declaration_detail.html` shows:
   - Header: "Declaración #<id>", the stage badge, the declarant and document.
   - Hold summary while pending with flagged cards: "Retenida por N de M tarjetas", with links to each flagged card and its flag labels.
   - *Declaración* section: Fecha de envío, Actúa como, Tarjetas de propiedad, Total de placas, Tratamiento de datos ("Autorizado el <fecha>" / "No registrada"), Información comercial (Sí / No / No registrada).
   - *Declarante* section: name, document, address, neighbourhood, municipality, phone, email; "Sin dato" when missing. When `gestor` is set: "Gestor creado o enlazado al aprobar" with the gestor's name.
   - *Archivos* section:
     - The signature on a white surface, plus a link to the signature file.
     - The notarized PDF link if `files.notarized_pdf`.
     - The cédula photos (`files.id_front` / `id_back`).
     - The ZIP link "Descargar todas las fotos (ZIP)" when `photos_zip_url`.
     - "Sin archivos adjuntos" when there is none.
   - One section per card, "Tarjeta de propiedad N de M", with the plate through `<Plate>` (type = `vehicle_type`) and its flag labels:
     - While pending, each `flag_details` entry (title + lines).
     - Motivo (`PÉRDIDA` with a `danger` badge, `DETERIORO` neutral), Cantidad de placas, Licencia de tránsito, Tipo de vehículo, Matriculado en, Marca, N.º de motor, N.º de chasis.
     - The front, back and used-plates photos, and "Sin foto de las placas usadas: el cliente marcó «Perdí mis placas»" when `plates_lost`.
     - The owner: "Propietario o poseedor" with `owner_relation`. The owner's person data when `acting_as` is `GESTOR`, otherwise "Es el mismo declarante".
     - Once approved, "Creado o enlazado al aprobar" with the customer and the ownership card (licence and plate).
     - When `can_reassign`, a checkbox "Reasignar esta tarjeta: moverla del cliente actual al propietario declarado".
   - Once reviewed, a *Resultado de la revisión* section: Revisada el, Revisada por (`reviewed_by`), Nota.
   - Customer and gestor names link to `/customers?customer=<id>` only for users with `customers.manage`; for everyone else they are plain text.
   - All URLs come from the API response. The front end never builds a file URL.
14. **Photo zoom:** extend the shared `PhotoThumbnail` (`src/components/photo-thumbnail.tsx`, keeping its current props and behaviour so the production order panel is unchanged) with zoom controls in its dialog:
   - *Alejar*, the current percentage, *Acercar* and *Restablecer*, as icon buttons with tooltips and accessible names.
   - Keyboard: `+` / `-` / `0` while the dialog is open. Fixed steps (100, 150, 200, 300 %) through Tailwind classes, no inline style.
   - The zoomed photo scrolls inside its own frame.
   - Update its stories and add a test for the keyboard zoom.
   - Use it for every photo in the detail (cédula front/back, each card's front/back/used plates), with labels such as "Cédula, frente" and "Tarjeta 2, atrás".
15. **Approve:** for a pending declaration, a review bar in the detail holds:
   - An optional *Nota* (`Textarea` with a visible label).
   - *Aprobar* with a `KeyboardHint` "A".
   - *Rechazar* with a `KeyboardHint` "R".
   - One line of help: "Al aprobar se crean o enlazan el gestor, los clientes y cada tarjeta de propiedad. Si una tarjeta falla, no se aprueba ninguna."
   
   *Aprobar* or `A` sends `PATCH {"status":"approved","note": <trimmed or omitted>,"reassign_card_ids":[ticked card ids]}`. While saving, both buttons are disabled. On 200:
   - The response goes into `declarationKeys.detail(id)` and `declarationKeys.lists()` is invalidated.
   - The toast "Declaración #<id> aprobada" appears, with no *Deshacer*: the API cannot undo a review.
   - The next pending declaration opens (requirement 17).
16. **Reject:** *Rechazar* or `R` opens a dialog "Rechazar la declaración #<id>" with a required *Motivo del rechazo* textarea (React Hook Form + Zod, validated on blur and submit, message under the field) and *Rechazar declaración* / *Cancelar*. Focus starts in the textarea, and Esc or Cancel returns focus to *Rechazar*.
   - It sends `PATCH {"status":"rejected","note"}`.
   - A `400 invalid_fields` puts `fields.note` under the field.
   - On 200: the same cache update, the toast "Declaración #<id> rechazada", and the next pending declaration opens.
17. **Auto-advance:** after an approve or reject, open the declaration that came after the reviewed one among the `to_review` rows of the list shown when the action started. If there is none after it, open the first remaining `to_review` row. If there is none, clear `declaration`; the right pane then shows "No quedan declaraciones por revisar".
18. **Shortcuts:** `A` and `R` work only while a pending declaration is open in the detail and no dialog is open. They never fire while focus is in an `input`, `textarea`, `select` or contenteditable element, or with Ctrl/Meta/Alt held. They do nothing during a save. The keys are shown with `KeyboardHint` on the buttons.
19. **Errors on review:**
   - A `409` shows the API's Spanish message in a banner at the top of the detail (`FormBanner`) and refetches the detail and the lists.
   - A `403`, `404` or network error is a banner with the `ApiError` message.
   - The typed note, the reject reason and the ticked reassign boxes are kept.
   - An expired session follows the API client's existing redirect to `/login`.
20. **Notarization:** when `notarization.needed`, a section "Autenticación notarial" shows:
   - The pending text ("Esta declaración tiene tarjetas por pérdida y debe autenticarse en una notaría antes de crear el pedido.") or "Recibida el <fecha>, registrada por <usuario>".
   - The PDF link "Descargar PDF para autenticación".
   - A `Switch` labelled *Notarizada*, checked when `notarization.received`. It is disabled with the hint "Ya tiene pedido: no se puede deshacer." when `attended_order` is set, as the Jinja page hides Undo then.
   
   Toggling it sends `PATCH {"notarized": <new value>}`. Turning it on shows the toast "Autenticación marcada como recibida" with *Deshacer*, which sends `{"notarized": false}`. Turning it off shows "Autenticación desmarcada". A `409 notarization_conflict` is a banner with its message and refetches. When `notarization.needed` is false and `pdf_url` is set, show "Descargar PDF" with the line "Opcional: esta declaración no requiere autenticación notarial."
21. **Order links:**
   - Stage `ready`: a block "Declaración aprobada. Falta registrar el pedido de las placas declaradas." with the primary *Crear pedido*, a plain `<a href="/ingest?declaration_id=<id>">` (a full page load).
   - Stage `awaiting_notarization`: no button, and the note "El pedido se podrá crear cuando el cliente entregue la declaración autenticada y se marque como recibida."
   - Stage `to_review`: no button.
   - When `attended_order` is set: "Atendida por el pedido <n.º>", a plain `<a href="/records/<attended_order.id>">`, with the production status label.
22. **Sidebar count:** the *Declaraciones* nav entry shows the `counts.to_review` value.
   - `features/declarations/index.ts` exports `usePendingDeclarationCount()`. It uses `GET /api/declarations` with the default filters under the same key as the default tab, so it shares cache. It refetches every 30 s and on focus, and is `enabled` only with `declarations.review`.
   - `NavLink` gets an optional `count` prop, rendered as a small count chip from the tokens. Its accessible name is "Declaraciones, 3 por revisar". Nothing is shown for 0, undefined or no permission. In the collapsed rail it is a small chip on the icon, and the tooltip includes the count.
   - The shell (`SidebarNav` / `DesktopSidebar` / `MobileNav`) gets the count for the `declarations` entry from that hook and passes it down. The declarations feature must not import `@/features/shell`, to keep the import one-way.
23. **Copy:** every string follows `docs/FRONTEND.md` "Writing the interface":
   - "tú", sentence case, no em dashes or exclamation marks.
   - Real plurals ("1 tarjeta" / "2 tarjetas").
   - Stored values shown as stored (`PÉRDIDA`, `CARRO PARTICULAR`, `PROPIETARIO`).

### Switch and retire
24. Add `deploy/nginx/routes/declarations.conf`:
   - `location = /declarations { proxy_pass $front; }`
   - `location = /declaraciones { absolute_redirect off; return 301 /declarations; }`
   - `location ~ ^/declaraciones/(\d+)$ { absolute_redirect off; return 301 /declarations?declaration=$1; }`
   - A header comment like `production.conf`'s. Nothing else under `/declaraciones/` is routed.
   - Add its bullet to `deploy/nginx/routes/README.md`.
25. `frontend/src/features/shell/nav.ts`: the entry becomes `{ id: "declarations", label: "Declaraciones", href: "/declarations", permission: "declarations.review", icon: FileSignatureIcon, legacy: false }`, and `LANDING_ORDER` uses `"declarations"` in the same position. Update `frontend/test/shell-nav.test.ts`, `frontend/test/shell.test.tsx` (if it asserts the entry) and `frontend/e2e/shell.spec.ts`.
26. `app/web/navigation.py`: the entry becomes `("/declarations", "Declaraciones", "declarations.review", ())`, in the same position, with a comment like the production one. Update `tests/web/test_roles.py` `TestDeclarationsNav`: `href="/declarations"` is shown or hidden as today. The 403 check moves to the API, `GET /api/declarations` → 403 for the production role, unless `tests/api/test_declarations_api.py` already asserts it.
27. `app/web/templates/ingest.html` lines 111 and 134 link to `/declarations?declaration={{ id }}` (a literal path, no `url_for`). Add or update a `tests/web` ingest test that asserts the new href.
28. Delete:
   - `app/declarations/routes.py`
   - `app/web/templates/declarations.html`
   - `app/web/templates/declaration_detail.html`
   - The blueprint import and registration and the docstring lines in `app/web/app.py`
   - `tests/web/test_declarations.py`
   - `tests/web/test_csrf.py` `TestDeclarations`
   - The two declarations tests in `tests/web/test_production.py` `TestBadges` (keep the `/records` ones)
   - `/declaraciones` in the path loops of `tests/web/test_permissions.py` and `tests/web/test_login.py` (replace it with `/api/declarations` where the loop checks a status code, or drop it where it checks nav hrefs)
   - `test_missing_declaration_shows_the_page_without_the_abort_message` in `tests/web/test_not_found.py`
   
   **Before deleting `tests/web/test_declarations.py`,** go through its classes (`TestList`, `TestDetail`, `TestPhotos`, `TestFiles`, `TestApprove`, `TestReject`, `TestCreateOrder`, `TestStageFilter`, `TestRoles`, `TestReasons`, `TestNotarizationList`, `TestPdf`, ...). Every server behaviour they check that `tests/api/test_declarations_api.py` or `tests/core/` do not already cover gets an API test, for example: reassign all-or-nothing, a reassign id of another declaration, single info log line, roles, PDF only when approved, ZIP entries. Pure rendering checks are replaced by the Vitest tests. List what was moved in `build.md`.
29. The public form (`/declaracion`, `public_routes.py`, `declaration.html`, `declaration_received.html`, `declaration_unavailable.html`) and its tests are not touched. Any helper still needed by `api.py` or elsewhere stays in `service.py`; nothing imports `routes.py` after the change (`rg "declarations.routes|declarations_bp" app tests` is empty).

### Tests and docs
30. Vitest (`frontend/test/`):
   - `declarations.test.tsx`, with a stubbed API like `production-board.test.tsx`:
     - The tabs with counts and the URL.
     - Row content including `<Plate>` types.
     - Detail sections, and a customer link only with `customers.manage`.
     - `A` approves with the note and the ticked reassign ids, then opens the next pending one.
     - `R` opens the dialog, a blank reason shows the error, and a submit rejects.
     - Shortcuts ignored inside a textarea.
     - A `409` banner.
     - Notarized toggle with Undo.
     - *Crear pedido* href, `/records/<id>` link for an attended one.
     - The 30-second refetch, with fake timers.
   - `declarations-schema.test.ts` for the labels and the next-pending function.
   - Shell tests for the count chip.
   - `photo-thumbnail` keyboard zoom.
31. Storybook stories, next to each presentational component of the feature (list row/list, tabs, detail sections, review bar, reject dialog, notarization section, order block). They cover the empty, loading, error, long text, one/many cards, pending/approved/rejected/attended states, and without `customers.manage`. Add stories for the new `PhotoThumbnail` zoom and the `NavLink` count.
32. Playwright `frontend/e2e/declarations.spec.ts`, stubbing the session and `/api/declarations*` with an in-memory store like `production.spec.ts` (skipped with `E2E_BASE_URL`):
   - (a) With two pending declarations, pressing `A` approves the open one, its PATCH body is checked, and the second opens.
   - (b) On an approved, ready declaration, *Crear pedido* has `href="/ingest?declaration_id=<id>"`; the test intercepts `/ingest` and checks the navigation URL.
   - (c) `R` opens the dialog, submitting empty shows the reason error, and with a reason the PATCH carries `status: "rejected"` and the note.
   - (d) An `AxeBuilder` scan with no violations in light and in dark mode, with the detail open.
33. Docs:
   - `docs/FRONTEND.md`:
     - Replace the "Declarations" bullet under "Duplicates review and declarations" with a "Declarations (`/declarations`)" section in the style of "Production": pattern, URL state, list, detail, review, shortcuts, auto-advance, notarization, order links, errors, the nginx redirects, lessons.
     - Mention the sidebar count in "App shell".
     - Mention the zoom in the `PhotoThumbnail` text.
   - `docs/WEB.md`: remove the `/declaraciones*` route rows and the `routes.py` mentions, say `/declarations` is the Next screen, and document `plate_types` in the list endpoint.
   - `CLAUDE.md` `app/declarations/` bullet: no more "staff screens (`routes.py`)"; the review screen is the Next `/declarations`.
   - `README.md`, `docs/DOMAINS.md`, `docs/ARCHITECTURE.md`, `docs/PRODUCTION.md`, `app/shared/uploads.py` and `app/web/app.py` docstrings: `/declaraciones` → `/declarations`, `routes.py` removed.
   - `deploy/nginx/routes/README.md` (requirement 24).

## Acceptance criteria
1. `cd frontend && npx playwright test e2e/declarations.spec.ts` passes:
   - `A` approves the open pending declaration and the next pending one opens.
   - *Crear pedido* navigates to `/ingest?declaration_id=<id>`.
   - `R` asks for the reason (an empty submit shows the field error) and then rejects.
   - axe reports no violations in light and dark mode.
2. `cd frontend && npm run test -- --run` includes and passes `declarations.test.tsx`, which covers the shortcuts, the ignored shortcut inside a textarea, the 409 banner, notarized Undo, the customer link gating and the 30-second refetch.
3. Run `npm run dev` in `frontend` and open `/declarations` (stubbed or against a local Flask on the job port).
   - The page shows six tabs with counts, a compact list on the left and the selected declaration on the right.
   - The URL holds `stage`, `reason`, `q` and `declaration`, and a reload restores them.
   - Clicking a cédula or card photo opens the zoom dialog, where `+`, `-` and `0` change the zoom.
4. At 375 px the list is full width, and opening a row shows the detail with *Volver a la lista*. The page never scrolls sideways.
5. The sidebar *Declaraciones* entry links to `/declarations` with `next/link` and shows the *Por revisar* count. A user without `declarations.review` sees no entry, no count and makes no `/api/declarations` request (`shell-nav.test.ts` / `shell.test.tsx`).
6. `deploy/nginx/routes/declarations.conf` exists with the three `location` blocks of requirement 24, and the `nginx` job (`nginx -t`) in CI passes.
7. These files do not exist:
   - `app/declarations/routes.py`
   - `app/web/templates/declarations.html`
   - `app/web/templates/declaration_detail.html`
   - `tests/web/test_declarations.py`

   `rg -n "declarations\.routes|declarations_bp|url_for\('declarations\." app tests` returns nothing.
8. `app/web/templates/declaration.html`, `declaration_received.html`, `declaration_unavailable.html` and `app/declarations/public_routes.py` are unchanged (`git diff origin/main --stat -- <those paths>` is empty).
9. `GET /declaraciones` on Flask is now 404 (the route is gone). `ingest.html` renders `href="/declarations?declaration=<id>"` for a declaration-backed order, as a `tests/web` test asserts.
10. `GET /api/declarations` items carry `cards.plate_types` with one entry per plate, as a `tests/api/test_declarations_api.py` test asserts. `openapi.json` and `frontend/src/lib/api/schema.d.ts` are regenerated (`npm run gen:api:check` passes).
11. Storybook has stories for every new presentational component, the `PhotoThumbnail` zoom and the `NavLink` count (`npm run storybook:a11y` passes if it runs in CI).
12. `docs/FRONTEND.md` has a "Declarations (`/declarations`)" section. `rg -n "/declaraciones" docs README.md CLAUDE.md app` only shows the redirect mentions (nginx routes docs and the FRONTEND section) and the history under `docs/factory-history/`.
13. The PR description has a "Review checklist" section with the six points of `docs/FRONTEND.md` "Mandatory review", each with how it was verified. It also has a parity list of every field, action, message and permission check of the two deleted templates and `routes.py`, each mapped to the new screen or marked as a documented removal. Finally, it lists the improvements over the prototype and docs with their reasons, or says there were none.

## Out of scope
- The Next `/orders/new` point of sale and its declaration prefill, and any `/ingest` → `/orders/new` redirect: *Crear pedido* targets `/ingest`.
- The public declaration form (`/declaracion`) and its templates and tests.
- Any API change beyond `plate_types`. That means no new endpoints, no count-only endpoint, no review undo and no pagination.
- Moving `/records`, `/review` or `/ingest` to Next, or changing their behaviour beyond the two `ingest.html` hrefs.
- A next.config.ts redirect for `/declaraciones` (the 301s live in nginx only).
- Exporting or moving the production feature's declaration components; the order panel stays as it is apart from the shared `PhotoThumbnail` gaining zoom.
- Photo rotation, a photo carousel across cards, bulk approve/reject or multi-select.
- Changing role permissions or seeding.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **Split Pane (pattern 8) rather than Inbox (10):** the issue describes list on the left and the record on the right without leaving the page, which is pattern 8's anatomy.
- **`A` approves at once (no confirmation dialog):** the issue and the prototype approve on the key, and the note and reassign choices are set in the detail before pressing it. Approval can't be undone through the API, so its toast has no *Deshacer*. This is a product call the approver may want to confirm.
- **Rejecting uses a small dialog with the reason**, not an always-visible form: the issue says `R` "asks the reason", and the API requires it.
- **The approve note stays an optional field in the review bar:** keeps parity with the Jinja form.
- **Auto-advance only moves through `to_review` rows of the list as it was when the action started:** "next pending" is about the work queue, whatever tab is open.
- **List plates need their type:** `<Plate>` colours by plate type, and the list endpoint lacked it. An additive `cards.plate_types` is the smallest change and breaks no client.
- **The zoom goes into the shared `PhotoThumbnail`:** the issue asks for zoom, and one viewer for both screens beats a second one. Its props stay compatible, so the production panel needs no change.
- **The sidebar count comes from a hook exported by `features/declarations` and consumed by the shell:** the boundaries rule allows a feature-to-feature import through `index.ts`, and the shell has no count mechanism to reuse.
- **The nav id changes from `declaraciones` to `declarations`:** ids are code and named in English; only the tests read it.
- **The *Notarizada* switch is disabled once the declaration has an order:** the Jinja page hides Undo then and the API answers 409.
- **The attended order links to `/records/<id>`:** that is the order page on `main` today (intake).
- **Old `/declaraciones/<id>/...` file URLs get no redirect:** the files API replaces them and only staff ever used them, the same choice `production.conf` made for old photo URLs.
