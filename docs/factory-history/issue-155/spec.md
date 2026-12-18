# Move "Buscar por archivo" into the /orders screen

> Issue #155: Move "Buscar por archivo" to the orders screen

## Summary
- *Buscar por archivo* on `/orders` stops being a full page load to Flask. It opens a side panel with the shared `FileDropzone`, which posts the pedido to the existing `POST /api/plate-lookups`, and shows each plate with the orders that hold it and their production state.
- The last Flask HTML route under `/records` goes away: `app/orders/routes/` (the `records` blueprint), `records_search_pdf.html`, the nav's records endpoints and `tests/web/test_records_search_pdf.py`. The web tests that used `/records/search-pdf` as "any protected page" move to routes that remain.
- No backend contract changes: the API, its permission (`records.view`) and its messages stay as they are, so `openapi.json` and `schema.d.ts` do not change.
- Docs (CLAUDE.md, README, WEB, FRONTEND, ARCHITECTURE, DOMAINS, MIGRATION_PLAN, LOCAL_DEVELOPMENT) stop describing the Flask bridge. nginx and `next dev` answer the old URL with a 301 to `/orders?lookup=1`.

## Context

**Today's Flask bridge (to delete)**
- `app/orders/routes/records.py`: `GET /records/search-pdf` renders the empty form. `POST /records/search-pdf` reads `file` (or the old `pdf` field), runs `read_uploaded_pedido` and then `drafts.lookup_plates`, and renders `app/web/templates/records_search_pdf.html`. Both need `@permission_required("records.view")`. `app/orders/routes/__init__.py` only describes it.
- Registered in `app/web/app.py` (`from app.orders.routes.records import bp as records_bp`, `app.register_blueprint(records_bp)`, and the module docstring line 13).
- `app/web/navigation.py`: the "Pedidos" entry (`"/orders"`, `records.view`) carries the active endpoints `("records.records_search_pdf_page", "records.records_search_pdf")`. `landing_url()` also reads `NAV_ITEMS`, so a `records.view`-only user lands on `/orders` through this entry.
- What the template shows (parity list): the title "Buscar por archivo"; "← Volver a Pedidos"; a file input (PDF or .xlsx) and a submit button; the help line "Subí el pedido (PDF o Excel)… no se guarda nada." (voseo and an em dash, both against the copy rules); errors in a red box (no file: "Elegí un archivo…"; otherwise the `PdfExtractError` message); the line "Se revisaron N placa(s) del archivo "<nombre>"."; and a table with the columns "Placa (del archivo)" and "Estado". The Estado column says "Ya existe", followed by one entry per order: pedido `<n.º>` (`<fecha>`, `<requested_by>`) and a "ver pedido" link to `/orders?order=<id>`. A plate with no order says "No encontrada". A pedido without plates says "El archivo no tiene placas para verificar.". The page never writes to the database.
- `app/web/templates/_nav.html` has a comment (line 17) that names the search-pdf upload. Once the bridge is gone, `_nav.html` is rendered only by `no_permissions.html`.
- Tests that use `/records/search-pdf` as a generic protected Jinja page: `tests/web/test_login.py`, `test_permissions.py`, `test_roles.py`, `test_token_flow.py`, `test_csrf.py` (`_token(...)` and `TestUpload`), `test_nav_logout.py`, `tests/web/conftest.py` (the docstring of `produccion_client`), `tests/web/test_records.py` (its docstring), `tests/api/test_auth_api.py:119`, `tests/api/test_users_api.py:223` and `frontend/e2e/login.spec.ts:27-33`. `tests/test_nginx_conf.py:195` asserts that the orders regex does not match `/records/search-pdf`.
- nginx: `deploy/nginx/routes/orders.conf` sends `/records` and `/records/<id>(/edit)` to `/orders` with a 301 and leaves the rest of `/records/` to Flask. `frontend/next.config.ts` copies these redirects for `next dev`.

