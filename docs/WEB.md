# Web (`app/web/`)

[← back to index](README.md)

Since Phase 1d, `app.py` only creates the `app` object, initializes Sentry
(if `SENTRY_DSN` is set), registers one blueprint per domain and
keeps the 2 routes too small to have their own (`/` and
`/healthz`) — 83 lines in total. The real routes live in the domain
packages; helpers shared by 2+
blueprints (`today_iso`, `_options`, `_padded`, etc.) live in
`app/web/helpers.py`. Storing and
serving uploaded files (`resolve_upload_path`, `send_stored_file`,
`save_photo`, `save_signature_png`, `UPLOADS_DIR`) lives in
`app/shared/uploads.py`. The `/logout` route and the
shared sign-in code live in the auth domain, `app/auth/` (`routes.py`,
`api.py` and `login.py`); the per-request access check,
`permission_required`, lives in `app/shared/auth.py`. The
production domain has no HTML routes: its order detail is the panel of the
Next.js `/production` screen (see [`PRODUCTION.md`](PRODUCTION.md)). The cash
summary has no Flask route either: it is the Next.js `/cash-summary` screen
over `/api/cash-summary` (`app/cash_summary/api.py`), and nginx answers the
old `/cuadre` and `/cuadre/pdf` with a 301
(`deploy/nginx/routes/cash-summary.conf`). The `/ingest`, `/records` and
`/review` routes live in the orders domain, `app/orders/routes/`
(`ingest.py`, `records.py`, `review.py`), which also holds the ingestion
pipeline (`app/orders/service.py`), the pedido parsers and the orders and
plates SQL (`app/orders/repository/`); their templates stay in
`app/web/templates/` too. The `/declaraciones` and `/declaracion` routes live
in the declarations domain, `app/declarations/` (`routes.py` for the staff
screens; `public_routes.py`, `public_api.py`, `submission.py` and
`antispam.py` for the public form), which
also holds the submission and review rules (`service.py`), the PDF
(`pdf.py`) and the declarations SQL (`repository.py`); its templates stay
in `app/web/templates/` as well.

## Routes

