# Prefill the point of sale and retire /ingest

> Issue #151: Prefill the point of sale from a pedido file or a declaration and retire /ingest

## Summary
- `/orders/new` learns to fill itself from a pedido file (PDF or Excel) or an approved declaration, through the existing `POST /api/order-drafts`.
- The drafts API changes a little: each notice says which field or line it is about, and the draft says which stored customer it matched. The save's declaration refusal also carries the attending order.
- The typed draft gains a link to its declaration and allows a line with no plate type yet, so a missing type is asked for and never guessed or dropped.
- nginx, the menus and every link move to `/orders/new`; `/ingest` and `/ingest/pdf` become redirects, and their templates, routes and tests are deleted.
- The save rules do not change. Rules covered only by the deleted tests get an API test first.

## Context

**Screen (Next.js).** `frontend/src/app/(app)/orders/new/` renders `OrderNewScreen` of `frontend/src/features/orders/`; it is described in `docs/FRONTEND.md`, "Point of sale".
- `draft-reducer.ts` behind `context/order-draft-context.tsx` is the one owner of typed values. `draft-schema.ts` is its Zod shape (`createDraft`, `isBlankDraft`), `draft-storage.ts` keeps it in `localStorage` (`DRAFT_VERSION` 1) and `validate-draft.ts` checks it.
- `order-body.ts` always sends `declaration_id: null`. `hooks/use-save-order.ts` owns the save, its dialogs and the string banner that `order-form.tsx` shows with `components/form-banner.tsx`. `save-conflict.ts` maps `lines.<index>.<field>` API keys to line ids.
- `order-number-field.tsx` and `plate-line.tsx` show early warnings through `useOrderLookup` and `ExistingOrdersWarning`.
- `DraftLine.plate_type` is a required enum, and `line-rules.ts` indexes `PLATE_FORMATS` by it. A null `order_date` means "today".
- Reusable parts: `components/file-dropzone.tsx` (used by no screen yet; uploads nothing itself), `components/confirm-dialog.tsx`, `OrderLink`, and the multipart call in `features/production/api/use-deliver-order.ts`.

**Drafts API.** `app/orders/drafts_api.py` and `app/orders/drafts.py` build both drafts, models in `app/orders/schemas.py`. `notices` is a list of plain strings that join several lines ("línea(s) 1, 3") and use em dashes. `exempt_plates` and `existing_orders` already come back. The draft names the customer but gives no id, while the form needs to know whether it is an existing or a new one. `customers_repository.get_customer_by_name` does the canonical match.

**Save.** `service.create_order` already exempts the declaration's plates (one typed twice in the order still blocks) and links the declaration. `app/orders/api.py` answers `409 declaration_unusable` with a plain `ErrorResponse`, dropping `attended_order`; the drafts API answers `DeclarationUnusableResponse` with it. `_build_rows` **silently skips a line with a blank plate type**, so the screen must refuse one.

**Old screen.** `app/orders/routes/ingest.py`, `app/web/templates/ingest.html` and `ingest_pdf.html`, registered in `app/web/app.py`; tests in `tests/web/test_ingest.py` and `test_ingest_pdf.py`. `tests/api/test_order_drafts_api.py` and `test_orders_create_api.py` import helpers from the former. `app/web/helpers.py` is shared with `routes/records.py`.

**Routing and links.** `deploy/nginx/routes/orders.conf` is the pattern for a screen with redirects, checked by `tests/test_nginx_conf.py`; `frontend/next.config.ts` copies those redirects for `next dev`. Links to `/ingest`: `features/shell/nav.ts`, `shell/components/command-palette.tsx` and its view story, `features/declarations/components/order-block.tsx`, and `app/web/navigation.py` (`NAV_ITEMS`, also the Flask landing). `isActiveHref` matches by prefix, so on `/orders/new` the *Pedidos* entry (`/orders`) would light up too.

**Tests.** E2E specs stub the API on `next dev` (`frontend/e2e/orders-new.spec.ts`). Synthetic pedidos come from `tests/pdf_fixtures.py`.