**The API (unchanged)**
- `POST /api/plate-lookups` (`app/orders/drafts_api.py::create_plate_lookup`) takes a multipart `file` and needs `records.view` and `X-Requested-With`. It answers **200** `{"items": [{"plate_number", "orders": [{"id", "order_number", "order_date", "customer", "production_status"}]}]}`. `items` holds the plates in document order, and a plate with no live order has `orders: []`. A missing or unreadable file answers **400** `invalid_file` with a Spanish message, for example `UNREADABLE_MESSAGE` = "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx)." in `app/orders/pedido_upload.py`; there are also messages for an empty file, an unsupported file and a legacy .xls. It also answers 401, 403 and 413. Tests: `tests/api/test_plate_lookups_api.py`. Docs: `docs/WEB.md`, "Order draft and plate lookup endpoints".
- The response has no plate type: the pedido's own type is not returned.

**Front end to reuse**
- `frontend/src/features/orders/components/orders-view.tsx`: the `/orders` screen. The `PageHeader` action is an `<a href="/records/search-pdf">` with an eslint-disable. Its URL state lives in `features/orders/url-state.ts` (`ORDERS_URL_STATE`, nuqs, `order` = the open panel). The `shownId` pattern keeps the last order mounted while its panel closes. The screen as a whole already requires `records.view` ("Sin permiso para esta pantalla").
- `frontend/src/components/file-dropzone.tsx` (`FileDropzone`: `accept`, `maxSizeBytes`, `onFile`, `disabled`, `label`, `acceptLabel`, `typeError`, `error`). Its pedido usage to copy is `features/orders/components/load-order-section.tsx`: `ACCEPT = ["application/pdf", ".pdf", ".xlsx"]`, "PDF o Excel", `MAX_FILE_BYTES` from `hooks/use-prefill.ts`, the "Leyendo el archivo" status line with `Loader2Icon`, and the typeError copy.
- `features/orders/api/use-order-drafts.ts::useDraftFromFile`: the multipart `api.POST` pattern (`bodySerializer` building a `FormData`), with `unwrap` from `@/lib/api/errors` (`ApiError`, `NETWORK_MESSAGE`, `UNEXPECTED_MESSAGE`). `hooks/use-prefill.ts::asApiError` turns any failure into a message. The client (`src/lib/api/client.ts`) already refreshes the session or redirects to the login page on a 401.
- `src/components/side-panel.tsx` (`SidePanel`), `src/components/plate.tsx` (`<Plate number type>`; an empty or unknown type renders the neutral style), `src/components/status-badge.tsx` with `PRODUCTION_STATUS_LABELS` and `STATUS_TONES` from `@/features/production` (as `orders-table.tsx` uses them), `src/lib/format.ts` for dates, and `components/empty-state.tsx`.
- `frontend/e2e/orders.spec.ts`: the stubbed `/orders` spec on `next dev`, with `signIn`, `ORDER_42` and axe. `frontend/e2e/orders-new.spec.ts::dropFile` drops a synthetic `pedido-4130.pdf` through a `DataTransfer`.
- `docs/FRONTEND.md`, "Orders (`/orders`)": its Toolbar bullet, "Flask bridge and redirects" and "Follow-ups", plus the copy table row at about line 1316.

**21st.dev references** (searched: "file upload dropzone results table", "file upload sheet side panel", "upload results status table", "drag and drop file upload")
1. File Dropzone by amankaushik481, https://21st.dev/@amankaushik481/components/file-dropzone: a quiet dashed zone with one icon, one label and a single hint line ("types · size"). This is what the existing `FileDropzone` already does. Reference for keeping the zone plain inside the panel.
2. File Upload Drag & Drop by ephraimduncan, https://21st.dev/@ephraimduncan/components/file-upload-04: a dropzone embedded in a panel with a heading and short description above it. Reference for the panel's layout: the heading, one help line, the zone, then the content.
3. Upload Queue by aadixc0de, https://21st.dev/@aadixc0de/components/upload-queue: after the upload, a single line names the file and its state. Reference for the "Se revisaron N placas de <archivo>" summary line under the zone.
4. Orders Table by infiniterraetincelle, https://21st.dev/@infiniterraetincelle/components/orders-table: compact rows with an identifier, a linked order and a status pill on one line. Reference for the result table rows (plate, linked order, production badge).
5. Sheet by sopo, https://21st.dev/@sopo/components/sheet: a right-hand sheet over the list. Reference for the surface, already implemented by `SidePanel`.

## Requirements