| Method | Path | Blueprint | What it does | Calls from `core` | Template | Auth |
|---|---|---|---|---|---|---|
| GET | `/` | — (Next.js) / `app.py` | Served by Next behind the proxy (`deploy/nginx/routes/shell.conf`): the home dashboard, *Inicio* (`frontend/src/features/dashboard/`, fed by `GET /api/dashboard`), or "Sin permisos" for a user who can open no screen. Flask's `index` is no longer reached through the proxy; on Flask alone it still redirects to `landing_url()`, or responds 403 with `no_permissions.html` | — | (redirect) / `no_permissions.html` | `@authenticated` |
| GET | `/healthz` | `app.py` | Liveness probe | — | — | open |
| GET | `/login` | — (Next.js) | Not a Flask route: the Next.js login screen, sent to `plates-front` by `deploy/nginx/routes/login.conf` (see "Login" below). Flask alone answers 404 | — | — | open |
| POST | `/logout` | `app/auth/routes.py` | Clears the `access_token` cookie and the session, then redirects to `/api/auth/logout/continue` (POST only: a GET responds 405 and closes nothing) | `login.clear_access_cookie` | (redirect) | open |
| POST | `/api/auth/login` | `app/auth/api.py` | JSON login: sets the `access_token` and `refresh_token` cookies (see "JSON API (`/api`)") | `login.sign_in`, `login.set_token_cookies` | (JSON) | open |
| POST | `/api/auth/refresh` | `app/auth/api.py` | Rotates the refresh token and reissues both cookies with the user's current permissions | `refresh_tokens.rotate`, `repository.get_user_by_id` | (JSON) | open (refresh cookie) |
| POST | `/api/auth/logout` | `app/auth/api.py` | Revokes the refresh token and clears both cookies; 204 | `refresh_tokens.revoke` | — | open |
| GET | `/api/auth/me` | `app/auth/api.py` | The user and permissions of the access token, without reading the database | `current_user` | (JSON) | access cookie (401 without it) |
| GET | `/api/auth/refresh/continue` | `app/auth/api.py` | Jinja only: rotates the tokens and redirects to the safe `next` (or `/`); without a refresh cookie, or when the refresh fails, clears both cookies and redirects to `/login` | `login.refresh` | (redirect) | open (refresh cookie) |
| GET | `/api/auth/logout/continue` | `app/auth/api.py` | Jinja only: revokes the refresh cookie's token, clears both cookies and redirects to `/login` | `login.sign_out` | (redirect) | open |
| GET/POST | `/declaracion` | `app/declarations/public_routes.py` | Public sworn-declaration form (QR at the counter), only for people who declare for themselves (PROPIETARIO / POSEEDOR; a `GESTOR` sent by hand is rejected with 400; the endpoint for gestores is planned). POST (the pipeline of `submission.py`, shared with `POST /api/public/declarations`): honeypot, signed token, Turnstile, per-IP limit (20/hour; customers share the shop's wifi IP), reads 1 to 30 ownership cards (`card_<i>_*`) with a single declarant and a single signature, saves the signature and the **mandatory photos** (the declarant's ID card and the ownership card, front and back of each, and the photo of the used plate(s) of each card, for both deterioration and loss, unless the customer ticks «Perdí mis placas» ("I lost my plates") on that card (`card_<i>_plates_lost`; then that photo is neither requested nor saved and the declaration detail says so); JPG/PNG/WebP detected by content, max. 5 MB each, the browser shrinks them before sending; the body of this POST allows up to 40 MB) in `UPLOADS_DIR`, validates and saves the declaration always as `pending_review` («Por revisar», "To review") **without creating anything** (customer and ownership cards are created when the point of sale approves it). Responds **503** (`declaration_unavailable.html`) while `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (or `TURNSTILE_BYPASS`) are not set. The declarant's name cannot contain digits (same rule as "Solicitado por" ("Requested by") in `/ingest`, so staff can create the order afterwards): the browser warns (`pattern`) and the server rejects it with 400. The success page is identical for every declaration (with or without alerts): it never reveals status, alerts or the previous owner | `submission.submit_form` (`declaration_errors`, `submit_declaration`, `declarations_repository.count_recent_by_ip`) | `declaration.html`, `declaration_received.html`, `declaration_unavailable.html` | **no login** (the only public route that writes) |
| GET | `/ingest` | `ingest.py` | "Registrar" ("Register") form — full capture of a POS order (Phase 3). With `?declaration_id=N` (the button in `/declaraciones`) it arrives **pre-filled from an approved declaration not yet attended** (`production_order_id` NULL), just like the PDF: **it saves nothing**. Header: today's date, order no. and payment method empty (staff decide those), customer = the declarant (the gestor if a gestor acted; otherwise, the customer linked to the cards) with all their data. One `placa` line per ownership card, in order: the card's plate type (empty if not recognized), plate, quantity, reason, brand and value = current rate for the type (empty if none); the city is the card's «matriculado en» ("registered in") (uppercased); if the card does not have it, it stays empty and a notice asks for it for `CARRO PARTICULAR`/`CARRO PÚBLICO` lines. Nonexistent or malformed id → 404; pending, rejected, already attended or **approved with some `PÉRDIDA` card whose notarial authentication has not yet been marked as received** → the normal form with a Spanish error (if already attended, it says with which order and links to its detail; `DETERIORO`-only declarations are never blocked this way) | `drafts.draft_from_declaration` (shared with `POST /api/order-drafts`), `orders_repository.distinct_requested_by/cities`, `pricing_repository.current_prices`, `customers_repository.list_customers` | `ingest.html` | `@permission_required("orders.capture")` |
| POST | `/ingest` | `ingest.py` | Reads the form into a `service.OrderDraft` and saves it through `service.create_order`, the same save flow as `POST /api/orders`: order+plates (resolves/creates customer, snapshots prices); handles the duplicate order/plate notices and the opt-in "Reemplazar" ("Replace"). **The customer's document type and number are mandatory**: right after the declaration re-check and before any line validation, duplicate check or write (normal path, "Reemplazar" and declaration-backed orders alike), a type outside `DOCUMENT_TYPES` or a blank number saves nothing and returns the form as typed with the banner "Completa el tipo y el número de documento del cliente antes de guardar." and a field error under each missing control ("Elige el tipo de documento del cliente.", "Escribe el número de documento del cliente."). A number the matched customer already has is locked in the form but still posted, through the hidden mirror `documentNumberLocked`. **The city is mandatory on every line** (except "Orden anulada" ("Voided order")): the browser requires it (`required`) and the server rejects a line without a city with "Línea N: elige la ciudad…" ("Line N: choose the city…") and saves nothing. The save-flow messages use tú ("Elige una forma de pago.", "Agrega al menos una placa.") and validation banners carry no `Error: ` prefix; an unexpected error still shows `Error: <exc>`. Only `CARRO PARTICULAR` / `CARRO PÚBLICO` depend on a city (left blank so it is chosen); for the other types the form suggests `COLOMBIA` (editable). If it carries the hidden field `declaration_id`, the server **re-validates** the declaration (exists, approved, not attended and, if it has a `PÉRDIDA` card, with the notarial authentication received; otherwise it saves nothing and returns the form as is with the error); the plates of its cards are **not blocked** as "already exists" (the case is replacing a lost or deteriorated plate; typing the same plate twice in the submission still blocks) and, in the **same transaction** as the save (normal path and "Reemplazar"), the declaration is marked attended by the id of the order this save inserted (`declarations_repository.set_declaration_production_order`), never looked up again by number. The hidden field travels in all re-renders (duplicate order/plate notices, errors). Without `declaration_id` the behavior does not change | `service.create_order` (`process_rows`, `replace_order`, `find_duplicate_plate_numbers`, `customers_repository.resolve_or_create_customer`, `orders_repository.find_orders_by_number`, `declarations_repository.set_declaration_production_order`) | `ingest.html` | `@permission_required("orders.capture")` |
| GET | `/ingest/pdf` | `ingest.py` | Order upload form (PDF or Excel `.xlsx`; field `file`) | — | `ingest_pdf.html` | `@permission_required("orders.capture")` |
| POST | `/ingest/pdf` | `ingest.py` | Parses the order (PDF or `.xlsx`, told apart by **content**, not by extension; also accepts the old field name `pdf`) including footer fields, and re-renders `ingest.html` pre-filled (**saves nothing**). An old `.xls`, a zip that is not Excel or any other file gives a Spanish error (400) | `pedido_upload.read_uploaded_pedido`, `drafts.draft_from_pedido` (shared with `POST /api/order-drafts`) | `ingest.html` | `@permission_required("orders.capture")` |
| GET | `/review` | `review.py` | Queue of plates with `is_possible_duplicate` | `orders_repository.review_rows` | `review.html` | `@permission_required("duplicates.review")` |
| POST | `/review/update` \| `/resolve` \| `/delete` | `review.py` | Edits/marks as reviewed/deletes a flagged row | `orders_service.update_plate`, `mark_plate`, `delete_plate`, shared with `/api/plates` (see "Plates endpoints"); an unknown `plate_id` writes nothing | (redirect) | `@permission_required("duplicates.review")` |
| GET | `/inventory` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/routes/inventory.conf`): the inventory screen (`frontend/src/features/inventory/`, see `docs/FRONTEND.md`, "Inventory (`/inventory`)"), which reads and writes through `/api/inventory` and `/api/blank-preparations`. Flask has no route for it, nor for the old `POST /inventory/alistado` (404 on Flask alone, no redirect) | — | — | the screen asks for `inventory.manage`; the API enforces it |
| GET | `/prices` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/routes/prices.conf`, which also answers the old Spanish URL with a 301 to `/prices`): the prices screen (`frontend/src/features/pricing/`, see `docs/FRONTEND.md`, "Prices (`/prices`)"), which reads and edits through `/api/plate-type-prices`. Flask has no route for it | — | — | the screen asks for `pricing.manage`; the API enforces it |
| GET | `/customers`, `/customers/<id>` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/routes/customers.conf`): the customers screen (`frontend/src/features/customers/`, see `docs/FRONTEND.md`, "Customers (`/customers`)"), which reads and edits through `/api/customers`. `/customers/<id>` permanently redirects to `/customers?customer=<id>` (`frontend/next.config.ts`). Flask has no route for these paths any more (404 on Flask alone) | — | — | the screen asks for `customers.manage`; the API enforces it |
| GET | `/users` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/routes/users.conf`, which also answers the old Spanish URLs with a 301: the list to `/users`, the new-user form to `/users?user=new` and a user's page to `/users?user=<id>`): the users screen (`frontend/src/features/users/`, see `docs/FRONTEND.md`, "Users (`/users`)"), which reads and edits through `/api/users` and `/api/roles`. Flask has no route for it, nor for the old user pages (404 on Flask alone) | — | — | the screen asks for `users.manage`; the API enforces it |
| GET | `/users/roles` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/routes/roles.conf`, which also answers the old Spanish URLs with a 301: the list to `/users/roles`, the new-role form to `/users/roles?role=new` and a role's page to `/users/roles?role=<name>`): the "Roles y permisos" screen (`frontend/src/features/roles/`, see `docs/FRONTEND.md`, "Roles (`/users/roles`)"), which reads and writes through `/api/roles` and `/api/permissions`. Flask has no route for it, nor for the old role pages (404 on Flask alone) | — | — | the screen asks for `users.manage`; the API enforces it |
| GET | `/declaraciones` | `app/declarations/routes.py` | List of sworn declarations from the public form: **one row per declaration** with the declarant (name and `acting_as`), the number of ownership cards, the **total plates** (sum of `plate_quantity`), a compact summary (`ABC123 · DEF45G +3`, and the reasons counted per card, `PÉRDIDA` first: `1 deterioro` or `2 pérdida · 1 deterioro`, in red if there is any loss), **a single status badge** (the derived *stage*, `declaration_stage`), alerts (union) with the number of the card that caused them, and date. Every declaration from the public form is left `pending_review` (with or without alerts) and creates nothing until the point of sale approves it. Stages (badge and `?stage=` tabs, computed in SQL in `declarations_repository.list_declarations(stage=...)`): **Por revisar** ("To review") (`to_review`, default tab with counter: `pending_review`), **Falta autenticación** ("Authentication missing") (`awaiting_notarization`: approved, with some `PÉRDIDA` card, `notarized_received_at` NULL and no order), **Lista para pedido** ("Ready for order") (`ready`: approved, no pending notarial step and no order), **Atendidas** ("Attended") (`attended`: already has `production_order_id`) and **Rechazadas** ("Rejected") (`rejected`), plus **Todas** ("All") (`?stage=all`); the old `?status=`/`?attended=` parameters are no longer read. The reason (`PÉRDIDA`/`DETERIORO`) remains a separate badge per card. `?reason=` filter (`all` = Todos by default, `loss` = Pérdida, `deterioration` = Deterioro; **one** card with that reason is enough; also accepts the stored words `PÉRDIDA`/`DETERIORO`; it is combined with the stage and the search and kept across tabs), `?q=` search (declarant or plate/license/owner of **any** card), pending first and a pending counter. The cards are loaded with a single query (`declarations_repository.list_cards_for_declarations`). On narrow screens each row is shown as a card | `declarations_repository.list_declarations(stage, query, reason)`, `declarations_repository.declaration_stage`, `requires_notarization`, `declarations_repository.list_cards_for_declarations` | `declarations.html` | `@permission_required("declarations.review")` (the `production` role gets 403: it handles identity data) |
| GET | `/declaraciones/<id>` | `app/declarations/routes.py` | Detail: the same single stage badge next to the title, declarant block, their single signature and the notarized PDF, and **one section per ownership card** ("Tarjeta de propiedad N de M" ("Ownership card N of M")) with its data, reason, number of plates, its owner (and DUEÑO/POSEEDOR relationship) and, once approved, the customer and card created or linked (link to `/customers?customer=<id>` for admin only, because that screen is admin-only). Each card's reason is a badge (`PÉRDIDA` in red, `DETERIORO` in blue). If pending, a summary "Retenida por X de M tarjetas" ("Held by X of M cards") (only when some card has alerts; a declaration **without alerts** is also reviewed: the "Aprobar" ("Approve") block says "Esta declaración no tiene alertas" ("This declaration has no alerts") and explains that approving creates or links the customer, the gestor if applicable and each ownership card) with links to the cards that hold it and, inside **each** card, the explanation of **its** alerts with the real context (date of the last manufacture and since when it can be repeated, existing cards and their owners, type/document of the existing customer, same name repeated in the declaration). The gestor's alerts (type/document) are copied to all cards and labeled "Gestor ...". Authenticated staff only; alerts are never shown on public pages. If the declaration is **approved and not attended**, the highlighted button **"Crear pedido"** ("Create order") appears at the top (link to `/ingest?declaration_id=<id>`), visible to admin and `point_of_sale` (the point of sale is who reviews: approving, rejecting and reassigning also belong to both roles); if pending, the notice "el punto de venta revisa todas las declaraciones; el pedido se podrá crear cuando el punto de venta apruebe la declaración" ("the point of sale reviews all declarations; the order can be created once the point of sale approves the declaration") is shown, and if rejected nothing appears. If it is approved and has **at least one `PÉRDIDA` card**, the **"Autenticación notarial"** ("Notarial authentication") block appears: while `notarized_received_at` is NULL it says "Pendiente" ("Pending") (download the PDF, hand it to the customer and mark when it returns authenticated), with the "Descargar PDF para autenticación" ("Download PDF for authentication") button and the "Marcar autenticación recibida" ("Mark authentication received") button (`POST .../notarized`), and **instead of "Crear pedido"** the note "Falta la autenticación notarial…" ("Notarial authentication missing…") is shown; once received it shows the date and who recorded it, with "Deshacer" ("Undo") (`POST .../notarized/undo`, hidden if there is already an order) and the "Crear pedido" button comes back. `DETERIORO`-only declarations are never blocked and, if approved, show an optional "Descargar PDF" ("Download PDF") button (`#optional-pdf`). If it already has `production_order_id` the badge is **"Atendida"** with the link to the order (`/records/<id>`, with its order number) instead of the button. The «Declaración» block shows «Tratamiento de datos: Autorizado el <fecha>» ("Data processing: Authorized on <date>") and «Información comercial: Sí / No» ("Commercial information: Yes / No") (or «No registrada» ("Not recorded") on declarations prior to migration 0013). Unknown id redirects to the list | `declarations_repository.get_declaration`, `orders_repository.order_detail`, `declarations_repository.list_declaration_cards`, `orders_repository.last_fabrication_date`, `orders_repository.find_orders_for_plate`, `customers_repository.get_ownership_card*`, `customers_repository.get_customer*` | `declaration_detail.html` | `@permission_required("declarations.review")` |
| GET | `/declaraciones/<id>/file/<kind>` | `app/declarations/routes.py` | Authenticated download (`kind` = `signature` (the declarant's single signature, which covers all cards), `notarized_pdf`, `id_front` or `id_back` (photos of the declarant's ID card; the type comes from the stored extension); each card's photos are served at `GET /declaraciones/<id>/cards/<card_id>/photo/<front|back|used_plates>` (`used_plates` = the photo of the card's used plate(s)), with the same headers and 404 if the card does not belong to that declaration). `GET /declaraciones/<id>/photos.zip` (`@permission_required("declarations.review")`) downloads all the declaration's photos in a ZIP (`cedula-frente/atras`, `tarjeta-N-PLACA-frente/atras`, `tarjeta-N-PLACA-placas-usadas`; skips those no longer on disk; 404 if none remain), `attachment`, `no-store`; the detail shows the «Descargar todas las fotos (ZIP)» ("Download all photos (ZIP)") button when there are photos, via `resolve_upload_path`; `inline`, `nosniff`, `no-store`; 404 if the type, the path or the file do not exist. A file name in the URL is never accepted | `declarations_repository.get_declaration` | (file) | `@permission_required("declarations.review")` |
| POST | `/declaraciones/<id>/approve` | `app/declarations/routes.py` | Approves the **whole** declaration (all or nothing; the "Aprobar declaración" ("Approve declaration") button always appears on pending ones, with or without alerts). Fields: `note` (optional) and a checkbox `reassign_<declaration card id>` for each card with the `card_other_owner` alert (the checkbox only appears on those cards and is sent with the `form="approve-form"` attribute), which are passed as `reassign_card_ids`. A `ValueError` (which names the card: "tarjeta 2 (placa DEF456)" ("card 2 (plate DEF456)")) re-renders the detail with the message (400), keeps the ticked checkboxes and changes nothing | `declarations.approve_declaration` | (redirect) | `@permission_required("declarations.review")` (seeded for admin and `point_of_sale`; `reviewed_by` = the session user; `production` gets 403) |
| POST | `/declaraciones/<id>/reject` | `app/declarations/routes.py` | Rejects the whole declaration without creating anything; the note (`note`) is mandatory | `declarations.reject_declaration` | (redirect) | `@permission_required("declarations.review")` |
| GET | `/declaraciones/<id>/pdf` | `app/declarations/routes.py` | PDF of the declaration to hand to the customer (printed). With any `PÉRDIDA` card it is the one the customer has authenticated at a notary; for `DETERIORO` it is an additional **optional download** (the detail shows a "Descargar PDF" button and does not require authentication). Available for any **approved** declaration; pending or rejected → 404 with a Spanish message. Reads the declarant's signature with `resolve_upload_path` (no signature or missing file → `signature_png=None`) and calls `pdf.build_declaration_pdf(declaration, cards, signature_png, issued_at)`. Response `attachment` `declaracion-<id>.pdf`, `application/pdf`, `nosniff`, `no-store` | `pdf.build_declaration_pdf`, `declarations_repository.list_declaration_cards` | (file) | `@permission_required("declarations.review")` |
| POST | `/declaraciones/<id>/notarized` | `app/declarations/routes.py` | Marks that the customer returned the declaration authenticated (`declarations_repository.set_declaration_notarized_received` with the session's `user_id`). Idempotent (marking twice keeps the first mark). Unknown id → list; declaration not approved or without a `PÉRDIDA` card → detail with error (400), no changes | `declarations_repository.set_declaration_notarized_received` | (redirect) | `@permission_required("declarations.review")` |
| POST | `/declaraciones/<id>/notarized/undo` | `app/declarations/routes.py` | Undoes the previous mark (back to NULL). Rejected (400) if the declaration was already attended by an order | `declarations_repository.set_declaration_notarized_received` | (redirect) | `@permission_required("declarations.review")` |
| GET | `/records` | `records.py` | Records: recent ones, or search by plate/order | `orders_repository.recent_orders`, `search_plates_by_number`, `search_orders_by_number` | `records.html` | `@permission_required("records.view")` |
| GET | `/records/<id>` | `records.py` | Order detail (view or edit depending on role); preserves `?q=` for the back link | `orders_repository.order_detail` | `record_detail.html` | `@permission_required("records.view")` |
| POST | `/records/<id>/save` | `records.py` | Reads the form into a `service.OrderEdit` and saves it through `service.update_order`, the same flow as `PUT /api/orders/{order_id}`: header + plates edit (insert/update/delete) in one transaction; re-resolves `customer_id` from `requested_by` (never rewrites attributes of an existing customer, B5). Any refusal, a plate id of another order included, saves nothing and re-renders the page with `Error: <message>` and 400; an unknown order redirects to `/records` | `service.update_order` | `record_detail.html` / redirect | `@permission_required("orders.capture")` |
| POST | `/records/search-pdf` | `records.py` | Uploads an order (PDF or `.xlsx`) and checks its plates against the DB (**read-only**) | `pedido_upload.read_uploaded_pedido`, `drafts.lookup_plates` (shared with `POST /api/plate-lookups`) | `records.html` | `@permission_required("records.view")` |
| POST | `/records/delete` | `records.py` | Deletes a whole order and its plates through `service.delete_order`, like `DELETE /api/orders/{order_id}`. An order delivered with a signature re-renders with «Este pedido ya se entregó con firma; no se puede eliminar.» and 400; an unknown order redirects like a deleted one | `service.delete_order` | (redirect) | `@permission_required("records.delete")` |

`/ingest/pdf` (POST), `GET /ingest?declaration_id=N` and `/records/search-pdf`
**never write to the DB** — explicitly documented as read-only/preview
in their docstrings. The draft and the lookup they show are built in
`app/orders/drafts.py`; the routes only turn a draft into the form's fields
(`_form_from_draft`). The messages and notices they share with the API use tú.

A plate replaced from a declaration does end up with `is_possible_duplicate`
(the exemption only lifts the pre-save block; `process_rows` still flags
every plate that already existed), so it appears in `/review` and in the summary
("Posibles duplicados" ("Possible duplicates")) for staff to confirm it.

## Roles and permissions (`app/shared/auth.py`)

- **Permission catalog**: `app/auth/permissions.py::PERMISSIONS` — every
  action that can be granted to a role, with an English code
  (`orders.capture`, `records.view`, ...) and a Spanish label. The
  permissions of each role live in the `role_permissions` table (see
  [`DATABASE.md`](DATABASE.md)).
- **Several roles per user**: each user's roles live in the `user_roles`
  table (migration `0018`), and a user can have several. Their
  permissions are the **union** of the permissions of all their roles; if
  any of them is `admin`, they have all permissions. All of the user's
  roles count in every session.
- **Seeded roles**: `admin`, `point_of_sale` (PTO.V), `production` —
  values in English on purpose: the role name is never shown to the user,
  it is only compared for permissions, so it is not Spanish business data
  (see `CLAUDE.md`). Up to `app/migrations/0004_translate_role_values_to_english.sql`
  the real values were `produccion`/`punto_venta`. The seeding of
  `role_permissions` reproduces the previous access (the permissions of
  `point_of_sale` and `production` can be changed later in
  `/users/roles`; the ones below are the seeded ones):
  - `admin` **always has all permissions**, whatever
    `role_permissions` stores for it (`effective_permissions`), so no
    admin can end up locked out.
  - `point_of_sale`: `orders.capture` (`/ingest`, `/ingest/pdf`,
    `/records/<id>/save`), `cash_summary.view` (`/cash-summary`, `/api/cash-summary`),
    `declarations.review` (`/declaraciones`), `records.view` and the
    production codes.
  - `production`: `records.view` (read-only) and the production
    codes.
- **Check on every request**: `current_user()` decodes the `access_token`
  cookie (the JWT of `app/shared/tokens.py`) once per request, caches its
  claims (`user_id`, `username`, `perms`) in `flask.g` and returns them, or
  `None` for a missing, invalid or expired token. The permissions come from
  the token claims, computed at login and at every refresh: **no database
  read**.
  - `@permission_required("<code>")` protects each route; if the token's
    permissions don't hold the code → 403. Each route asks for a single code,
    and **no route that writes accepts `records.view`**. The wrapper exposes
    its codes as `required_permissions`.
  - Without a valid token: an `/api` request gets the JSON 401; a genuine
    but **expired** token redirects (302) to
    `/api/auth/refresh/continue?next=<path>`, which rotates the tokens and
    comes back; anything else (no cookie, a forged or malformed token)
    redirects to `/login?next=<path>`. `next` is the requested path for
    GET and HEAD and `/` for any other method, because the redirect turns
    into a GET and a POST-only URL would answer 405.
  - `@authenticated` does the same checks without asking for a permission; only
    `/` uses it.
  - `has_permission(code)` returns `True` only if the token's permissions
    hold the code; without a valid token it returns `False` (never fails).
    Templates use it as `can('...')`.
  - **Behavior change**: a deactivated user, a role change or a role's new
    permissions take effect **within 5 minutes** (the access token's
    lifetime), at the next refresh, instead of on the next request. A role
    change, a deactivation or a password reset in `/users` also revokes
    the user's refresh tokens, so that refresh sends them to `/login`.
  - Arriving from an external link (for example WhatsApp) keeps a
    signed-in user signed in: the token cookies are `SameSite=Lax`, so the
    browser sends them on a top-level GET navigation from another site (an
    expired access token goes through `/api/auth/refresh/continue` as
    usual). It never sends them on a cross-site POST, `fetch` or iframe.
- **Login** — `/login` is not a Flask route: it is the Next.js screen
  (`frontend/src/app/(auth)/login/`, `frontend/src/features/auth/`) that
  `plates-proxy` routes to `plates-front` (`deploy/nginx/routes/login.conf`;
  `/` is routed to Next too, by `shell.conf`, so Flask's `index` is no longer
  reached through the proxy).
  It signs in through `POST /api/auth/login`, then makes a full navigation
  to the safe `next` or to `/`, the home dashboard (*Inicio*); a user already signed in (`/api/auth/me`) is sent there
  at once. Flask alone answers 404 to `/login`. The redirects to it are the
  plain path `/login?next=...` built by `login_url()` in
  `app/shared/auth.py`. `app/auth/login.py` holds the sign-in code that the
  Jinja `/logout` and the JSON `/api/auth/*` share: `authenticate`
  queries `users` (via `app/auth/repository/users.py`) on every login;
  `sign_in` also computes the effective permissions and issues a refresh
  token; `refresh` and `sign_out` rotate and revoke one; and
  `set_token_cookies`/`clear_token_cookies` set and clear the two cookies.
  Jinja
  `POST /logout` clears the access cookie and the session and ends at
  `GET /api/auth/logout/continue`, which revokes the refresh token (the
  browser only sends the refresh cookie to `/api/auth`). The two
  `continue` endpoints exist only while Jinja pages do (phase 6 of
  [`MIGRATION_PLAN.md`](MIGRATION_PLAN.md) removes them). The user id
  in the access token → `production_orders.created_by`. `AUTH_USERS`/
  `AUTH_ROLES` and the `load_users()`/`load_roles()` functions that parse
  them **are kept** in `login.py`, but only as the code that did the
  historical backfill (`app.schema_migrate`) — live login does not touch
  them.
- **The Flask session only holds the CSRF token** (Flask-WTF); it stores no
  user. An old session cookie that still carries `user`, `user_id` or
  `role` signs nobody in: without an access token the page redirects to
  `/login`, and the stale session is cleared.
- **Token freshness on pages that post**: `_nav.html` exposes the seconds
  left on the access token (`data-token-seconds`, from
  `current_user().expires_at`) and defines `window.platesEnsureFreshToken()`:
  with fewer than 30 seconds left it calls `POST /api/auth/refresh`
  (`X-Requested-With: XMLHttpRequest`, `credentials: "same-origin"`) and,
  on 200, resets the deadline to 300 seconds; it always resolves. A
  `submit` listener on the document waits for it before sending any
  `form[method=post]` of the page (except the logout form), and the XHR of
  `ingest_pdf.html` awaits it before sending, so a form filled in over more
  than 5 minutes is not lost. If the refresh fails the submission goes ahead
  and the server's redirect to `/login` applies.
- **User administration**: administrators (permission
  `users.manage`) create users, assign them roles, activate or
  deactivate them and change their password in `/users` (the Next.js screen,
  `docs/FRONTEND.md`, "Users (`/users`)"). The rules live in
  `app/auth/service.py`: nobody can deactivate their own user or remove
  their own administrator role, at least one active administrator must always
  remain, the username cannot be changed after
  creation, and a user is never deleted: it is deactivated. Every creation, change
  and password change leaves a line in the log (who, to whom, roles),
  never the password or its hash.
- **Roles and permissions (creating a role)**: in Usuarios → Roles y permisos →
  Nuevo rol (Users → Roles and permissions → New role), an administrator types the role name (it cannot repeat
  another role's name even if case or accents differ) and ticks at least one
  permission; then assigns it in each user's panel (`/users?user=<id>`),
  where the role shows up right away. The internal role name
  (`custom_` + 8 hexadecimal characters) is generated by the app and never shown.
  Administrador cannot be edited (it always has all permissions); the
  names of the system roles (Administrador, Punto de venta,
  Producción) do not change, but the permissions of Punto de venta and Producción
  do. Only custom roles that have no users
  (active or not) can be deleted. The rules live in `app/auth/service.py`
  (`validate_role`, `validate_role_delete`), each change applies within
  5 minutes, at the next refresh of the users with the role, and creating, editing or deleting
  a role leaves a line in the log (who and the internal role name).
- **Navigation**: `app/web/navigation.py::NAV_ITEMS` is the ordered list of
  tabs (endpoint, label, permission, active endpoints). The `app.py` context
  processor exposes `nav_items` (only those the user can
  open) and `can`; `_nav.html` iterates over them. Later tasks add
  their tabs to that list.
- `landing_url()`: the first entry of `NAV_ITEMS` the user can open. Behind
  the proxy a login without `?next=` lands on Next's *Inicio*, so this is the
  first screen after it (`LANDING_ORDER` in
  `frontend/src/features/shell/nav.ts`, the same order) and where Flask's own
  `/` redirects when it runs without the proxy. If they have none, that
  `/` responds **403** with `no_permissions.html` ("Tu usuario no tiene
  permisos asignados. Pide a un administrador que te asigne un rol." ("Your user has no permissions assigned. Ask an administrator to assign you a role."), with
  the Salir ("Log out") button), with no redirect loop.
- Session signed with `SECRET_KEY` (mandatory, no default), cookie
  `HTTPONLY` + `SAMESITE=Lax` + `SECURE` conditioned on `COOKIE_SECURE`,
  lasting the browser session; it only carries the CSRF token.
- CSRF protection across the whole app (Flask-WTF `CSRFProtect`): every POST carries
  the session token; without it the response is 400 with `csrf_error.html`. See
  "CSRF protection".
- Every 404 (an unknown URL or an `abort(404)`) answers `not_found.html` with
  status 404 and `Cache-Control: no-store`. Under `/api/` it answers the
  JSON error `not_found` instead (see "JSON API (`/api`)").
- Anti open-redirect guard on the login's `?next=`: only relative paths of the
  same origin.

## CSRF protection

`app/web/csrf.py` creates Flask-WTF's `CSRFProtect` and `app.py` activates it
with `csrf.init_app(app)` for the **whole app**: any POST, PUT, PATCH or
DELETE without a valid token is rejected with **400** before the
route runs, so nothing changes.

- Every new form with `method="post"` starts with:

  ```html
  <input type="hidden" name="csrf_token" value="{{ csrf_token() }}">
  ```

- Every JS request that changes data sends the token in the
  `X-CSRFToken` header (like the XHR in `ingest_pdf.html`, which reads it from the
  form's hidden input).
- A missing or invalid token shows `csrf_error.html` with status 400:
  "La sesión expiró, recarga la página e intenta de nuevo." ("The session expired, reload the page and try again.") and a link to
  `/declaracion` (if the submission came from there) or to `/`. It is a standalone page,
  with no `_nav.html` and no database queries, with `Cache-Control: no-store`.
- `/declaracion` is exempt from the automatic check and calls
  `csrf.protect()` by hand, right after raising its body limit to
  40 MB: the automatic check reads the form before the route, with the
  global 12 MB limit, and would reject valid declarations between 12 and 40 MB.
  Its `form_token`, Turnstile, per-IP limit and the friendly 413 stay the same.
- `WTF_CSRF_TIME_LIMIT=None`: the token has no expiry of its own, it lasts
  as long as the session, which is the browser session for staff and
  anonymous visitors alike.
- `/logout` is POST only: no route changes data with a GET.
- The JSON API blueprint (`app/auth/api.py`) is exempt from the token
  (`csrf.exempt(auth_api_bp)` in `app.py`): every POST, PUT, PATCH or DELETE
  under `/api/` must send `X-Requested-With: XMLHttpRequest` instead, which a
  cross-site form cannot set (see "JSON API (`/api`)"). The Jinja routes keep
  the token.
- Tests: the `client` fixture in `tests/web/conftest.py` (and `_fresh_client`
  in `tests/web/test_users.py`) turns CSRF off (`WTF_CSRF_ENABLED=False`) only
  for those tests and restores the value at the end;
  `tests/web/test_csrf.py` tests it turned on, including a walk through
  `app/web/templates/*.html` that requires `csrf_token()` in every POST form.

## JSON API (`/api`)

The JSON API lives under `/api`. Its shared plumbing is `app/shared/api.py`
(`init_api(app)`, called from `app.py`); the auth endpoints are the
`auth_api` blueprint in `app/auth/api.py`, a flask-openapi3 `APIBlueprint`
registered with `app.register_api`, with their Pydantic models in
`app/auth/schemas.py`. The four JSON endpoints are in the OpenAPI contract
(see "API"); the two Jinja-only `/continue` endpoints are registered with
`doc_ui=False` and stay out of it. It uses the JWT access tokens of
`app/shared/tokens.py` and the refresh tokens of `app/auth/refresh_tokens.py`
(see [`MIGRATION_PLAN.md`](MIGRATION_PLAN.md), "Decisions"). It never touches
the Flask session. The Jinja pages share the same cookies: the Next.js
`/login` screen sets them through this endpoint, and every page reads the
access token (see "Roles and permissions"). The customers endpoints
(`app/customers/api.py`) follow the same plumbing; they are listed under
"API", "Domain API pattern".

| Method | Path | Body | Answers |
|---|---|---|---|
| POST | `/api/auth/login` | `{"username": str, "password": str}` (the username is stripped) | **200** `{"user": {"id", "username", "roles"}, "permissions": [...]}` (effective permissions, sorted) and sets both cookies; **400** `invalid_body` (not a JSON object, or a missing or non-string field); **401** `invalid_credentials` "Usuario o contraseña incorrectos.", the same bytes for an unknown user, a wrong password and an inactive user, with no cookie. Logs `login: user=... roles=...` |
| POST | `/api/auth/refresh` | — (reads the `refresh_token` cookie) | **200** with the login body, built from the user's **current** roles and permissions, and both cookies reissued (the refresh token is rotated); **401** `not_authenticated` and both cookies cleared for a missing cookie, an unknown, expired or reused token (reuse revokes the whole family) or a user who no longer exists or is inactive (all their refresh tokens are revoked) |
| POST | `/api/auth/logout` | — | **204**, empty body: revokes the `refresh_token` cookie's token if there is one (an unknown one is a no-op) and clears both cookies. Needs no access token |
| GET | `/api/auth/me` | — (reads the `access_token` cookie) | **200** `{"user": {"id", "username"}, "permissions": [...]}` from the token's claims, with no database read (so no roles: the token carries none); **401** `not_authenticated` for a missing, invalid or expired token |
| GET | `/api/auth/refresh/continue?next=<path>` | — (reads the `refresh_token` cookie) | Jinja only. **302** to `next` (or to `/` when `next` fails `is_safe_next`) with both cookies reissued; without a refresh cookie, or when the refresh fails, **302** to `/login?next=<next>` (the `next` only when it is safe) with both cookies cleared. Never redirects off-site |
| GET | `/api/auth/logout/continue` | — (reads the `refresh_token` cookie) | Jinja only. **302** to `/login`: revokes the refresh cookie's token if there is one and clears both cookies |

Every `/api/auth` response carries `Cache-Control: no-store`.

**Cookies** (set by login and refresh; cleared by setting them to expire
right away with the same name, path and attributes):

| Cookie | Value | Attributes |
|---|---|---|
| `access_token` | the JWT (`issue_access_token`, claims `sub`, `username`, `perms`, `iat`, `exp`); the JWT itself expires after `ACCESS_TOKEN_LIFETIME` (5 minutes, its `exp`) | `HttpOnly`, `SameSite=Lax`, `Max-Age=2592000` (`REFRESH_TOKEN_LIFETIME`, so a page still receives an expired token and can tell a refresh may work), `Path=/` |
| `refresh_token` | the raw opaque refresh token (only its hash is stored) | `HttpOnly`, `SameSite=Lax`, `Max-Age=2592000` (`REFRESH_TOKEN_LIFETIME`), `Path=/api/auth` (logout must receive it to revoke it) |

Both carry `Secure` when `COOKIE_SECURE` is on, the same flag as the session
cookie (`app.py` reads it once into `app.config["COOKIE_SECURE"]`).

**Errors.** Every error under `/api/` answers JSON, never HTML or the
`abort()` description: `{"error": {"code": "...", "message": "..."}}`, with a
fixed English `code`, a Spanish `message` and `Cache-Control: no-store`
(`error_response` and the `ErrorDetail`/`ErrorResponse` models). The HTTP
codes map to `bad_request` (400), `not_authenticated` (401), `forbidden`
(403), `not_found` (404), `method_not_allowed` (405, with `Allow`),
`conflict` (409), `payload_too_large` (413, a body over `MAX_CONTENT_LENGTH`,
12 MB; `POST /api/public/declarations` answers it with its own message and cap),
`rate_limited` (429; only `POST /api/public/declarations` answers it, with its
own message) and
`internal_error` (500, registered on `InternalServerError`, so Flask's
exception logging and Sentry still see the error). The endpoints add
`invalid_body`, `invalid_credentials`, `missing_requested_with`,
`invalid_filter` (an unknown list filter), `invalid_fields` (400 with a
`fields` object, see "Domain API pattern"), `customer_name_exists` (409),
`unavailable` (503), `invalid_form_token` and
`turnstile_failed` (400) of the public declaration form, and
the users API's 409s: `username_exists`, `cannot_deactivate_self`,
`cannot_remove_own_admin` and `last_active_admin`. Outside
`/api/` every error keeps its usual response (the 404 page, the CSRF page,
Werkzeug's defaults).

**`X-Requested-With`.** Every POST, PUT, PATCH or DELETE under `/api/`
(login, refresh and logout included) without `X-Requested-With:
XMLHttpRequest` answers **403** `missing_requested_with` before the view
runs. A cross-site form can't set that header, so together with
`SameSite=Lax` (no cookie on a cross-site POST) it replaces the Flask-WTF
token, from which the API blueprint is exempt (see "CSRF protection"). GET
is not checked. With `Lax`, a cross-site link does carry the cookies to the
two Jinja-only GET endpoints: `/api/auth/refresh/continue` only rotates the
tokens and redirects on-site, and `/api/auth/logout/continue` can sign the
user out (nothing worse), the accepted cost of staying signed in from
external links.

**Revocation.** In the users API (`app/auth/users_api.py`, behind `/users`), changing a
user's set of roles, deactivating them or resetting their password revokes
all their refresh tokens in the same transaction as the change, so their next
`/api/auth/refresh` answers 401; their access token lasts at most 5 more
minutes. Saving the form unchanged, or reactivating a user, revokes nothing.
In the roles API (`app/auth/roles_api.py`), `PATCH /api/roles/{name}` that
changes a role's set of permissions revokes the refresh tokens of every user
holding that role, active or not, in the same transaction; a PATCH that only
changes the label, or changes nothing, revokes nothing. The users API (`app/auth/users_api.py`)
revokes the same way: `PATCH /api/users/{user_id}` when the set of roles
changes or the user is deactivated, and `PUT /api/users/{user_id}/password`
always; a PATCH that leaves both unchanged revokes nothing.

Tests: `tests/api/` (its `client` fixture keeps CSRF on, to prove the
exemption).

## API

`app` (`app/web/app.py`) is a flask-openapi3 `OpenAPI` app titled "plates
API". Every JSON endpoint lives on an `APIBlueprint`, so its path, Pydantic
models and responses end up in the contract `openapi.json` at the repo root.
The Jinja blueprints stay plain Flask blueprints and `/` and `/healthz` are
registered with `doc_ui=False`, so neither they nor `/static` are in the
contract. flask-openapi3's default `422` validation response is removed
from the contract, since no view uses its request validation and the app
never answers 422.

**Conventions** (from [`MIGRATION_PLAN.md`](MIGRATION_PLAN.md), "API design
(resources)"):

- Domain layout `app/<domain>/{routes.py, schemas.py, service.py,
  repository.py}`. Routes stay thin: read the input, call the service, return
  a schema. A domain never queries another domain's tables; it calls that
  domain's `service`. Dependencies point one way.
- Request and response models are Pydantic models in the domain's
  `schemas.py`, declared on the `APIBlueprint` route (`responses={...}`,
  the request body), so they appear in the contract.
- Lists return `{"items": [...]}` and take filters as query parameters.
- Status codes: `200` read/update, `201` create (with the resource), `204`
  delete, `400` invalid body, `401` missing or expired token, `403`
  missing permission (or missing `X-Requested-With`), `404`, `409`
  conflict, `429` rate limited.
- Errors: `{"error": {"code": "<english_identifier>", "message": "<Spanish
  text for staff>"}}` (`ErrorResponse` in `app/shared/api.py`, the schema
  every documented error response references). Messages follow the UX copy
  rules: tú, never voseo; say what happened and what to do.
- Every POST, PUT, PATCH or DELETE under `/api` must send
  `X-Requested-With: XMLHttpRequest`; the shared check answers `403`
  `missing_requested_with` without it (see "JSON API").
- Permissions are checked from the access token with
  `@permission_required(code)` from `app/shared/auth.py`, with no database
  read.
- API tests use the Flask test client in `tests/api/` and cover every
  endpoint: success, validation errors, `401` without a token, `403` without
  the permission, `404`.

**Regenerating the contract.** After changing an endpoint or one of its
models, run `python -m app.openapi_export` (it writes `openapi.json`: sorted
keys, 2-space indent, LF endings, one trailing newline) and commit the file.
It needs no database and no real secrets. `python -m app.openapi_export
--check` writes nothing and exits 1 when the committed file is stale or
missing; `tests/api/test_openapi.py` runs that check, so the factory gate and
CI fail on a stale contract. `.gitattributes` keeps `openapi.json` LF on
every checkout so the byte comparison holds on Windows. Generating the
front-end client from it (`cd frontend && npm run gen:api`) joins this step
with the front-end task.

### Domain API pattern

Each domain's JSON API follows the customers API (the phase-4 pilot); copy it
for the next domain.

- **Files.** `app/<domain>/api.py` holds the `APIBlueprint`
  (`APIBlueprint("customers_api", __name__, url_prefix="/api/customers",
  abp_tags=[Tag(name="customers")])`), `schemas.py` its Pydantic request,
  response, query and path models, and `service.py` the business rules, shared
  with the domain's Jinja routes while they exist, so both answer the same way
  (`app/customers/service.py` is the one home of the customer edit rules:
  `PATCH /api/customers/<id>` calls `update_customer`, and /ingest's
  customer fieldset uses `apply_type_rules`). The routes stay thin: read the input, call the
  service, turn its exceptions into error responses, return a schema.
- **Registration** in `app/web/app.py`: `csrf.exempt(customers_api_bp)` and
  `app.register_api(customers_api_bp)`, next to `auth_api`.
- **Permissions.** `@permission_required` under the route decorator. Reads
  accept every permission whose screens need the data
  (`"customers.manage", "orders.capture"`: the point of sale reads customers
  to pick one); writes take the domain's manage permission only.
- **Query and path parameters** are models (`CustomerQuery`,
  `CustomerPath`) taken as the view's `query`/`path` arguments, so
  flask-openapi3 documents them; keep their fields plain optional strings
  and ints, so its validation (a 422) can never fire.
- **Bodies** are declared for the contract only
  (`bp.components_schemas[...]` plus `openapi_extensions={"requestBody":
  ...}`) and validated by hand with a strict model (`ConfigDict(strict=True,
  extra="forbid")`): a body that is not a JSON object, has a wrong type or an
  unknown key answers **400** `invalid_body`. A partial update reads
  `model_dump(exclude_unset=True)`: an omitted key keeps the stored value.
- **Field errors.** The service raises one exception carrying a Spanish
  message per bad field; the route answers `field_error_response(fields)`
  from `app/shared/api.py`: **400** `{"error": {"code": "invalid_fields",
  "message": "Revisa los campos marcados e intenta de nuevo.", "fields":
  {"<field>": "<message>"}}}`, documented as `FieldErrorResponse` (its
  `fields` is optional, so the same status also covers `invalid_body`).
  Every other error is `ErrorResponse`, so the auth contract is unchanged.
- **Caching.** An `after_request` on the blueprint sets
  `Cache-Control: no-store` on every response.
- **Contract.** Every route lists its success model and each error status in
  `responses={...}`; then regenerate `openapi.json` (`python -m
  app.openapi_export`) and the client (`cd frontend && npm run gen:api`), and
  add the operations to `EXPECTED_OPERATIONS` in
  `tests/api/test_openapi.py`.
- **Tests.** `tests/api/test_<domain>_api.py` (database tests) covers, per
  endpoint, success, `401` without a token, `403` for a user without the
  permission (and the read-only role on the writes), `404`, each validation
  error, `403` `missing_requested_with` on writes and `no-store`; service
  rules that need no database get unit tests in `tests/core/`.

**Customers endpoints** (`app/customers/api.py`). Reads need
`customers.manage` or `orders.capture`; PATCH needs `customers.manage`.
Every answer carries `Cache-Control: no-store`; every endpoint also answers
**401** `not_authenticated` without a valid access token and **403**
`forbidden` without the permission.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/customers?q=&type=` | — | **200** `{"items": [{"id", "name", "type", "document_type", "document_number", "phone", "email", "municipality"}]}`, every customer ordered by name whose name or document number contains `q` (case- and accent-insensitive; blank: all) and whose type is `type` (any spelling of a `CUSTOMER_TYPES` value; blank: all); **400** `invalid_filter` for an unknown `type` |
| GET | `/api/customers/{customer_id}` | — | **200** the 11 `customers` columns; **404** `not_found` |
| PATCH | `/api/customers/{customer_id}` | any of `name`, `type`, `document_type`, `document_number`, `document_relation`, `phone`, `email`, `address`, `neighborhood`, `municipality`: a string or `null` | **200** the stored customer: omitted keys keep their value, `null` or blank clears, strings are stripped, the vocabularies are canonicalized, the type rules clear the fields that don't apply (`document_relation` only for `CLIENTE`, the address fields only for `GESTOR`/`CLIENTE`) and the name is canonicalized (`normalize_requested_by`); **400** `invalid_body` (not a JSON object, a non-string value, an unknown key); **400** `invalid_fields` with `fields` (blank name, a vocabulary value not in its list, a `document_number` with no `document_type` on the merged customer: `document_type` "Elige el tipo de documento para este número."; a type with no number is fine; every bad field at once); **403** `missing_requested_with`; **404** `not_found`; **409** `customer_name_exists` "Ya existe otro cliente con el nombre '<canonical>'." |
| GET | `/api/customers/{customer_id}/ownership-cards` | — | **200** `{"items": [{"id", "transit_license", "plate_number", "engine_number", "chassis_number", "vehicle_type", "registered_in", "vehicle_brand"}]}`, the customer's cards ordered by id, whatever the customer's type (`{"items": []}` without cards); **404** `not_found` for an unknown customer |

**Cash summary endpoints** (`app/cash_summary/api.py`, rules in
`app/cash_summary/service.py`, the same ones as the old Jinja `/cuadre`; the
Next.js `/cash-summary` screen reads them). Both need
`cash_summary.view`. Every answer carries `Cache-Control: no-store`; both
also answer **401** `not_authenticated` without a valid access token and
**403** `forbidden` without the permission. `from` and `to` are inclusive
`YYYY-MM-DD` order dates; a blank or missing one is today in Colombia.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/cash-summary?from=&to=` | — | **200** `{"from", "to", "total", "totals_by_payment_method": [{"payment_method", "total"}], "days": [{"order_date", "subtotal", "rows": [{"payment_method", "plate_count", "quantity", "total"}]}], "missing_price": {"plate_count", "orders": [{"id", "order_number"}]}}`: the days by `order_date` and their rows by payment method, a NULL one as `SIN FORMA DE PAGO`; `totals_by_payment_method` sums each method over the range, ordered by name; voided and annulled plates count nowhere; a plate with no `unit_price` adds 0 to every total and is counted in `missing_price.plate_count`, its order listed once in `missing_price.orders` (first appearance order). Every money value is whole pesos, rounded half up from its own exact `Decimal`; **400** `invalid_filter` for a `from` or `to` that is not a valid `YYYY-MM-DD` date ("La fecha inicial no es válida. Usa el formato AAAA-MM-DD." / "La fecha final no es válida. ...") or a `from` after `to` ("La fecha inicial no puede ser posterior a la final. Cambia una de las dos e intenta de nuevo.") |
| GET | `/api/cash-summary/pdf?from=&to=` | — | **200** the cash summary PDF of the range (the same file the old `/cuadre/pdf` served; nginx redirects that URL here) (`application/pdf`, attachment `cuadre_<from>_<to>.pdf`, `X-Content-Type-Options: nosniff`); **400** `invalid_filter` as above, before any PDF work |

**Dashboard endpoint** (`app/dashboard/api.py`, rules in
`app/dashboard/service.py`, which only calls the other domains' services; the
Next.js *Inicio* reads it). Any signed-in user may call it (`@authenticated`):
a block or KPI the user may not see is neither computed nor a key of the
answer, and a user with none gets `{}`. It carries `Cache-Control: no-store`
and answers **401** `not_authenticated` without a valid access token. "Today"
is the Colombia day, taken once per request.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/dashboard` | — | **200** `{"kpis": {"orders_today": {"count", "difference"}, "plates_to_deliver": {"plates", "orders"}, "overdue_deliveries": {"count"}, "cash_today": {"total", "orders"}}, "production": {"pending", "in_progress", "ready", "delivered_today"}, "plates_by_day": [{"date", "count"}], "attention": [{"kind", "count", "href", "category", "available"}], "blanks": [{"category", "available", "threshold"}], "activity": [{"actor", "text", "at", "href"}]}` |

- `kpis`: `orders_today` and `plates_to_deliver` need `records.view` or
  `production.view`, `overdue_deliveries` needs `production.view` and
  `cash_today` `cash_summary.view`; its `total` is the one of
  `GET /api/cash-summary` for today, and `orders` those with a plate neither
  voided nor annulled, priced or not. Fully voided orders count nowhere, like
  on the board.
- `production` (`production.view`): the board's counts, with the orders
  delivered today in `delivered_today`.
- `plates_by_day` (`records.view`): the last 14 Colombia days, oldest first,
  zeros included, by the plates' `created_at` and adding up `quantity`.
- `attention`: `overdue_deliveries` (`production.view`),
  `declarations_to_review` (`declarations.review`), `possible_duplicates`
  (`duplicates.review`) and one `low_blanks` per category under its
  threshold (`inventory.manage`), with `category` and `available` instead of
  `count`. An item is there only when there is something to attend to; a
  client skips a `kind` it doesn't know.
- `blanks` (`inventory.manage`): `available` can be negative; `threshold` is
  `LOW_STOCK_THRESHOLDS` in `app/inventory/service.py`.
- `activity`: the 10 newest of the orders created (`records.view`), the
  production steps (`production.view`), the declarations received
  (`declarations.review`) and the price changes (`pricing.manage`). `actor` is
  the username or `null`; `text` is Spanish and continues it. `at` is ISO 8601
  with its UTC offset.

**Pricing endpoints** (`app/pricing/api.py`, rules in `app/pricing/service.py`).
GET needs `pricing.manage` or `orders.capture` (the point of sale suggests
the price of each plate); PUT needs `pricing.manage`. Every answer carries
`Cache-Control: no-store`; every endpoint also answers **401**
`not_authenticated` without a valid access token and **403** `forbidden`
without the permission.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/plate-type-prices` | — | **200** `{"items": [{"plate_type", "unit_price", "updated_at", "updated_by"}]}`, one item per `PLATE_TYPES` value in that order; `unit_price` is whole pesos (the stored `NUMERIC(12,2)` rounded half up); a type with no price ("sin tarifa") has all three fields `null`, never 0 |
| PUT | `/api/plate-type-prices/{plate_type}` | `{"unit_price": <int>}`, whole pesos | **200** the stored item, `updated_at` moved to now and `updated_by` the signed-in user; **400** `invalid_body` (not a JSON object, or a key other than `unit_price`); **400** `invalid_fields` with `fields.unit_price`: "El precio no puede estar vacío." (missing, `null` or blank), "'<value>' no es un precio válido." (anything but a JSON integer, a numeric string included), "El precio tiene que ser mayor que cero." (<= 0) or "El precio es demasiado alto." (above 9 999 999 999, what the column holds); **403** `missing_requested_with`; **404** `not_found` for a type outside `PLATE_TYPES` |

There is no way to clear a price back to "sin tarifa" through the API.

**Inventory endpoints** (`app/inventory/api.py`, rules in
`app/inventory/service.py`). Both need `inventory.manage`. Every answer
carries `Cache-Control: no-store`; both also answer **401**
`not_authenticated` without a valid access token and **403** `forbidden`
without the permission.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/inventory` | — | **200** `{"items": [{"category", "prepared", "consumed", "available", "wasted"}], "ornamental_count", "categories", "recent_blank_preparations": [{"id", "prep_date", "category", "quantity", "prepared_by", "created_at"}]}`: `items` is `inventory_view` as is (one item per material, ordered by category; `available` can be negative), `ornamental_count` the live ORNAMENTAL plates made, `categories` the `INVENTORY_CATEGORIES` an Alistamiento may take, and `recent_blank_preparations` the 20 newest Alistamientos, `created_at DESC, id DESC`, those of /ingest's ALISTAMIENTO lines included |
| POST | `/api/blank-preparations` | `{"category", "quantity", "prep_date"?, "prepared_by"?}` | **201** the stored Alistamiento (the `recent_blank_preparations` item), after `recalc_inventory` in the same transaction; **400** `invalid_body` (not a JSON object, a key outside those four, or a `prepared_by` that is neither a string nor `null`); **400** `invalid_fields` with every bad field at once: `category` "Elige la categoría." (missing or blank) or "Elige una categoría de la lista." (anything but an exact `INVENTORY_CATEGORIES` value); `quantity` "Escribe la cantidad." (missing or `null`), "La cantidad tiene que ser un número entero." (anything but a JSON integer, a bool or a numeric string included), "La cantidad tiene que ser mayor que cero." (below 1) or "La cantidad es demasiado alta." (above 100 000); `prep_date` "Escribe una fecha válida." (anything but `null`, blank or a real `YYYY-MM-DD` date; `null` and blank store NULL); `prepared_by` "El nombre es demasiado largo." (above 100 characters once stripped; blank stores NULL); **403** `missing_requested_with` |

There is no way to edit or delete an Alistamiento through the API.

**Production endpoints** (`app/production/api.py`, rules in
`app/production/service.py`; the Next.js `/production` board is built on
them). Reads need `production.view`; the POST needs `production.manage` or
`production.deliver`, and then `may_advance` / `may_undo` decide from the
posted `expected_status` whether this user may make that step (see
`PRODUCTION.md`, "Who can do each step"; the board mirrors the rule to hide
the steps a user can't make). Every answer carries `Cache-Control: no-store`; every endpoint also
answers **401** `not_authenticated` without a valid access token and **403**
`forbidden` without the permission. No answer carries prices, payment,
receipt, the declarant's signature or the notarized PDF. Delivering
(`ready → delivered`) needs the recipient's signature, so it only goes
through the multipart `/delivery` endpoint; undoing a delivery voids its
`order_deliveries` row (see [`DATABASE.md`](DATABASE.md)).

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/production-orders?status=&customer=&delivery_from=&delivery_to=&q=&delivered_since=` | — | **200** `{"items": [{"id", "order_number", "customer", "plates": [{"plate_number", "plate_type"}], "delivery_date", "has_declaration", "status", "status_changed_at"}]}`, at most 200, fully voided orders left out; `customer` is `requested_by`, `plates` the non-voided plates by id. Every filter is optional (blank: absent): `status` one status or several separated by commas (`pending,ready`); `customer` a case-insensitive part of `requested_by`; `delivery_from` / `delivery_to` inclusive `YYYY-MM-DD` bounds on `delivery_date` (with either one, orders without a delivery date are left out); `q` part of the order number or of a plate (`abc 123` finds `ABC123`); `delivered_since` a `YYYY-MM-DD` Colombia day: a `delivered` order is listed only when `status_changed_at` is at or after 00:00 of that day (default: today in Colombia), other statuses are never affected. Oldest first (`order_date`, `id`) when `status` holds only active statuses, newest first otherwise; **400** `invalid_filter` for an unknown status or an invalid date |
| GET | `/api/production-orders/{order_id}` | — | **200** `{"id", "order_number", "order_date", "customer", "delivery_date", "client_order_number", "tracking_number", "notes", "received_by", "status", "status_changed_at", "plates": [{"id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand", "is_voided", "is_plate_annulled", "is_batch_replacement", "material"}], "events": [{"type", "from_status", "to_status", "username", "created_at"}], "declaration_ids", "declarations", "delivery"}`: every plate by id (voided ones included; `material` is its inventory category, `inventory_category(plate_type)`, `null` for an ornamental plate), the status history oldest first (`type` `advance` or `undo`), the ids of the linked declarations, ascending, and `declarations`, the same declarations by id, each `{"id", "status", "declarant_name", "declarant_document_type", "declarant_document_number", "declarant_phone", "has_id_front", "has_id_back", "cards": [{"id", "plate_number", "vehicle_type", "reason", "is_loss", "plate_quantity", "transit_license", "engine_number", "chassis_number", "registered_in", "vehicle_brand", "has_front", "has_back", "has_used_plates"}]}` (the declarant as submitted; cards in their declared order; `is_loss` for the `PÉRDIDA` reason; the `has_*` flags say which photos the "Declaration file endpoints" serve; no stored file name, signature, notarized PDF, review data, IP or owner data; `status` only lets the panel offer the PDF to a reviewer); `received_by` is the name typed at the point of sale for who will pick the order up (nullable, read-only); `delivery` is `null` unless the order is `delivered`, then `{"legacy", "received_by_name", "received_by_document", "delivered_at", "delivered_by", "has_signature"}`: the active signed delivery (`legacy: false`, `delivered_by` the username, `has_signature: true`), or `legacy: true` with every other field `null` and `has_signature: false` when it was delivered without a signature; a fully voided order still answers; **404** `not_found` |
| POST | `/api/production-orders/{order_id}/events` | `{"type": "advance" \| "undo", "expected_status"}` | **200** the order as the GET detail answers it, with the new status and the new event last; **400** `invalid_body` (not a JSON object, a missing or wrong-typed key, an unknown key, a `type` other than the two); **403** `missing_requested_with`; **404** `not_found`; **403** `forbidden` when this user may not make that step from `expected_status` (nothing written); **409** `status_changed` `{"error": {"code", "message", "current_status"}}` (`StatusConflictResponse`) when the service refuses the step (stale `expected_status`, advancing `delivered`, undoing `pending`, an unknown status), with its Spanish message and the order's status now; nothing written; **409** `signature_required` (same `StatusConflictResponse`, message «Para entregar el pedido se necesita la firma de quien recibe.») for `advance` with `expected_status: "ready"`, checked after the step permission: deliver through `/delivery`; nothing written. An `undo` from `delivered` also voids the active delivery row (the file is kept) |
| POST | `/api/production-orders/{order_id}/delivery` | `multipart/form-data`: `received_by_name` (required, trimmed, at most 120 characters), `received_by_document` (optional, trimmed, blank = `null`, at most 30), `signature` (a PNG file, required), `expected_status` (required) | **201** the order as the GET detail answers it, `delivered` with the `ready → delivered` event last and its `delivery` block; **400** `invalid_fields` (`FieldErrorResponse`) with one Spanish message per bad field (the text fields first; the signature is checked, and only then stored, once they pass: missing or empty, over 200 KB, not an 8-bit non-interlaced PNG up to 2000×2000, or blank: every pixel transparent or the same colour); **403** `missing_requested_with`; **403** `forbidden` without `production.manage` / `production.deliver`; **404** `not_found`; **409** `status_changed` (`StatusConflictResponse`) when the order is not `ready`, `expected_status` is stale, or it already has an active delivery: nothing committed and the stored file removed. The delivery row and the event commit in one transaction |
| GET | `/api/production-orders/{order_id}/delivery/signature` | — | Needs `production.view` or `records.view`. **200** the active delivery's PNG (`image/png`, inline, `X-Content-Type-Options: nosniff`); **404** `not_found` for an unknown order, an order without an active delivery (voided signatures have no download), or a file gone from disk |

The checks of `/events` run in this order: `X-Requested-With`, the token,
the permission, the body, the order, the step permission, the
`signature_required` check, the service. Those of `/delivery`:
`X-Requested-With`, the token, the permission (`may_advance` from `ready`),
the order, the fields, then the service.

**Declaration review endpoints** (`app/declarations/api.py`, models in
`app/declarations/schemas.py`). The data and actions of the staff
`/declaraciones` screens: the same rules as the Jinja pages, shared in
`app/declarations/service.py` (`approve_declaration`, `reject_declaration`,
`set_notarized`, `flag_details`, `summarize_cards`). Every endpoint needs
`declarations.review` (`production.view` alone gets **403** `forbidden`),
answers **401** `not_authenticated` without a valid access token, and
carries `Cache-Control: no-store`; the PATCH answers **403**
`missing_requested_with` without the header. A refused change (the
service's `ValueError`) answers **409** with the service's Spanish message
unchanged and writes nothing. Dates are ISO 8601.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/declarations?stage=&reason=&q=` | — | **200** `{"items": [{"id", "stage", "status", "acting_as", "created_at", "declarant": {"name", "document_type", "document_number"}, "review_flags", "cards": {"card_count", "plate_total", "plates", "reasons": [{"reason", "count"}], "has_loss", "flagged_numbers"}, "attended_order": {"id", "order_number", "production_status"} \| null}], "counts": {"to_review", "awaiting_notarization", "ready", "attended", "rejected", "all"}}`, pending first and then newest first. `stage` one of `to_review` (default), `awaiting_notarization`, `ready`, `attended`, `rejected`, `all`; `reason` `all` (default), `loss` or `deterioration` (also `perdida` / `deterioro`): a declaration matches when any card has it; `q` part of the declarant's, a card's or a linked customer's name, document, plate or transit licence. `plates` holds every plate in card order, `reasons` the cards per reason with PÉRDIDA first, `flagged_numbers` the 1-based numbers of the flagged cards. `counts` ignore `q` and `reason`; **400** `invalid_filter` for an unknown `stage` or `reason` |
| GET | `/api/declarations/{declaration_id}` | — | **200** `{"id", "status", "stage", "acting_as", "created_at", "review_flags", "accepted_data_policy_at", "accepts_marketing", "declarant", "gestor", "review_note", "reviewed_at", "reviewed_by", "cards", "files", "pdf_url", "photos_zip_url", "plate_total", "notarization", "attended_order"}`: `declarant` the declared person (`name`, `document_type`, `document_number`, `address`, `neighborhood`, `municipality`, `phone`, `email`); `gestor` `{"id", "name"}` of the linked customer or `null`; `reviewed_by` a username; each card `{"id", "number", "reason", "plate_quantity", "plate_number", "transit_license", "engine_number", "chassis_number", "vehicle_type", "registered_in", "vehicle_brand", "owner_relation", "owner", "review_flags", "flag_details": [{"flag", "title", "lines"}], "plates_lost", "can_reassign", "customer", "ownership_card", "photos": {"front", "back", "used_plates"}}` (`flag_details` only while `pending_review`, else `[]`); `files` `{"signature", "notarized_pdf", "id_front", "id_back"}`; every file and photo is the URL of its download endpoint below when the file is stored, else `null`; `pdf_url` only when approved; `photos_zip_url` only when a cédula or card photo is stored; `notarization` `{"needed", "received", "received_at", "received_by"}` (`needed`: approved with a PÉRDIDA card); **404** `not_found` |
| PATCH | `/api/declarations/{declaration_id}` | exactly one of `{"status": "approved", "note"?: str \| null, "reassign_card_ids"?: [int]}`, `{"status": "rejected", "note": str}`, `{"notarized": bool}` | **200** the declaration as the GET detail answers it. Approve creates or links the customers and ownership cards (`reassign_card_ids` are card ids of this declaration whose ownership card moves from another customer; a blank note is `null`); reject needs a note; `notarized` marks (`true`, a second mark keeps the first stamp) or undoes (`false`) the notarized copy. **400** `invalid_body` (not a JSON object, a wrong type, an unknown key, both `status` and `notarized` or neither, a `status` other than the two, `note` or `reassign_card_ids` with `notarized`, `reassign_card_ids` with `rejected`); **400** `invalid_fields` (`FieldErrorResponse`) with `fields.note` for a missing or blank rejection note; **404** `not_found`; **409** `review_conflict` when the approval or rejection is refused (not pending, a card of another customer without reassignment, a type conflict, a reassign id of another declaration, ...); **409** `notarization_conflict` when the declaration is not approved with a PÉRDIDA card, or for an undo once an order attended it |

**Orders endpoints** (`app/orders/api.py`, models in `app/orders/schemas.py`,
rules in `app/orders/service.py`). Reads need `records.view`; creating an
order needs `orders.capture`;
the list also accepts `orders.capture`, but a user without `records.view`
gets **403** `forbidden` unless `plate_number` or `order_number` is
non-blank (the point of sale's exact lookups). Every answer, errors and the
workbook included, carries `Cache-Control: no-store`; every endpoint also
answers **401** `not_authenticated` without a valid access token and **403**
`forbidden` without the permission. Money is whole pesos (rounded half up).
An order's `total` is `SUM(unit_price * quantity)` over its plates that are
neither `is_voided` nor `is_plate_annulled`, an unpriced plate left out (the
cash summary rule), 0 when nothing counts; `plate_count` is the sum of every
plate's `quantity` (the /records "Placas" column). Production and
declarations data come through those domains' services.

The list and the export take the same filters, every one optional (blank:
absent) and combined with AND:

| Parameter | Filter |
|---|---|
| `from`, `to` | inclusive `YYYY-MM-DD` bounds on `order_date` |
| `customer` | a case-insensitive part of `requested_by` |
| `payment_method` | any spelling of a payment method (`credito` finds `CRÉDITO`), matched exactly once canonicalized |
| `production_status` | one of `pending`, `in_progress`, `ready`, `delivered` |
| `q` | like /records: part of the order number, or part of a plate's `plate_number` or `plate_to` (`abc 1` finds `ABC123`) |
| `plate_number` | exact: the order holds a non-voided plate with that number (cleaned: `abc 123` is `ABC123`), `find_orders_for_plate`'s rule |
| `order_number` | exact (stripped): `100` does not find `1001` |
| `limit` | list only: 1 to 500, default 50 |

A bad filter answers **400** `invalid_filter` with its message: a bad date
«La fecha del filtro no es válida. Usa el formato AAAA-MM-DD.», `from` after
`to` «La fecha inicial no puede ser posterior a la fecha final.», an unknown
payment method «La forma de pago del filtro no es válida. Elige una de la
lista.», an unknown status «El estado del filtro no es válido. Elige uno de la
lista.», a bad `limit` «El límite tiene que ser un número entre 1 y 500.».

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/orders?from=&to=&customer=&payment_method=&production_status=&q=&plate_number=&order_number=&limit=` | — | **200** `{"items": [{"id", "order_number", "order_date", "customer", "cities", "plate_count", "total", "payment_method", "production_status", "is_possible_duplicate", "matched_plates"}]}`, newest first (`order_date`, `created_at`, `id`, as /records); `customer` is `requested_by`, `cities` the distinct cities of its plates, `is_possible_duplicate` true when any plate is flagged; with `plate_number`, `matched_plates` lists the plates the lookup matched, each `{"id", "plate_number", "plate_type", "quantity", "city"}`, otherwise `[]`; **400** `invalid_filter` |
| GET | `/api/orders/{order_id}` | — | **200** `{"id", "order_number", "order_date", "requested_by", "receipt_type", "receipt_number", "payment_method", "tracking_number", "client_order_number", "delivery_date", "payment_date", "dispatched_by", "received_by", "notes", "is_voided", "customer", "plates", "plate_count", "total", "production_status", "events", "delivery", "declarations"}`: the point-of-sale header; `is_voided` true when any plate is voided; `customer` `null` without `customer_id`, otherwise `{"id", "name", "type", "document_type", "document_number", "document_relation", "phone", "email", "address", "neighborhood", "municipality"}`; every plate by id, voided ones included, `{"id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand", "unit_price", "is_voided", "is_plate_annulled", "is_batch_replacement", "is_possible_duplicate", "ownership_card_id", "card_transit_license"}` (`unit_price` whole pesos or `null`); `events` and `delivery` as `GET /api/production-orders/{order_id}` answers them; `declarations` the linked ones by id, `[{"id", "status"}]`. Needs `records.view`; **404** `not_found` |
| POST | `/api/orders` | `{"order_date", "order_number", "requested_by", "receipt_type"?, "receipt_number"?, "payment_method"?, "tracking_number"?, "client_order_number"?, "delivery_date"?, "payment_date"?, "dispatched_by"?, "received_by"?, "notes"?, "customer": {"type"?, "document_type"?, "document_number"?, "document_relation"?, "phone"?, "email"?, "address"?, "neighborhood"?, "municipality"?}, "lines": [{"line_type", "plate_type"?, "plate_number"?, "plate_to"?, "quantity"?, "city"?, "reason"?, "vehicle_brand"?, "unit_price"?}], "declaration_id"?, "confirm_order_duplicate"?, "confirm_duplicate"?, "replace"?}` (`OrderCreate`; dates `YYYY-MM-DD`, `unit_price` whole pesos, `line_type` one of `placa`, `rango`, `reposicion`, `anulada_orden`, `muestra`, `placa_anulada`) | Needs `orders.capture` and `X-Requested-With`. Saves the order through `service.create_order`, the same flow, checks and order of checks as `POST /ingest` (a line with a blank `plate_type` is skipped; the first failing check answers), and commits. **201** the created order exactly as `GET /api/orders/{order_id}` answers it. **400** `invalid_body` (not a JSON object or not matching the schema); **400** `invalid_fields` (`FieldErrorResponse`) with the first failing check: `fields.declaration_id` «La declaración indicada no existe.», `customer.document_type` and `customer.document_number` together, `order_date`, `requested_by`, `payment_method` «Elige una forma de pago.», `lines.<i>.<field>` for a line (`i` the 0-based position in `lines`; `city`, `plate_number`, `plate_to`), `lines` «Agrega al menos una placa.»; **409** `order_number_exists` (`OrderNumberExistsResponse`, `error.orders: [{"id", "order_number", "order_date", "customer"}]`) unless `confirm_order_duplicate`; **409** `duplicate_plates` (`DuplicatePlatesResponse`, `error.plates: [{"plate_number", "orders"}]`, `orders` empty for a plate only repeated in the body) unless `confirm_duplicate`, the declaration's own plates exempt; **409** `declaration_unusable` for a pending, rejected, already attended or not yet notarized declaration; **409** `order_delivered` when `replace` would delete an order delivered with a signature. `replace` replaces every order with that number, with no collision or duplicate check. With `declaration_id` the declaration is linked to the id of the created order in the same transaction. Logs `order created: user=<username> order_number=<n> plates=<lines>` (or `order replaced: ...`), like `POST /ingest` |
| PUT | `/api/orders/{order_id}` | `{"order_date", "order_number", "requested_by", "is_voided", "receipt_type"?, "receipt_number"?, "payment_method"?, "tracking_number"?, "client_order_number"?, "delivery_date"?, "payment_date"?, "dispatched_by"?, "received_by"?, "notes"?, "lines": [{"id"?, "plate_type"?, "plate_number"?, "plate_to"?, "quantity"?, "city"?, "reason"?, "vehicle_brand"?, "unit_price"?, "is_plate_annulled"?}]}` (`OrderUpdate`; an optional header field left out is cleared; a line without `id` is a new plate) | Needs `orders.capture` and `X-Requested-With`. Saves the whole order through `service.update_order`, the same flow as `POST /records/<id>/save`, and commits. **200** the saved order exactly as `GET /api/orders/{order_id}` answers it. A plate missing from `lines` is deleted (`[]` keeps the order with no plates); `is_voided` applies to every plate; `requested_by` may point the order to another customer but never changes a customer's data; `unit_price` is ignored for an existing plate (it keeps its price, or takes the current tariff when its type changes) and a new plate without one takes the current tariff; a new plate that already exists is flagged, never blocked. **400** `invalid_body` (not a JSON object or not matching the schema); **400** `invalid_fields` (`FieldErrorResponse`) with the first failing check and nothing saved: `requested_by`, `order_date`, then per line (`i` the 0-based position in `lines`) `lines.<i>.id` «Esta placa no pertenece a esta orden. Recarga la página e intenta de nuevo.» or «Esta placa está repetida. Recarga la página e intenta de nuevo.», `lines.<i>.plate_type` «Elige el tipo de placa.» (blank on a line with `id`; a new line with a blank type is skipped), `lines.<i>.plate_number`, `lines.<i>.plate_to`; **404** `not_found`. Logs `record saved: user=<username> order_id=<id> order_number=<n>`, like `POST /records/<id>/save` |
| DELETE | `/api/orders/{order_id}` | — | Needs `records.delete` and `X-Requested-With`. Deletes the order through `service.delete_order`, the same flow as `POST /records/delete`, and recalculates the inventory. **204** empty: its plates and production history are deleted, a linked declaration is kept and unlinked. **404** `not_found`; **409** `order_delivered` «Este pedido ya se entregó con firma; no se puede eliminar.» for an order with a signed delivery, active or voided |
| GET | `/api/orders/export.xlsx?from=&to=&customer=&payment_method=&production_status=&q=&plate_number=&order_number=` | — | Needs `records.view` (`orders.capture` alone gets **403**, even with a lookup). **200** every matching order (no limit; `limit` is ignored), `attachment` `pedidos_<from>_<to>.xlsx` (a missing `from` is `inicio`, a missing `to` today in Colombia), `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`: one sheet, a header row `Fecha`, `Orden`, `Cliente`, `Ciudad`, `Placas`, `Total`, `Forma de pago`, `Estado de producción`, `Posible duplicado`, then one row per order in list order: the date as a date, the cities joined with `, `, plates and total as numbers, a blank payment method when there is none, the status's Spanish label, `Sí`/`No`; every text cell is written as a literal string, so a value starting with `=` is never a formula; **400** `invalid_filter` |
| GET | `/api/orders/cities` | — | Needs `orders.capture`. **200** `{"items": ["CALI", ...]}`: the distinct cities of the saved plates, most used first, the suggestions of the point of sale's *Ciudad* (`orders_repository.distinct_cities`) |

`/export.xlsx` and `/cities` never reach the detail: `{order_id}` only takes an integer.

**Order draft and plate lookup endpoints** (`app/orders/drafts_api.py`,
models in `app/orders/schemas.py`, logic in `app/orders/drafts.py`, shared
with `/ingest/pdf`, `GET /ingest?declaration_id=` and `/records/search-pdf`).
Both only read: nothing is written to the database and the file is not
stored. Both need `X-Requested-With`, answer **401** `not_authenticated`
without a valid access token and **403** `forbidden` without their
permission, and carry `Cache-Control: no-store`. The uploaded pedido is the
multipart part `file`, a PDF or an Excel (`.xlsx`) recognised by its content
(the name and declared type are ignored). A missing, empty, unsupported,
corrupt or non-pedido file answers **400** `invalid_file` with the parser's
Spanish message; an unexpected parser failure is logged and answers the same
code with «No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx).». A
body over 12 MB answers **413** `payload_too_large`.

| Method | Path | Body | Answers |
|---|---|---|---|
| POST | `/api/order-drafts` | multipart `file`, or JSON `{"declaration_id": int}` | Needs `orders.capture`. **200** `{"header", "customer", "lines", "notices", "existing_orders", "declaration_id", "exempt_plates"}`, every key always present: `header` the order-level fields of `POST /api/orders`, `customer` and each of `lines` the fields of its `customer` and `lines` (dates `YYYY-MM-DD`, `quantity` an integer, `unit_price` whole pesos), `null` for what is unknown; once the nulls are filled in, `{...header, customer, lines, declaration_id}` is a `POST /api/orders` body. `notices` say in Spanish what to complete. From a file: `unit_price` is always `null`, `existing_orders` are the orders with exactly that number (`[{"id", "order_number", "order_date", "customer"}]`, `[]` when it could not be read), `declaration_id` is `null` and `exempt_plates` is `[]`. From a declaration: one line per card with the current tariff when its type has one, `existing_orders` is `[]` and `exempt_plates` are its cleaned plates, which `POST /api/orders` does not count as duplicates. **400** `invalid_body` (any other body, or a `declaration_id` that is missing or not an integer); **404** `not_found` for an unknown declaration; **409** `declaration_unusable` (`DeclarationUnusableResponse`) for a pending, rejected, already attended or not yet notarized one, with `error.attended_order` `{"id", "order_number"}` when attended, otherwise `null` |
| POST | `/api/plate-lookups` | multipart `file` | Needs `records.view`. **200** `{"items": [{"plate_number", "orders": [{"id", "order_number", "order_date", "customer", "production_status"}]}]}`: one item per distinct real plate (`is_real_plate`), cleaned, in document order, with both ends of a range; `orders` are those holding it on a plate that is not voided (`find_orders_for_plate`'s rule), each once, `[]` when none. The header may be unreadable; a pedido with no real plate gives `"items": []`. A request that is not multipart has no file: **400** `invalid_file` |

**Plates endpoints** (`app/orders/plates_api.py`, models in
`app/orders/schemas.py`, rules in `app/orders/service.py`): the duplicates
review as JSON, over the same service functions as `/review`. Every endpoint
needs `duplicates.review`, answers **401** `not_authenticated` without a
valid access token and **403** `forbidden` without the permission, and
carries `Cache-Control: no-store`; the PATCH and DELETE also need
`X-Requested-With` (**403** `missing_requested_with`) and work on any
plate, flagged or not. Prices are never in the answer.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/plates?possible_duplicate=true` | — | **200** `{"items": [{"id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand", "is_voided", "is_plate_annulled", "is_batch_replacement", "is_possible_duplicate", "order": {"id", "order_number", "order_date", "customer", "production_status"}, "collisions"}]}`: every flagged plate, voided ones included, by plate number, order date and id. `collisions` are the other plates with exactly the same `plate_number` that are not voided, flagged or not, in the same order or another, by order date and id, each with the same fields and its own `order` (`[]` when there is none or the plate has no number). **400** `invalid_filter` when `possible_duplicate` is anything but `true`: there is no general plate list |
| PATCH | `/api/plates/{plate_id}` | exactly one of an edit, `{"plate_type"?: str, "plate_number"?: str \| null, "quantity"?: int, "is_voided"?: bool}` with at least one field (`PlateEdit`), or a review mark, `{"is_possible_duplicate": bool}` (`PlateReviewMark`) | **200** the plate as a GET item. **Edit** (`service.edit_plate`): an omitted field keeps its value; the flag is always cleared, the price is retaken from the current tariff only when the type changes, the ownership card link is recomputed and the inventory recalculated. The type is matched ignoring case and accents; a null or blank `plate_number` clears it, a new one is cleaned (`abc 123` is `ABC123`) and must fit the type the plate ends with, and the stored one sent again is never checked. **Review mark** (`service.mark_plate`): `false` takes the plate out of the queue, `true` puts it back; nothing else changes. **400** `invalid_body` (not a JSON object, empty, an unknown key, `is_possible_duplicate` with any other key, a flag that is not a boolean, a `plate_type` or `plate_number` that is neither text nor null); **400** `invalid_fields` (`FieldErrorResponse`) with every bad field: `plate_type` (blank or unknown), `quantity` (not a JSON integer from 0 to 100,000), `plate_number`; **404** `not_found` |
| DELETE | `/api/plates/{plate_id}` | — | Deletes the plate (`service.delete_plate`) and recalculates the inventory; when exactly one other flagged plate with its number remains, that one's flag is cleared. **204** empty; **404** `not_found` |

**Declaration file endpoints** (`app/declarations/api.py`, path models in
`app/declarations/schemas.py`). The downloads of a declaration, answered
like the Jinja `/declaraciones/<id>/...` downloads: both share
`FILE_KINDS`, `CARD_PHOTO_SIDES`, `build_photos_zip` and `build_pdf` in
`app/declarations/service.py` (the production board's photo routes use the
same constants). Every endpoint needs `declarations.review` or
`production.view`; then `service.may_download` decides:
`declarations.review` opens everything, while `production.view` alone opens
only `files/id_front`, `files/id_back` and the card photos, and only of a
declaration with `production_order_id` set. Anything else answers the same
**404** `not_found` as an unknown declaration, so production staff can't tell
which declarations exist. Every endpoint also answers **401**
`not_authenticated` without a valid access token and **403** `forbidden`
with neither permission. Every answer carries `Cache-Control: no-store`; the
files also `X-Content-Type-Options: nosniff`. All four are `GET`, so a plain
link works (no `X-Requested-With`).

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/declarations/{declaration_id}/files/{kind}` | — | **200** the stored file, `inline`: `signature` (`image/png`), `notarized_pdf` (`application/pdf`), `id_front` / `id_back` (the cédula photos, typed by the stored extension); **404** `not_found` for an unknown declaration or kind, no stored file, or a file gone from disk |
| GET | `/api/declarations/{declaration_id}/cards/{card_id}/photos/{side}` | — | **200** the card photo, `inline`, typed by the stored extension: `front`, `back` or `used_plates`; **404** `not_found` for an unknown side, a card of another declaration, no stored file, or a file gone from disk |
| GET | `/api/declarations/{declaration_id}/pdf` | — | **200** the generated sworn declaration, `attachment` `declaracion-<id>.pdf`, `application/pdf`; **404** `pdf_not_available` "El PDF solo está disponible para declaraciones aprobadas." for a declaration that is not approved; **404** `not_found` for an unknown one |
| GET | `/api/declarations/{declaration_id}/photos.zip` | — | **200** every photo of the declaration, `attachment` `declaracion-<id>-fotos.zip`, `application/zip`, the same entries as the Jinja ZIP (`cedula-frente`, `cedula-atras`, `tarjeta-N-PLACA-frente|atras|placas-usadas`, each with its file's extension; files gone from disk skipped); **404** `not_found` when no photo is left |

**Public declaration endpoints** (`app/declarations/public_api.py`, models in
`app/declarations/schemas.py`): the `/declaracion` form as JSON, with **no
login**. Both routes run the same pipeline, `app/declarations/submission.py`,
so the protections, rules, limits and messages are one copy. Every answer,
errors included, carries `Cache-Control: no-store`, `X-Content-Type-Options:
nosniff`, `Referrer-Policy: same-origin` and `X-Frame-Options: DENY`. Both
answer **503** `unavailable` "El formulario no está disponible por ahora.
Acércate al mostrador de INGSE." exactly when `/declaracion` shows
`declaration_unavailable.html`.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/public/declaration-form` | — | **200** `{"form_token", "turnstile_site_key", "document_types", "reasons", "vehicle_types", "max_plates_by_type", "max_cards", "data_policy": {"title", "paragraph_1", "paragraph_2_parts"}, "marketing": {"statement", "choice_yes", "choice_no"}}`: a fresh form token, the Turnstile site key (`null` when not set: draw no widget), the options (`vehicle_types` without `ORNAMENTAL`) and the legal text of `app/declarations/service.py` |
| POST | `/api/public/declarations` | `multipart/form-data` with the fields and files of `POST /declaracion` (see "Public declaration form"), without `csrf_token`; up to 40 MB | **201** `{"received": true}`, the same for a declaration with or without alerts and for a honeypot hit (which stores nothing): it never carries an id, status or alert. Refusals, in the order of the checks: **403** `missing_requested_with`; **503** `unavailable`; **413** `payload_too_large`; **400** `invalid_form_token` (missing, invalid, sent too fast or expired: ask for a new form token); **400** `turnstile_failed` (reset the widget); **429** `rate_limited` (20 submissions from the IP in the last hour); **400** `invalid_fields`; **500** `internal_error` when saving fails. A refusal leaves no row and no file |

The keys of `fields` are the names the form posts: `acting_as`,
`declarant_<field>`, `declarant_id_front`, `declarant_id_back`, `signature`,
`accept_terms`, `accept_data_policy`, `marketing_consent` and, for a card,
`card_<i>_<field>` with the index `<i>` the browser sent, while its message
counts the cards from 1 ("Tarjeta 2: ..."). `cards` is the general key, for
no cards or more than `MAX_CARDS`. Too many cards, no cards and a `GESTOR`
(`acting_as`) are each answered alone; otherwise every bad field comes at once,
each with its first message, an upload error before a validation one.

**Users endpoints** (`app/auth/users_api.py`, rules and messages in
`app/auth/service.py`; the Next.js `/users` screen is built on them). Every endpoint needs
`users.manage`. Every answer carries `Cache-Control: no-store`; every
endpoint also answers **401** `not_authenticated` without a valid access
token and **403** `forbidden` without the permission, and the writes answer
**403** `missing_requested_with` without the header. A user is
`{"id", "username", "roles", "active", "created_at"}`: `roles` are the
internal role names, sorted; no answer ever carries the password hash.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/users` | — | **200** `{"items": [user]}`: every user, active or not, by id |
| POST | `/api/users` | `{"username", "password", "password_confirm", "roles"}` | **201** the created user (active; the username is stripped; `roles` assigned by the signed-in user); **400** `invalid_body` (not a JSON object, a missing key, a wrong type, an unknown key); **400** `invalid_fields` with the first failing rule only: `username` "El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo.", `roles` "Elige al menos un rol." or "Elige un rol válido.", `password` "La contraseña debe tener al menos 10 caracteres.", `password_confirm` "Las contraseñas no coinciden."; **409** `username_exists` "Ese usuario ya existe." |
| GET | `/api/users/{user_id}` | — | **200** the user; **404** `not_found` |
| PATCH | `/api/users/{user_id}` | `{"roles"?, "active"?}` | **200** the stored user: an omitted key keeps its value, `{}` changes nothing; revokes the user's refresh tokens when the set of roles changes or the user is deactivated (see "Revocation"); **400** `invalid_body` (not a JSON object, an unknown key, a wrong type, an explicit `null`); **400** `invalid_fields` with `fields.roles` "Elige al menos un rol." or "Elige un rol válido."; **404** `not_found`; **409** `cannot_deactivate_self` "No puedes desactivar tu propio usuario.", `cannot_remove_own_admin` "No puedes quitarte el rol de administrador." or `last_active_admin` "Debe quedar al menos un administrador activo." |
| PUT | `/api/users/{user_id}/password` | `{"password", "password_confirm"}` | **204** empty, the password replaced and the user's refresh tokens revoked; **400** `invalid_body`; **400** `invalid_fields` with `fields.password` or `fields.password_confirm` (the messages above); **404** `not_found` |

There is no way to delete a user, rename one or change one's own password
through the API.

**Roles endpoints** (`app/auth/roles_api.py`): the roles and the permission
catalog. The `/users` screen reads the list for its role checkboxes, its
role filter and its role labels; the roles screen (`/users/roles`) reads
and writes all of it. The rules and messages are `app/auth/service.py`'s;
an unknown permission code is refused, not dropped. Every endpoint
needs `users.manage`, answers **401** `not_authenticated` without a valid
access token and **403** `forbidden` without the permission; the writes
answer **403** `missing_requested_with` without `X-Requested-With`; every
answer carries `Cache-Control: no-store`. In the list a role is
`{"name", "label", "is_system", "user_count", "permission_count"}`: the
internal name (used as the value of a user's `roles`), the Spanish label to
show, whether it is a seeded system role, how many users hold it (active or
not) and how many permission codes it stores (for `admin`, the size of the
catalog). A role detail is
`{"name", "label", "is_system", "user_count", "permissions"}`: `user_count`
counts its users, active or not, and `permissions` its codes sorted
alphabetically (for `admin`, every catalog code, whatever
`role_permissions` stores). A body that is not a JSON object, misses a
required key, has a wrong type or an unknown key answers **400**
`invalid_body` "No pudimos leer los datos del rol. Recarga la página e
intenta de nuevo.". The body rules run in this order, first failure only: an
unknown permission code (**400** `invalid_fields`, `fields.permissions`
"Elige un permiso válido."), a blank label or one over 60 characters after
trimming (`fields.label` "Escribe el nombre del rol."), a label equal to
another role's ignoring case and accents (**409** `role_label_exists` "Ya
existe un rol con ese nombre."), no permission (`fields.permissions` "Marca
al menos un permiso."). Repeated codes are kept once.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/permissions` | — | **200** `{"items": [{"code", "label"}]}`: every permission in the catalog, in display order (`repository.list_permissions`) |
| GET | `/api/roles` | — | **200** `{"items": [role]}`: every role, system roles first, then by label (`repository.list_roles`) |
| POST | `/api/roles` | `{"label", "permissions"}` | **201** the new role detail: a custom role, its name `custom_` plus 8 hex digits, the label trimmed; **400** `invalid_body`; **400** `invalid_fields` with `fields.label` or `fields.permissions` (the messages above); **409** `role_label_exists` |
| GET | `/api/roles/{name}` | — | **200** the role detail; **404** `not_found` |
| PATCH | `/api/roles/{name}` | `{"label"?, "permissions"?}` | **200** the stored role detail: an omitted key keeps its value, `{}` changes nothing; revokes the holders' refresh tokens when the set of permissions changes (see "Revocation"); **400** `invalid_body` (also for an explicit `null`); **400** `invalid_fields` with `fields.label` "No se puede cambiar el nombre de un rol del sistema." (a system role other than `admin` sent with a label different from its stored one) or the messages above; **404** `not_found` (checked first); **409** `admin_role_read_only` "El rol de administrador siempre tiene todos los permisos y no se puede cambiar." (any PATCH on `admin`) or `role_label_exists` |
| DELETE | `/api/roles/{name}` | — | **204** empty, the role and its permission rows deleted; **404** `not_found`; **409** `system_role` "No se puede eliminar un rol del sistema." or `role_in_use` "No se puede eliminar un rol con usuarios asignados." (some user, active or not, holds it) |

The permission catalog itself can't be changed through the API: it is
`app/auth/permissions.py` plus migrations. A role's internal name never
changes.

**Swagger UI.** Off by default and in production: without `OPENAPI_DOCS=1`
no doc route is registered, so `/api/docs` (and everything under it) is the
`/api` JSON 404. To browse the API locally, start the app with
`OPENAPI_DOCS=1` and open `/api/docs`: it redirects to Swagger UI
(`/api/docs/swagger`), which reads the live spec at
`/api/docs/openapi.json` (the same contract as the committed file).

## Public routes

Only these routes respond without an access token: `/logout`, `/healthz`,
`/declaracion` (plus `/static`), its JSON API
(`/api/public/declaration-form` and `/api/public/declarations`), the JSON auth routes `/api/auth/login`,
`/api/auth/refresh` and `/api/auth/logout` (`/api/auth/me` answers 401
without an access token), and the Jinja-only `/api/auth/refresh/continue`
and `/api/auth/logout/continue` (without a refresh cookie they only clear
the cookies and redirect to `/login`). `tests/web/test_public_routes.py` walks
`app.url_map` and fails if any other route answers 200 to an
anonymous request; adding a public route requires editing its list on purpose.
The login page `/login` is public too, but it is the Next.js screen behind
the proxy, not a Flask route.

`/declaracion` and `/api/public` switch themselves off: without Turnstile keys
(nor `TURNSTILE_BYPASS`) they respond 503, so production exposes nothing until the owner configures
Cloudflare. `app.py` sets `MAX_CONTENT_LENGTH` to 12 MB for the whole app (the
PDFs of `/ingest/pdf` need it; the public form no longer uploads a PDF, only
the PNG signature in base64, about 270 KB); a larger body gets a friendly
413 on that route.

### Public declaration form

This form is **only for people who declare for themselves** ("1 to 1"
procedure): it is not for gestores. A separate public endpoint is planned for
gestores; the service (`app/declarations/service.py`), the database and the `/declaraciones`
review screen already support `acting_as = GESTOR`, but this
form does not offer it.

A declaration has **a single declarant** (the person who fills in the
form, owner or possessor) and **from 1 to `MAX_CARDS` (30) ownership
cards**, all belonging to the declarant. Only the declarant signs, once: the signature
covers all cards. Sections: 1 Calidad en la que actúa (PROPIETARIO /
POSEEDOR) (Capacity in which they act), 2 Datos del declarante (Declarant data), 3 Tarjetas de propiedad (Ownership cards), legal text
(4 to 6), 7 Autorización de tratamiento de datos personales (Authorization for personal data processing) and 8 Firma (Signature).

Section 7 shows the authorization text of Law 1581 of 2012
(title and two paragraphs, as worded by INGSE; no words are modified), with
the email `ovelez@ingse.co` and the policy
(`https://placasvehiculares.ingse.co/#placas`, opens in another tab) as
links. It asks for two things, both mandatory and **unticked** on load: the checkbox
`accept_data_policy` and the choice `marketing_consent` (`SI` / `NO`; either
one lets the form be submitted, but one must be chosen). The server repeats the
validation: `marketing_consent` with any other value counts as not
answered. Both are kept when returning with errors. The text lives in
constants of `app/declarations/service.py` (`DATA_POLICY_*`, `MARKETING_*`), which
both the form and the PDF read. The original document's
Nombre / C.C. / Empresa / Firma / Fecha block (Name / ID no. / Company / Signature / Date) is not repeated: the form
already asks for name, ID number and signature, and the date is kept in `accepted_data_policy_at`.

Each "Tarjeta de propiedad N" ("Ownership card N") block carries the card's data (plate,
transit license, engine, chassis, vehicle type, registered in, brand),
the **reason** (DETERIORO / PÉRDIDA) per card and the **number of plates**
(1 or 2). The plate type limits the quantity with
`normalize.max_plates_per_card`: cars (private and public) allow 1
or 2 (default 2) and the other types only 1. The type-to-maximum map travels to the
page as JSON in `data-max-by-type`. The **total of plates** is shown
summed and read-only; it is never typed or sent.

Cards carry no data from another owner: the declarant is the owner or
possessor of all of them. If someone sends `acting_as = GESTOR` by hand, the server
rejects it as a normal validation error (400, before saving
files): it redraws the form with "Este formulario es solo para
personas que declaran por sí mismas…" ("This form is only for people who declare for themselves…") and never calls `submit_declaration`. Any
`card_<i>_owner_*` fields that arrive are ignored. **The form has no
file field**: next to each card's reason there is a note ("Si
declaras pérdida, INGSE te entregará este documento en el mostrador para que lo
autentiques en una notaría." ("If you declare a loss, INGSE will hand you this document at the counter for you to have it authenticated at a notary.")) that is visible without JavaScript and that the script
hides while that card's reason is not PÉRDIDA. The success page
repeats the notice generically, without revealing status.

**What happens on submit:** all declarations arrive «Por revisar»
(`pending_review`), whether or not they have alerts. Submitting does not create customers or ownership
cards: the point of sale reviews the declaration in `/declaraciones` and, when
approving it, the customer and the cards are created. The sender always sees the same
page («Recibimos tu declaración», "We received your declaration"), with no status or alerts.

Per-IP limit: `MAX_SUBMISSIONS_PER_IP_PER_HOUR` = 20 (single constant in
`app/declarations/submission.py`), shared by `/declaracion` and
`POST /api/public/declarations`: both count the same stored declarations.

POST fields (`application/x-www-form-urlencoded`): `form_token`, `website` (honeypot),
`cf-turnstile-response`, `acting_as`, `declarant_<field>`, `signature` (PNG data
URL), `accept_terms`, `accept_data_policy`, `marketing_consent` and, for each card with index `i`:
`card_<i>_plate_number`, `_transit_license`, `_engine_number`,
`_chassis_number`, `_vehicle_type`, `_registered_in`, `_vehicle_brand`,
`_reason` and `_plate_quantity`. The person fields are `name`, `document_type`,
`document_number`, `address`, `neighborhood`, `municipality`, `phone`, `email`.

The indices are set by the browser and can end up **sparse** (0, 2, 5) when
cards are removed; the server reads those that arrive, in numeric order. A
submission with more than `MAX_CARDS` distinct indices is rejected (400, before building anything or saving files),
and so is one without any card. A non-numeric quantity
is converted to 0 so that validation rejects it. After a validation
error all the blocks are redrawn with what the person
typed (the signature is not returned: it must be signed again). Without
JavaScript the page still shows the first card, but adding or removing
cards and the per-type limits require JavaScript.

## Templates

There is no shared `base.html` — each page is an independent HTML
document that includes `_nav.html` and duplicates its own `<style>`.

| Template | What it renders |
|---|---|
| `_nav.html` | Shared nav: iterates over `nav_items` (the `NAV_ITEMS` entries the user can open, see `app/web/navigation.py`) and ends with the Salir (Log out) button, which also removes the Next point of sale's draft (`orders.draft` in `localStorage`, customer data) from the browser. |
| `no_permissions.html` | 403 page for `/` when the user's role has no permission at all: includes `_nav.html` (only Salir remains) and the text "Tu usuario no tiene permisos asignados. Pide a un administrador que te asigne un rol." |
| `declarations.html` | Declaration list: tabs by stage (Por revisar with counter / Falta autenticación / Lista para pedido / Atendidas / Rechazadas / Todas), search, reason filter (Todos / Pérdida / Deterioro), one row per declaration (declarant, cards, total plates, summary), ONE stage badge (`Por revisar`, `Falta autenticación`, `Lista para pedido`, `Atendida`, `Rechazada`) and the alert badges (`Placa reciente`, `Tarjeta de otro dueño`, `Datos no cuadran`, `Tipo de cliente`, `Documento distinto`); on narrow screens the table stacks into cards. |
| `declaration_detail.html` | Detail of a declaration: summary of the hold, declarant, files, one section per ownership card with its alerts, the "Crear pedido" / "Atendida" block (depending on the status and `production_order_id`; replaced by the note "Falta la autenticación notarial" while there are `PÉRDIDA` cards without authentication received), the thumbnails of the ID card and of each card's photos (declarations prior to the photos do not have them), the "Autenticación notarial" block (PDF, mark/undo), reason badges per card, and the approve (with the reassignment checkboxes) and reject forms. |
| `_orders_table.html` | Orders table reused by the "recent" view and by the order search results. |
| `csrf_error.html` | 400 page for a missing or invalid CSRF token (no nav, no login): "La sesión expiró, recarga la página e intenta de nuevo." and a link to `/declaracion` or to `/`. See "CSRF protection". |
| `not_found.html` | 404 page for unknown URLs and `abort(404)` (no nav, no login, no database): "La página que buscas no existe o ya no está disponible." and a "Volver al inicio" link to `/`, or to `/declaracion` for a visitor without a session under `/declaracion/...`. It never shows the URL or the `abort()` message. |
| `declaration.html` | Public declaration form, only for people who declare for themselves (no nav, no login): one declarant, 1 to 30 repeatable ownership cards (block cloned from a `<template>`) and a single signature. The field names are the contract with `app/declarations/public_routes.py` (see "Public declaration form"). |
| `declaration_received.html` | Generic confirmation "Recibimos tu declaración" (identical for every declaration, with or without alerts). |
| `declaration_unavailable.html` | 503 page when the public form is switched off (Turnstile keys missing). |
| `ingest.html` | Full POS capture form (Phase 3): order fieldset (receipt/customer/payment method mandatory/guide #/order #/dates/person in charge/observations) + table of lines with `reason`/`vehicle_brand`/`unit_price` per plate. `unit_price` is pre-filled by JS from a rate table embedded as JSON (`prices`); the customer fieldset is auto-completed by JS when a name matches the embedded customer list (`customers`). By customer type (`toggleCustomerFields`): Propietario/Poseedor only for `CLIENTE`; Dirección/Barrio/Municipio only for `GESTOR` or `CLIENTE`; `TRÁNSITO` and `EMPRESA` keep only name, document, phone and email (the server enforces it again in `service.customer_fields`). A value the customer already has stored is locked (the type selects and the document number with a mirror hidden input, so the value is still posted; the other fields are just disabled); Tipo de documento and N° de documento are marked required (`*`) and show the server's `field_errors` under them; the lock is only added, it never enables a field that the type's rule disabled. The 3 possible pre-save notices (`notices` from the PDF or from the declaration —with its own title `notices_title`—, `order_duplicates`, plate `duplicates`) + post-save summary panel (which, if the order attended a declaration, says "La declaración #N quedó marcada como atendida" ("Declaration #N was marked as attended")). When it comes from a declaration it carries the hidden input `declaration_id` and a note with a link to the declaration. It keeps ALL typed fields (order + customer + per line) across the round trip of a notice, via the single "sticky" dict (`_sticky_header_from_form`/`_sticky_lines_from_form` in `ingest.py`). |
| `ingest_pdf.html` | PDF upload via XHR with a progress bar; replaces the document with the response (pre-filled `ingest.html`, including the footer fields since Phase 4). |
| `records.html` | Text search (plate or order) + PDF search (never saves). |
| `record_detail.html` | Order detail — editable form with `can('orders.capture')` (Phase 3: includes the same POS fields as `ingest.html`), read-only summary for everyone else. Both branches preserve `back_query` for the "Volver a Registros" ("Back to Records") link. If the plate is linked to an ownership card (`plates.ownership_card_id`), a read-only note "Tarjeta: <licencia>" ("Card: <license>") is shown under the number. |
| `review.html` | Queue of flagged plates, each row with Guardar/Revisada/Eliminar (Save/Reviewed/Delete). |

## Flow 1 — Upload an order (PDF or Excel) and save it as a new order

```mermaid
sequenceDiagram
    actor U as Usuario
    participant B as Navegador
    participant W as Flask /ingest/pdf
    participant PE as pedido_upload.py (pdf_extract / xlsx_extract)
    participant I as Flask /ingest
    participant I2 as app/orders/service.py
    participant DB as db/ / Postgres

    U->>B: uploads the order (PDF or Excel)
    B->>W: POST /ingest/pdf (XHR)
    W->>PE: read_uploaded_pedido(bytes)
    PE-->>W: ParsedPedido (header + lines)
    W->>DB: find_orders_by_number(order_number)
    DB-->>W: matches, if any
    W-->>B: pre-filled ingest.html (+ notices)
    B-->>U: replaces the document (form already filled)
    U->>B: reviews/corrects and "Guardar orden"
    B->>I: POST /ingest
    I->>I2: process_rows(conn, rows)
    I2->>DB: insert_order + insert_plate (x N)
    I2->>DB: recalc_inventory
    DB-->>I: commit
    I-->>B: save summary
```

## Flow 2 — Re-upload the PDF of an old order: detect and merge/replace

```mermaid
sequenceDiagram
    actor U as Usuario
    participant I as Flask /ingest
    participant I2 as app/orders/service.py
    participant DB as db/ / Postgres

    U->>I: POST /ingest (order_number already exists)
    I->>DB: find_orders_by_number(order_number)
    DB-->>I: 1 or more existing orders
    I-->>U: "order already exists" notice +<br/>buttons: Guardar como nueva / Reemplazar
    alt Reemplazar (merge)
        U->>I: POST /ingest (replace_order=1)
        I->>I2: replace_order(conn, order_number, rows)
        I2->>DB: delete_order (for each match)
        I2->>DB: insert_order + insert_plate (new data)
        I2->>DB: recalc_inventory
        DB-->>I: commit
    else Save as new anyway
        U->>I: POST /ingest (confirm_order_duplicate=1)
        I->>I2: process_rows(conn, rows)
        I2->>DB: insert_order (2nd row, same order_number)
    end
```

This second flow exists because of the real case documented in
[`DOMAINS.md`](DOMAINS.md#servicepy-appordersservicepy) (WCY449/order 1030): an old replacement
without a plate number cannot be detected by the normal duplicate
check, so the **order** check runs first and independently.

**Note (Phase 2, not drawn above to avoid cluttering the diagrams)**: before
each `process_rows`/`replace_order`, the route calls
`customers_repository.resolve_or_create_customer(conn, requested_by, **form_attributes)`
in the same transaction — so a new customer ends up with its complete
attributes (`app/orders/service.py` internally calls the same function again
with only the name, which no longer does anything because the customer was just
created). `process_rows`/`replace_order` also receive
`created_by`, the access token's user id.