**Design references** (ideas only, no code; built with this project's tokens):
1. File Dropzone, https://21st.dev/@amankaushik481/components/file-dropzone: one short prompt with formats and size on one line.
2. File Upload Multi-File Dropzone, https://21st.dev/@ephraimduncan/components/file-upload-03: a drop zone as one labelled block of a longer form.
3. Project Banner (Geist), https://21st.dev/@shugar/components/project-banner: a thin tinted strip with one sentence and one inline link, for the source banner.
4. Checkout Summary, https://21st.dev/@astralyxdev/components/checkout-summary: the summary beside the form, which stays as it is.

## Requirements

### API
1. Each item of `notices` is `{"field": string | null, "message": string}`. `field` uses the keys of the save's field errors (`order_number`, `order_date`, `requested_by`, `payment_method`, `lines.<index from 0>.plate_type`, `lines.<index>.city`); null means it concerns no single field. A problem on several lines gives one notice per line, with no line numbers in the text. The declaration's "Completa el N° de orden y elige la forma de pago" becomes one notice per field.
2. Notice texts follow `docs/FRONTEND.md`, "Writing the interface": tú, "pedido" and "N.º de pedido", dates as `dd/mm/yyyy`, no em dashes, no "(s)".
3. The draft gains `customer_id: int | null`: the stored customer the draft matched (the declaration's linked customer, otherwise the canonical-name match of `requested_by`), or null.
4. `POST /api/orders` answers `409 declaration_unusable` with `DeclarationUnusableResponse`, including `attended_order` when the declaration was attended, also when another save attended it during this one. The contract's `oneOf` lists it.
5. Declaration refusals (`check_declaration`, `_link_declaration`) and file-reading errors (`PdfExtractError` texts) that say "orden" say "pedido". Only the texts change, not the parsing or the conditions.
6. Regenerate `openapi.json` and `frontend/src/lib/api/schema.d.ts`. Nothing else in the save flow, permissions, prices or duplicate rules changes, and there is no migration.

### Draft in the browser
7. The stored draft gains its source: none, a file, or a declaration with its id and exempt plates. Raise `DRAFT_VERSION`. The source survives a reload; a save, *Descartar borrador*, logout or loading another source clears it.
8. `plate_type` may be blank in a draft. The line then shows an empty required select, no format example, plate format error or tariff, and saving is refused with "Elige el tipo de placa." under the field. A hand-added line still starts as `MOTO PARTICULAR`.
9. Turning an API draft into the form:
   - `customer_id` selects the existing customer, whose stored values win; the draft's values fill only the gaps. Without an id, a name becomes a new customer with the draft's values. No name leaves the customer empty.
   - A file with no readable date leaves the date **blank**, so it is required, not today. A declaration's order is dated today as usual.
   - Plate numbers are normalized as if typed. A blank city follows the screen's own rule: `COLOMBIA` for a nationwide type, blank for `CARRO PARTICULAR`, `CARRO PÚBLICO` or a blank type.
   - The price stays the current tariff, not a typed price.
10. `order-body.ts` sends the declaration's id, or null.

### Pedido file
11. Form pattern, page variant, as today. A *Cargar pedido* section at the top of the form holds `FileDropzone`: one PDF or `.xlsx`, up to 12 MB (Flask's request limit). At 1280x800 the N.º de pedido field is visible without scrolling.
12. While the file is read, the zone and *Guardar pedido* are disabled and the screen says "Leyendo el archivo". No invented percentage.
13. The file is read first. If the form then has data (`isBlankDraft` is false), `ConfirmDialog` asks before replacing it. Cancelling keeps everything typed, including a declaration link.
14. After loading, the one banner says "Datos cargados del archivo. Revísalos antes de guardar." and takes the focus.
15. Each notice with a `field` shows as a non-blocking warning under that field, tied by `aria-describedby`, and goes away when the field changes. A field error replaces it. Notices with no field, or whose field is not on screen, go in the banner.
16. Orders that already use the number show under N.º de pedido with the existing warning.
17. A wrong type, an oversized or unreadable file, a `413`, a `403` or a network failure shows a clear message next to the zone, leaves the form untouched and lets the person try again.

### Declaration
18. `/orders/new?declaration_id=N` loads the draft from the declaration, asking first as in 13. The banner says "Datos cargados de la declaración #N. Revísalos antes de guardar."; the number links to `/declarations?declaration=N` in a new tab for `declarations.review`, and is plain text otherwise.
19. Once the load is settled (applied, cancelled or refused), `declaration_id` leaves the URL with a replace, so a reload never overwrites edits. A network failure keeps it and the banner offers *Reintentar*. If the stored draft is already linked to N, it is kept as is, with no request and no question.
20. The declaration's plates show no "Ya está en el pedido" warning. One typed twice in this order still shows "Se repite en este pedido".
21. A declaration that is attended or not usable shows the API's message in the banner and leaves the form untouched. When there is an attending order, its number links to `/orders?order=<id>` (with `records.view`; text otherwise). An unknown or malformed id (`abc`, `0`, `-1`) shows "No encontramos esa declaración. Búscala en la lista de declaraciones e intenta de nuevo."
22. The same refusal on save keeps everything typed, shows the same banner and unlinks the declaration. The banner adds "Si guardas de nuevo, el pedido queda sin declaración."
23. After a save that attends a declaration, the toast also says the declaration was attended, and the declarations queries are refreshed. Any other failed save keeps the link.

### Switch
24. `deploy/nginx/routes/pos.conf`: `= /orders/new` goes to `$front`; `= /ingest` answers `301 /orders/new$is_args$args` and `= /ingest/pdf` answers `301 /orders/new`, both with `absolute_redirect off`. `next.config.ts` copies the two redirects. Extend `tests/test_nginx_conf.py`.
25. *Punto de venta* in `nav.ts`, "Nuevo pedido" in the palette and `NAV_ITEMS` point to `/orders/new` (not legacy). *Crear pedido* is a `next/link` to `/orders/new?declaration_id=<id>`. On `/orders/new` only *Punto de venta* is the active menu entry.
26. Delete `ingest.html`, `ingest_pdf.html`, `app/orders/routes/ingest.py`, its blueprint registration, `test_ingest.py` and `test_ingest_pdf.py`. Keep what `records.py` uses; delete helpers nothing uses any more.
27. Before deleting, go through every test in those two files. Any save, permission or CSRF rule not already covered by `tests/api/` gets an API test. Move the shared declaration helpers to a non-test module. Tests that use `/ingest` as a sample page (login, CSRF, permissions, roles, token flow, upload size, users) move to a remaining Flask page without losing what they check.

### Quality and docs
28. The front-end rules of `docs/FRONTEND.md` apply. New components have stories for each state. The pages pass axe in light and dark and work at 375 px.
29. Update `CLAUDE.md`, `README.md`, `frontend/README.md`, `deploy/nginx/routes/README.md` (if it lists the files) and, in `docs/`, `FRONTEND.md`, `WEB.md`, `DOMAINS.md`, `ARCHITECTURE.md`, `PRODUCTION.md`, `DATABASE.md` and `MIGRATION_PLAN.md`, wherever they describe `/ingest` as live or the point of sale as not routed. Fix code comments that name it as a live route.
30. `build.md` holds the text for the PR description: the six-point "Review checklist", a parity list of both old templates (each field, action, message and permission: present, or removed with the reason), and the improvements made with their reasons, or "none".

## Acceptance criteria
1. `pytest tests/api/test_order_drafts_api.py` passes with tests for: one notice per affected line with its `field`; no notice containing "—" or "(s)"; `customer_id` for a known customer, an unknown one, and a declaration.
2. `pytest tests/api/test_orders_create_api.py` checks that saving with an attended declaration answers `409` with `attended_order` `{id, order_number}`, and with a rejected one, null; nothing is saved.
3. Playwright (`cd frontend && npx playwright test e2e/orders-new.spec.ts`, API stubbed): dropping the synthetic pedido PDF fills the header and lines and shows the file banner; saving sends those values and creates the order.
4. Same spec: with typed data, loading a file asks first; cancelling keeps every value, confirming replaces them.
5. Same spec: an `invalid_file` answer and an aborted request each show a message and leave the typed data intact, and a second attempt works.
6. Same spec: a notice on the second line shows under that line's field and goes away once it is filled; saving a line with no plate type sends no request and shows "Elige el tipo de placa."
7. Same spec: `/ingest?declaration_id=3` ends on `/orders/new` with the declaration's data and a banner naming it; its existing plate shows no warning; the save sends `declaration_id: 3`.
8. Same spec: after a reload the edits remain and the save still sends `declaration_id: 3`. After a save, a discard or loading a file, the next save sends null.
9. Same spec: an attended declaration shows the reason with a link to `/orders?order=<id>`, both on opening and on saving; after the refused save the typed data remains and the next save sends null. `?declaration_id=abc` shows the not-found message.
10. Same spec: axe reports no violations in light and dark with a loaded banner and notices, and at 375 px the page does not scroll sideways.
11. `pytest tests/test_nginx_conf.py` checks the three locations of `pos.conf` exactly.
12. `frontend/test/shell-nav.test.ts` and the shell tests check that *Punto de venta* is `/orders/new`, not legacy, and the only active entry there, while `/orders` activates *Pedidos*. The declarations tests check the new *Crear pedido* link.
13. Signed in to Flask alone, a `point_of_sale` user lands on `/orders/new`, and the remaining Jinja menu links there (`tests/web/test_roles.py`).
14. `git ls-files | grep -E 'ingest(_pdf)?\.html|routes/ingest\.py|web/test_ingest'` prints nothing, and `git grep -n '/ingest' -- app frontend/src` shows no link and no comment presenting it as a live route (applied migrations excepted).
15. `build.md` maps each deleted test class to the test that now covers it or the reason it is gone, and contains the three texts of requirement 30.
16. `git grep -n 'not routed yet' -- CLAUDE.md docs/FRONTEND.md` no longer matches the point of sale, and `docs/WEB.md` documents the new notice shape, `customer_id` and the save's `409`.

## Out of scope
- Customer portal prefill (phase 7).
- The order edit page and the search by file under `/records`, and the helpers they use.
- Changes to prices, duplicate rules, permissions, the database or how files are parsed.
- Reading several files at once, keeping the uploaded file, or reading scans.
- Edits to `.github/workflows/`, `docker-compose.yml`, `web.Dockerfile`, applied migrations or `docs/factory-history/`. A stale `ingest` comment in those stays.
- Merging. The PR should tell the reviewer to merge outside point-of-sale hours, because an open `/ingest` tab loses its unsaved order.

## Assumptions
- **A refusal on save unlinks the declaration.** The old screen did the same; keeping the link would make every later save fail. The banner says so.
- **The screen asks after reading the source, not before.** A file that fails never triggers a pointless question.
- **`customer_id` is added to the draft.** Matching in the browser would repeat the server's name rules and could disagree with the save.
- **The notice shape changes without a compatibility field.** This screen is the only API consumer; the old pages go in the same PR.
- **A blank city of a nationwide type becomes an editable `COLOMBIA`.** It is the rule the new screen already has for typed lines; the old one left it blank.
- **No upload percentage.** The API client uses `fetch`, which reports none. A reading state is enough for one small file.
- **Notices are not kept after a reload.** The save still checks every required field; only the source and its banner are stored.
- **Raising `DRAFT_VERSION` discards older drafts.** The screen is not routed yet, so no staff draft is lost.
- **The E2E stubs the API, as the other specs do.** The real parsing and saving of the synthetic PDF are covered by pytest.