**Front end**
1. Page pattern: **list** (`/orders` stays the list page). The lookup is a **slide-over** over it, built with `SidePanel` and titled "Buscar por archivo". No new route and no full page load.
2. `ORDERS_URL_STATE` gains `lookup` (`parseAsBoolean`), meaning the lookup panel is open. The header button *Buscar por archivo* (same `FileSearchIcon`, `variant="ghost"`, now a `<Button>`, not an `<a>`, with the eslint-disable comment removed) sets `lookup=true`. Closing the panel sets it to null. A reload with `?lookup=1` opens the empty panel.
3. A new hook `features/orders/api/use-plate-lookup.ts` (TanStack `useMutation`) posts the file to `POST /api/plate-lookups` as multipart `file`, through the generated client, the way `useDraftFromFile` does. It saves nothing and invalidates no query.
4. The panel body contains, in this order:
   - one help line: "Sube un pedido para ver si sus placas ya están en otro pedido. No se guarda nada."
   - a `FileDropzone` configured like `LoadOrderSection`: the same `ACCEPT`, `acceptLabel` "PDF o Excel", `MAX_FILE_BYTES`, label "Arrastra el pedido aquí o elige el archivo", and its typeError "Este tipo de archivo no se admite. Sube el pedido en PDF o Excel (.xlsx)."
   - while the request runs: the zone is disabled and a `role="status"` line with the spinner says "Buscando las placas".
   - the result.
   The zone stays above the result, so dropping another file replaces the result.
5. Result summary, one line naming the file: "Se revisaron 3 placas de pedido-4130.pdf." or, for exactly one, "Se revisó 1 placa de pedido-4130.pdf.". Use real plurals, never "placa(s)".
6. Result table, one row per item in API order, with the columns:
   - **Placa**: `<Plate number={plate_number} type="" />`, because the API gives no type (see Assumptions).
   - **Pedidos**: "Sin pedido" in muted text when `orders` is empty. Otherwise one line per order: a link-styled button "Pedido <n.º>", followed by the order date through `src/lib/format.ts` and the customer, for example "Pedido 4127 · 01/12/2026 · TRANSITOS SAS".
   - **Producción**: the production `StatusBadge` of each order (`PRODUCTION_STATUS_LABELS` / `STATUS_TONES`), on the same line as that order, so each badge lines up with its order; empty when there is no order.
   Long customer names truncate or wrap without overflowing the panel at 375 px.
7. A pedido with no plates (`items: []`) shows "El archivo no tiene placas para revisar. Sube otro pedido." in place of the table. The zone stays usable.
8. A click on an order (or `Enter`/`Space` on it) sets `order=<id>` and keeps `lookup`. While `order` is set, the order panel shows in place of the lookup panel (one sheet at a time, the same precedent as `DeliveryPanel`). When the order panel closes, the lookup panel shows again with its last result intact. To make this work, the component that owns the mutation result stays mounted while the order panel is open, following the `shownId` pattern; the result is not copied into the URL or into Context.
9. Errors appear under the zone through `FileDropzone`'s `error` prop:
   - a 400 `invalid_file` (or any ApiError) shows the API's own message as is, for example "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx).".
   - a network failure shows `NETWORK_MESSAGE`.
   - any other non-API failure shows `UNEXPECTED_MESSAGE` (reuse the `asApiError` approach).
   - a 403 shows the API's message.
   - a 401 is left to the client's refresh and redirect.
   An error clears the previous result, and the next successful drop clears the error.
10. Components follow `docs/FRONTEND.md`, "Rules". One component per file, each under about 150 lines. A component either fetches or renders props: for example `plate-lookup-panel.tsx` owns the hook, and `plate-lookup-results.tsx` (summary and table) renders props. If adding the panel would push `orders-view.tsx` past about 150 lines, the panel wiring is extracted. There is no prop drilling beyond one level, and design tokens only.
11. Storybook stories next to the new presentational component(s), covering: zero plates, one plate without an order, one plate in one order, a plate in several orders, many plates (20 or more), a long customer name, the reading state and an error message. They pass `npm run storybook:a11y` like the existing stories.
12. Vitest unit tests cover the summary text (0, 1 and several plates) and, if the result rendering has logic (for example "Sin pedido" against the order lines), that rendering too, following the repo's existing vitest setup.
13. `frontend/e2e/orders.spec.ts` gains a test that stubs `POST /api/plate-lookups` (recording that it was called with a multipart body that contains `file`). The test opens *Buscar por archivo*, drops a synthetic `pedido-4130.pdf` (same `DataTransfer` technique as `orders-new.spec.ts`), and asserts the following:
    - a plate held by `ORDER_42` shows "Pedido 4127" with its production badge.
    - a second plate shows "Sin pedido".
    - the summary says "Se revisaron 2 placas de pedido-4130.pdf.".
    - clicking "Pedido 4127" opens the order panel ("Pedido 4127"), and closing it shows the lookup result again.
    A second test stubs a 400 `invalid_file` and asserts that its message shows. Axe runs on the open lookup panel with results, in light and dark, with no violations.

**Backend deletion**
14. Delete `app/orders/routes/` (both `records.py` and `__init__.py`) and `app/web/templates/records_search_pdf.html`. In `app/web/app.py`, remove the import, the registration and the docstring line. No Flask rule under `/records` remains: `[r.rule for r in app.url_map.iter_rules() if r.rule.startswith("/records")] == []`.
15. `app/web/navigation.py`: the "Pedidos" entry stays (`landing_url` and the nav need it), but its active endpoints become `()` and its comment stops naming a Flask bridge. Update the comment in `_nav.html` that names the search-pdf upload.
16. Update every docstring and comment that names the bridge: `app/orders/__init__.py`, `app/orders/drafts.py` (module docstring), `app/orders/drafts_api.py` (module docstring), `app/orders/service.py:28` and `:951` (they still name "the Jinja /records routes"), `tests/conftest.py:284` and `tests/core/db/test_orders.py:114`.
17. Delete `tests/web/test_records_search_pdf.py`. Before deleting it, move into `tests/api/test_plate_lookups_api.py` every lookup behaviour it checks that those API tests don't already cover:
    - consult-only: nothing is inserted, even when a plate already exists.
    - an `.xlsx` is looked up like the PDF.
    - a non-PDF, a PDF that is not a pedido, an empty file and a pedido with no lines answer 400 `invalid_file` or 200 with `items: []` as the API does, and never 500.
    - the `production` role (`records.view`) is allowed.
    - a multi-megabyte pedido is not refused for its size.
    `tests/web/test_records.py` gains assertions that `GET` and `POST /records/search-pdf` answer 404 on Flask, and its docstring no longer points at the deleted file.
18. Retarget every other test that used `/records/search-pdf` to a route that remains, keeping what each test is about:
    - login and refresh redirects of a Jinja request (`?next=`, `/api/auth/refresh/continue`, a deactivated user bounced to `/login`): use `GET /` (`@authenticated`; a logged-in user with permissions gets a 302 to the landing URL, and one with none gets the 403 `no_permissions.html`).
    - "this role may or may not use `records.view`" (200/403): use `GET /api/orders` (`records.view`, `READ_PERMISSION` in `app/orders/api.py`).
    - checks that need a rendered `_nav.html` (the logout form and its draft-clearing script in `test_nav_logout.py`, the CSRF token for `/logout` in `test_csrf.py`): render `/` as a user with no permissions (the `no_permissions.html` page includes `_nav.html`).
    - checks of which nav links a permitted user's Jinja nav shows (`test_roles.py`, `test_login.py:121-131`, `test_permissions.py::test_admin_nav_links_the_next_cash_summary`): no Flask page shows them to a permitted user any more. Assert the same thing on the `nav_items` that `_inject_permissions` computes (or on `NAV_ITEMS` filtered by the role's permissions), or delete the check where it only tested the removed page. Say in the PR which ones were deleted.
    - `tests/web/test_csrf.py::TestUpload` is deleted: no Flask upload form remains, and `/api` is exempt from CSRF. `test_every_posting_form_carries_the_token` still passes, through `_nav.html`'s logout form.
    - `tests/api/test_auth_api.py:119` and `tests/api/test_users_api.py:223` move to `GET /api/orders`.
    - `frontend/e2e/login.spec.ts`: the "next=/records/search-pdf" test becomes "signing in from /login?next=/orders lands on Pedidos". It asserts the `/orders` URL and the "Pedidos" heading.
19. Redirect the old URL. In `deploy/nginx/routes/orders.conf`, `location = /records/search-pdf { absolute_redirect off; return 301 /orders?lookup=1; }` replaces the comment that says the rest stays on Flask. Add the same redirect to `frontend/next.config.ts`. Update `tests/test_nginx_conf.py` for the new location, and keep its assertion that the `(\d+)` regex does not match `/records/search-pdf`.

**Docs**
20. `CLAUDE.md`, the `app/orders/` bullet: there is no `routes/records.py` and no `/records/search-pdf` any more. The `/orders` panel and *Buscar por archivo* (`POST /api/plate-lookups`) are the Next.js front end, and the drafts and lookups line says they are shared by the point of sale and `/orders`, not by `/records/search-pdf`.
21. `docs/FRONTEND.md`, "Orders (`/orders`)":
    - add `lookup` to the URL state.
    - replace "*Buscar por archivo* … full page load" with a **Buscar por archivo** bullet that describes the panel, its states and copy, and the back-and-forth with the order panel.
    - "Flask bridge and redirects" says the search by file is in Next and `/records/search-pdf` answers a 301 to `/orders?lookup=1`.
    - remove the drop zone from "Follow-ups".
    Update the copy table row at about line 1316 if its "Replacement" column no longer matches.
22. `docs/WEB.md`:
    - rewrite the paragraph at lines 20-35 so it no longer names the `/records/search-pdf` routes or `records.py`.
    - delete the two route-table rows and the read-only paragraph under them.
    - delete the `records_search_pdf.html` row in the templates table.
    - remove the `/records/search-pdf` mention near line 637.
    - note the new 301 where the `/records` redirects are described.
23. `README.md` (lines 51-52 and 99), `docs/ARCHITECTURE.md:72-73`, `docs/DOMAINS.md:35`, `docs/LOCAL_DEVELOPMENT.md:125` and `docs/MIGRATION_PLAN.md` (the "Remaining" sentence at about line 285; the table row at line 100 may stay, because it records the mapping): update each so it no longer describes the Flask bridge as present.

## Acceptance criteria
1. On `/orders` (`npm run dev` with the API stubbed, or the running stack), clicking *Buscar por archivo* opens a side panel titled "Buscar por archivo" without a page load, and the URL gains `lookup`. Check: the new Playwright test in `frontend/e2e/orders.spec.ts`.
2. Dropping a pedido calls `POST /api/plate-lookups` with a multipart `file` and shows "Se revisaron 2 placas de pedido-4130.pdf.", one row with "Pedido 4127" and its production badge, and one row with "Sin pedido". Check: `cd frontend && npx playwright test e2e/orders.spec.ts`.
3. Clicking "Pedido 4127" in the result opens that order's panel (`?order=42`). Closing it shows the lookup panel again with the same result. Check: the same Playwright test.
4. A 400 `invalid_file` answer shows its message under the zone. Check: the second Playwright test.
5. Axe reports no violations on the lookup panel with results, in light and in dark mode. Check: the same spec.
6. The new components have stories for zero, one and many plates, several orders, a long customer name, reading and error, and `npm run storybook:a11y` passes.
7. Vitest covers the singular and plural summary text: `cd frontend && npm run test -- --run` includes and passes it.
8. No Flask route under `/records` exists. Check: `.venv/Scripts/python -c "from app.web.app import app; print([r.rule for r in app.url_map.iter_rules() if r.rule.startswith('/records')])"` (with the env vars the app needs) prints `[]`, and `tests/web/test_records.py` asserts 404 for `GET` and `POST /records/search-pdf`.
9. `app/orders/routes/`, `app/web/templates/records_search_pdf.html` and `tests/web/test_records_search_pdf.py` no longer exist.
10. `git grep -n -e "search-pdf" -e "search_pdf" -e "routes/records" -e "routes.records" -e "records_bp" -- . ":!docs/factory-history"` matches only:
    - the redirect in `deploy/nginx/routes/orders.conf` and `frontend/next.config.ts`.
    - their checks in `tests/test_nginx_conf.py` and `tests/web/test_records.py`.
    - doc lines that describe that redirect or the historical mapping in `docs/MIGRATION_PLAN.md`.
11. `tests/api/test_plate_lookups_api.py` contains tests for: saves nothing, an `.xlsx` pedido, a non-PDF or empty upload answering 400 `invalid_file`, the production role allowed, and a multi-megabyte pedido accepted.
12. `landing_url({"records.view"}) == "/orders"` still holds (an existing or new test in `tests/web/test_permissions.py`).
13. `tests/test_nginx_conf.py` asserts that `/records/search-pdf` answers `301 /orders?lookup=1`. `frontend/next.config.ts` has the same redirect.
14. `frontend/e2e/login.spec.ts` no longer uses `/records/search-pdf`, and its next-path test lands on `/orders`.
15. `openapi.json` and `frontend/src/lib/api/schema.d.ts` are unchanged (`git diff origin/main -- openapi.json frontend/src/lib/api/schema.d.ts` is empty).
16. CLAUDE.md, README.md, docs/WEB.md, docs/FRONTEND.md, docs/ARCHITECTURE.md, docs/DOMAINS.md, docs/LOCAL_DEVELOPMENT.md and docs/MIGRATION_PLAN.md no longer describe `/records/search-pdf` as a live Flask page, and `docs/FRONTEND.md` "Orders (`/orders`)" describes the *Buscar por archivo* panel.
17. The PR description has the issue's "Review checklist" section (6 points, each with how it was verified), the parity list against `records_search_pdf.html` (each item kept, or dropped with a reason: "Volver a Pedidos", the voseo help line, "Ya existe"/"No encontrada" becoming the order lines/"Sin pedido"), and the improvements made, each with its reason. These include the lookup-to-order-and-back flow, the production column, the `?lookup=1` redirect, and the nav tests moved or deleted.

## Out of scope
- Saving anything from the lookup: no "Registrar pedido" from the result, and no marking of duplicates.
- Any change to `POST /api/plate-lookups`, its schemas, `lookup_plates` or `find_orders_for_plate`, including adding a plate type to the response. `openapi.json` and `schema.d.ts` must not change.
- Changing `FileDropzone`, `SidePanel`, `Plate` or other shared components beyond what a story needs.
- Reworking or removing `_nav.html`, `no_permissions.html`, `NAV_ITEMS` or `landing_url` beyond requirement 15.
- The `records.*` permission codes (`records.view`, `records.delete`) and their uses in `frontend/src/features/shell/nav.ts`, `roles/schemas.ts` and `app/dashboard/service.py`. These are permission names, not the route.
- Multi-file lookups, keeping the result across reloads, or exporting it.
- Anything under `docs/factory-history/`.

## Assumptions
- **Plate colour:** `<Plate>` gets an empty type (neutral style) because the API returns no plate type and intake left the API unchanged. The colour code is not part of parity: the Flask page showed bare text.
- **API messages:** the error under the zone is the API's own `invalid_file` message, not a fixed string. The API already says "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx)." for an unreadable file, and its other messages (an empty file, an old .xls) are more specific.
- **Panel in the URL:** the open lookup panel is URL state (`?lookup=1`) but its result is not, following the FRONTEND rule that URL state holds the open panel. The result lives only in the mounted component, which is enough because nothing is saved.
- **Lookup to order and back:** opening an order from the result replaces the lookup sheet, and closing the order brings the lookup back. This follows the existing one-sheet-at-a-time `DeliveryPanel` precedent, and lets someone check several plates in a row.
- **No extra permission gate:** the button gets no separate `<Can>`, because the whole `/orders` screen already requires `records.view`, the same permission the API enforces.
- **Old URL:** `/records/search-pdf` gets a 301 to `/orders?lookup=1` instead of a 404, consistent with every other retired page (`/records`, `/ingest`, `/cuadre`). A bookmarked POST target has no use, so only the redirect is added.
- **Nav entry:** "delete the nav entry" in the intake is read as removing the records endpoints from the "Pedidos" entry, not the entry itself. Removing the entry would send `records.view`-only users to the no-permissions page.
- **Dropped parity items:** "← Volver a Pedidos" goes, because closing the panel returns to the list. The voseo help line is rewritten under the copy rules.
