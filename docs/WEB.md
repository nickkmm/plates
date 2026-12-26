# Web API (`app/main.py` and `/api`)

[← back to index](README.md)

`app/main.py` creates the Flask app object (`app.main:app`, the gunicorn
target), initializes Sentry (if `SENTRY_DSN` is set), registers each
domain's JSON `APIBlueprint` and keeps `/healthz`. Flask answers JSON only:
every other route lives under `/api` in the domain packages, every screen is
the Next.js front end (`frontend/`) behind the same proxy, and every error,
an unknown URL included, answers the JSON error of `app/shared/api.py`.
There is no Jinja, no template, no Flask session and no Flask-WTF. Storing
and serving uploaded files (`stored_key`, `send_stored_file`,
`save_photo`, `save_signature_png`, `delete_stored_files`) lives in
`app/shared/uploads.py`, which saves and reads them through
`app/shared/storage.py`. The shared sign-in code lives in the auth domain,
`app/auth/` (`api.py` and `login.py`); the per-request access check,
`permission_required`, lives in `app/shared/auth.py`. The
production domain has no HTML routes: its order detail is the panel of the
Next.js `/production` screen (see [`PRODUCTION.md`](PRODUCTION.md)). The cash
summary has no Flask route either: it is the Next.js `/cash-summary` screen
over `/api/cash-summary` (`app/cash_summary/api.py`), and nginx answers the
old `/cuadre` and `/cuadre/pdf` with a 301
(`deploy/nginx/nginx.conf`). The point of sale is the Next.js
`/orders/new` screen (`deploy/nginx/nginx.conf`, which answers the old
`/ingest` and `/ingest/pdf` with a 301). The orders domain, `app/orders/`,
has no HTML route either: the `/orders` list is the Next.js screen, whose
panel edits and deletes an order through `PUT`/`DELETE /api/orders/{order_id}`
and whose *Buscar por archivo* panel looks a pedido's plates up through
`POST /api/plate-lookups`; nginx answers the old `/records`, `/records/<id>`
and `/records/<id>/edit` with a 301 to `/orders` or `/orders?order=<id>`, and
`/records/search-pdf` with a 301 to `/orders?lookup=1`
(`deploy/nginx/nginx.conf`). The domain holds the ingestion pipeline
(`app/orders/service.py`), the pedido parsers and the orders and plates SQL
(`app/orders/repository/`). The public form's JSON API lives in the
declarations domain, `app/declarations/` (`public_api.py`, `submission.py`
and `antispam.py`; the form `/declaracion` is the Next.js screen); the
staff review is the Next.js `/declarations` screen over `/api/declarations`
(`api.py`). The domain
also holds the submission and review rules (`service.py`), the PDF
(`pdf.py`) and the declarations SQL (`repository.py`).

## Routes

| Method | Path | Blueprint | What it does | Calls from `core` | Template | Auth |
|---|---|---|---|---|---|---|
| GET | `/` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`): the home dashboard, *Inicio* (`frontend/src/features/dashboard/`, fed by `GET /api/dashboard`), or "Sin permisos" for a user who can open no screen. Not a Flask route: Flask alone answers the JSON 404 | — | — | the screen asks for a signed-in user |
| GET | `/healthz` | `app/main.py` | Liveness probe | — | — | open |
| GET | `/login` | — (Next.js) | Not a Flask route: the Next.js login screen, sent to `plates-front` by `deploy/nginx/nginx.conf` (see "Login" below). Flask alone answers 404 | — | — | open |
| POST | `/api/auth/login` | `app/auth/api.py` | JSON login: sets the `access_token` and `refresh_token` cookies (see "JSON API (`/api`)") | `login.sign_in`, `login.set_token_cookies` | (JSON) | open |
| POST | `/api/auth/refresh` | `app/auth/api.py` | Rotates the refresh token and reissues both cookies with the user's current permissions | `refresh_tokens.rotate`, `repository.get_user_by_id` | (JSON) | open (refresh cookie) |
| POST | `/api/auth/logout` | `app/auth/api.py` | Revokes the refresh token and clears both cookies; 204 | `refresh_tokens.revoke` | — | open |
| POST | `/api/auth/password-reset` | `app/auth/api.py` | Emails a portal user a link to set a new password; always 204 | `account_links.request_password_reset` | — | open |
| POST | `/api/auth/password` | `app/auth/api.py` | Sets the password of the user a link belongs to; 204 | `account_links.set_password` | — | open (the link's token) |
| GET | `/password-reset`, `/set-password` | — (Next.js) | Served by Next: ask for a reset link and set the password from a link (`docs/FRONTEND.md`, "Password by link") | — | — | open |
| GET | `/api/auth/me` | `app/auth/api.py` | The user and permissions of the access token, without reading the database | `current_user` | (JSON) | access cookie (401 without it) |
| GET | `/orders/new` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`, which also answers the old `/ingest` with a 301 to `/orders/new`, its query string kept, so `?declaration_id=<id>` still opens the prefilled form, and `/ingest/pdf` with a 301 to `/orders/new`): the point of sale (`frontend/src/features/orders/`, see `docs/FRONTEND.md`, "Point of sale"), which fills itself from a pedido file or a declaration through `POST /api/order-drafts` and saves through `POST /api/orders`. Flask has no route for these paths any more (404 on Flask alone) | — | — | the screen asks for `orders.capture`; the API enforces it |
| GET | `/orders/duplicates` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`, which also answers the old `/review` with a 301 to it): the duplicates review (`frontend/src/features/duplicates/`, see `docs/FRONTEND.md`, "Duplicates review (`/orders/duplicates`)"), which reads, edits, marks and deletes plates through `/api/plates`. Flask has no route for it, nor for the old `/review` and its three POSTs (404 on Flask alone) | — | — | the screen asks for `duplicates.review`; the API enforces it |
| GET | `/inventory` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`): the inventory screen (`frontend/src/features/inventory/`, see `docs/FRONTEND.md`, "Inventory (`/inventory`)"), which reads and writes through `/api/inventory` and `/api/blank-preparations`. Flask has no route for it, nor for the old `POST /inventory/alistado` (404 on Flask alone, no redirect) | — | — | the screen asks for `inventory.manage`; the API enforces it |
| GET | `/prices` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`, which also answers the old Spanish URL with a 301 to `/prices`): the prices screen (`frontend/src/features/pricing/`, see `docs/FRONTEND.md`, "Prices (`/prices`)"), which reads and edits through `/api/plate-type-prices`. Flask has no route for it | — | — | the screen asks for `pricing.manage`; the API enforces it |
| GET | `/customers`, `/customers/<id>` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`): the customers screen (`frontend/src/features/customers/`, see `docs/FRONTEND.md`, "Customers (`/customers`)"), which reads and edits through `/api/customers`. `/customers/<id>` permanently redirects to `/customers?customer=<id>` (`frontend/next.config.ts`). Flask has no route for these paths any more (404 on Flask alone) | — | — | the screen asks for `customers.manage`; the API enforces it |
| GET | `/users` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`, which also answers the old Spanish URLs with a 301: the list to `/users`, the new-user form to `/users?user=new` and a user's page to `/users?user=<id>`): the users screen (`frontend/src/features/users/`, see `docs/FRONTEND.md`, "Users (`/users`)"), which reads and edits through `/api/users` and `/api/roles`. Flask has no route for it, nor for the old user pages (404 on Flask alone) | — | — | the screen asks for `users.manage`; the API enforces it |
| GET | `/users/roles` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`, which also answers the old Spanish URLs with a 301: the list to `/users/roles`, the new-role form to `/users/roles?role=new` and a role's page to `/users/roles?role=<name>`): the "Roles y permisos" screen (`frontend/src/features/roles/`, see `docs/FRONTEND.md`, "Roles (`/users/roles`)"), which reads and writes through `/api/roles` and `/api/permissions`. Flask has no route for it, nor for the old role pages (404 on Flask alone) | — | — | the screen asks for `users.manage`; the API enforces it |
| GET | `/declarations` | — (Next.js) | Served by Next behind the proxy (`deploy/nginx/nginx.conf`, which also answers the old Spanish URLs, the list and `/<id>`, with a 301 to `/declarations` and `/declarations?declaration=<id>`): the declarations review (`frontend/src/features/declarations/`, see `docs/FRONTEND.md`, "Declarations (`/declarations`)"), which reads, approves, rejects and marks as notarized through `/api/declarations`. Flask has no route for it (404 on Flask alone), nor for the old file downloads, which `/api/declarations/{id}/...` replaces | — | — | the screen asks for `declarations.review`; the API enforces it |
| GET | `/customer-pedidos` | — (Next.js) | Served by Next behind the proxy: the staff inbox of customer pedidos (`frontend/src/features/customer-pedidos/`, see `docs/FRONTEND.md`, "Customer pedidos (`/customer-pedidos`)"), which reads and returns them through `/api/customer-pedidos`. Flask has no route for it (404 on Flask alone) | — | — | the screen asks for `customer_pedidos.review`; the API enforces it |

A plate replaced from a declaration does end up with `is_possible_duplicate`
(the exemption only lifts the pre-save block; `process_rows` still flags
every plate that already existed), so it appears in `/orders/duplicates` and in the summary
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
- **Seeded roles**: `admin`, `point_of_sale` (PTO.V), `production` and
  `customer` (portal users, migration `0023`) —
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
  - `point_of_sale`: `orders.capture` (`/orders/new`, `/api/orders`,
    `/api/order-drafts`, `PUT /api/orders/{id}`), `cash_summary.view` (`/cash-summary`, `/api/cash-summary`),
    `declarations.review` (`/declarations`, `/api/declarations`),
    `customer_pedidos.review` (`/customer-pedidos`, `/api/customer-pedidos`), `records.view` and the
    production codes.
  - `production`: `records.view` (read-only) and the production
    codes.
  - `customer`: only `portal.pedidos` (*Crear y enviar pedidos desde el
    portal*), for the customer portal (`docs/CUSTOMER_PORTAL.md`).
- **Portal users**: a user with `users.customer_id` set belongs to that
  customer. Their access token carries the `cid` claim (the customer id;
  staff tokens never have it), set at login and at every refresh.
  `@permission_required` and `@authenticated` refuse such a token with 403
  `portal_user` (*Esta cuenta es del portal de clientes y no puede abrir esta
  sección.*), whatever its permissions: no staff endpoint serves a customer.
  Portal endpoints use `@portal_required` instead: 401 without a valid
  token, 403 unless the token has `cid` **and** `portal.pedidos` (a staff
  admin holds every permission but has no `cid`, so it is refused too), and
  the view receives the keyword argument `customer_id`, taken from the token
  only, never from the request. Like `permission_required`, it exposes
  `required_permissions` (`("portal.pedidos",)`).
- **Forced password change**: while `users.must_change_password` is true
  the access token carries `pwc: true`, login and refresh answer
  `must_change_password: true`, and every protected endpoint (all three
  decorators) answers 403 `password_change_required` (*Debes cambiar tu
  contraseña antes de continuar.*), checked before `portal_user` and the
  permission. Only `GET /api/auth/me`, `POST /api/auth/logout` and
  `PUT /api/auth/me/password` stay open. `PUT /api/auth/me/password`
  (`{current_password, new_password}`, open to any valid token) answers 400
  `invalid_fields` for a wrong current password or a new one shorter than
  10 characters; on success it stores the new hash, clears the flag, revokes
  every refresh token of the user and issues a new one in one transaction,
  and answers 200 with the `LoginResponse` and fresh cookies: this browser
  stays signed in, every other session must sign in again. Creating or
  inviting a portal user sets the flag; setting the password from a link
  clears it.
- **Login limits**: `POST /api/auth/login` is limited per username in the
  app (`app/auth/login_limit.py`): 15 failed attempts within 15 minutes
  lock the username, and the next attempts answer 429 `too_many_attempts`
  (*Demasiados intentos. Espera 15 minutos o pídele a un administrador que
  revise tu cuenta.*) without checking the password; they are recorded as
  failed too, so the lock lasts until 15 minutes pass without attempts. A
  successful login resets the count; unknown usernames are counted the same
  way. Every attempt is a `login_attempts` row with the client IP
  (`X-Real-IP`). Per IP, plates-proxy allows 10 login POSTs a minute with a
  burst of 10 (`deploy/nginx/nginx.conf`, nginx's own 429 body); the app
  keeps no per-IP counter. Refresh, logout and me are not limited.
- **Check on every request**: `current_user()` decodes the `access_token`
  cookie (the JWT of `app/shared/tokens.py`) once per request, caches its
  claims (`user_id`, `username`, `perms`, `customer_id`,
  `must_change_password`) in `flask.g` and returns them, or
  `None` for a missing, invalid or expired token. The permissions come from
  the token claims, computed at login and at every refresh: **no database
  read**.
  - `@permission_required("<code>")` protects each route; if the token's
    permissions don't hold the code → 403. Each route asks for a single code,
    and **no route that writes accepts `records.view`**. The wrapper exposes
    its codes as `required_permissions`.
  - Without a valid token (no cookie, a forged, malformed or **expired**
    token) every request gets the JSON 401 `not_authenticated`, never a
    redirect. The Next.js client refreshes on that 401 and retries, or sends
    the user to `/login?next=<path>` (`frontend/README.md`, "Token
    refresh").
  - `@authenticated` does the same checks without asking for a permission; only
    `/api/dashboard` uses it.
  - `GET /api/auth/me` returns the user, the permissions,
    `must_change_password` and `customer`: `{id, name}` for a portal user
    (the name read through `app/customers/service.py::get_customer`, the
    only database read of `me`) and `null` for staff.
  - `has_permission(code)` returns `True` only if the token's permissions
    hold the code; without a valid token it returns `False` (never fails).
  - **Behavior change**: a deactivated user, a role change or a role's new
    permissions take effect **within 5 minutes** (the access token's
    lifetime), at the next refresh, instead of on the next request. A role
    change, a deactivation or a password reset in `/users` also revokes
    the user's refresh tokens, so that refresh sends them to `/login`.
  - Arriving from an external link (for example WhatsApp) keeps a
    signed-in user signed in: the token cookies are `SameSite=Lax`, so the
    browser sends them on a top-level GET navigation from another site, and
    the Next.js page's own API calls refresh an expired access token as
    usual. It never sends them on a cross-site POST, `fetch` or iframe.
- **Login** — `/login` is not a Flask route: it is the Next.js screen
  (`frontend/src/app/(auth)/login/`, `frontend/src/features/auth/`) that
  `plates-proxy` routes to `plates-front`, like every path but `/api/` and
  `/healthz` (`deploy/nginx/nginx.conf`).
  It signs in through `POST /api/auth/login`, then makes a full navigation
  to the safe `next` or to `/`, the home dashboard (*Inicio*); a user already signed in (`/api/auth/me`) is sent there
  at once. Flask alone answers 404 to `/login`. `app/auth/login.py` holds the sign-in code of the
  JSON `/api/auth/*`: `authenticate`
  queries `users` (via `app/auth/repository/users.py`) on every login;
  `sign_in` also computes the effective permissions and issues a refresh
  token; `refresh` and `sign_out` rotate and revoke one; and
  `set_token_cookies`/`clear_token_cookies` set and clear the two cookies.
  The front end signs out through `POST /api/auth/logout`. The user id
  in the access token → `production_orders.created_by`. `AUTH_USERS`/
  `AUTH_ROLES` and the `load_users()`/`load_roles()` functions that parse
  them **are kept** in `login.py`, but only as the code that did the
  historical backfill (`app.schema_migrate`) — live login does not touch
  them.
- **No Flask session**: nothing is stored in a session cookie; the user
  travels only in the access token.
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
- **Navigation**: the Next.js shell builds the nav from the permissions of
  `GET /api/auth/me` (`frontend/src/features/shell/nav.ts`), and
  `LANDING_ORDER` there is the one source of the first screen after
  *Inicio*.
- `SECRET_KEY` (mandatory, no default) signs no session: it signs the
  public declaration form's anti-spam token
  (`app/declarations/submission.py`).
- Every error, under `/api` or not (an unknown URL, an `abort(404)`, a 405),
  answers the JSON error with `Cache-Control: no-store` (see "JSON API
  (`/api`)").
- Anti open-redirect guard on the login's `?next=`: only relative paths of the
  same origin.

## CSRF protection

Every state-changing `/api` request (POST, PUT, PATCH or DELETE) carries
`X-Requested-With: XMLHttpRequest`, which a cross-site form cannot set; the
`SameSite=Lax` token cookies are the other half. See "JSON API (`/api`)".
There is no Flask-WTF, no CSRF token and no Flask session.

## JSON API (`/api`)

The JSON API lives under `/api`. Its shared plumbing is `app/shared/api.py`
(`init_api(app)`, called from `app/main.py`); the auth endpoints are the
`auth_api` blueprint in `app/auth/api.py`, a flask-openapi3 `APIBlueprint`
registered with `app.register_api`, with their Pydantic models in
`app/auth/schemas.py`. The four JSON endpoints are in the OpenAPI contract
(see "API"). It uses the JWT access tokens of
`app/shared/tokens.py` and the refresh tokens of `app/auth/refresh_tokens.py`
(see [`MIGRATION_PLAN.md`](MIGRATION_PLAN.md), "Decisions"). There is no
Flask session: the Next.js `/login` screen sets the cookies through this
endpoint, and every API request reads the access token (see "Roles and
permissions"). The customers endpoints
(`app/customers/api.py`) follow the same plumbing; they are listed under
"API", "Domain API pattern".

| Method | Path | Body | Answers |
|---|---|---|---|
| POST | `/api/auth/login` | `{"username": str, "password": str}` (the username is stripped, and lowercased when it has an `@`, before the login limit and the lookup) | **200** `{"user": {"id", "username", "roles"}, "permissions": [...]}` (effective permissions, sorted) and sets both cookies; **400** `invalid_body` (not a JSON object, or a missing or non-string field); **401** `invalid_credentials` "Usuario o contraseña incorrectos.", the same bytes for an unknown user, a wrong password and an inactive user, with no cookie. Logs `login: user=... roles=...`, with `portal-<id>` in place of a portal user's email |
| POST | `/api/auth/refresh` | — (reads the `refresh_token` cookie) | **200** with the login body, built from the user's **current** roles and permissions, and both cookies reissued (the refresh token is rotated); **401** `not_authenticated` and both cookies cleared for a missing cookie, an unknown, expired or reused token (reuse revokes the whole family) or a user who no longer exists or is inactive (all their refresh tokens are revoked) |
| POST | `/api/auth/logout` | — | **204**, empty body: revokes the `refresh_token` cookie's token if there is one (an unknown one is a no-op) and clears both cookies. Needs no access token |
| GET | `/api/auth/me` | — (reads the `access_token` cookie) | **200** `{"user": {"id", "username"}, "permissions": [...]}` from the token's claims, with no database read (so no roles: the token carries none); **401** `not_authenticated` for a missing, invalid or expired token |
| POST | `/api/auth/password-reset` | `{"email": str}` | **204**, empty body, for every well-formed email. Only an active portal user who isn't pending an invitation, with fewer than 3 resets in the last hour, gets an email, sent in the background; **400** `invalid_body`; **400** `invalid_fields` with `fields.email` |
| POST | `/api/auth/password` | `{"token": str, "new_password": str}` | **204**, empty body: stores the password, clears `must_change_password`, uses up the link, ends the user's other links, revokes all their refresh tokens and clears the caller's cookies; **400** `invalid_body`; **400** `invalid_fields` with `fields.new_password` (under 10 characters; the link still works); **400** `invalid_link` "Este enlace ya no sirve: venció, ya se usó o se reemplazó por uno más nuevo.", the same for an unknown, used, expired or replaced link and an inactive user |

Every `/api/auth` response carries `Cache-Control: no-store`.

**Cookies** (set by login and refresh; cleared by setting them to expire
right away with the same name, path and attributes):

| Cookie | Value | Attributes |
|---|---|---|
| `access_token` | the JWT (`issue_access_token`, claims `sub`, `username`, `perms`, `iat`, `exp`); the JWT itself expires after `ACCESS_TOKEN_LIFETIME` (5 minutes, its `exp`) | `HttpOnly`, `SameSite=Lax`, `Max-Age=2592000` (`REFRESH_TOKEN_LIFETIME`), `Path=/api`: sent only to the API, never to a page. Every set and clear also expires an `access_token` at `Path=/`, the path before phase 6, so a browser drops the old one at its next login, refresh or logout |
| `refresh_token` | the raw opaque refresh token (only its hash is stored) | `HttpOnly`, `SameSite=Lax`, `Max-Age=2592000` (`REFRESH_TOKEN_LIFETIME`), `Path=/api/auth` (logout must receive it to revoke it) |

Both carry `Secure` when `COOKIE_SECURE` is on (`app/main.py` reads it once
into `app.config["COOKIE_SECURE"]`).

**Errors.** Every error, under `/api/` or not, answers JSON, never HTML or the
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
`cannot_remove_own_admin` and `last_active_admin`. Outside `/api/` (an
unknown URL, `/` on Flask alone, the retired `POST /logout`) the same JSON
error answers too.

**`X-Requested-With`.** Every POST, PUT, PATCH or DELETE under `/api/`
(login, refresh and logout included) without `X-Requested-With:
XMLHttpRequest` answers **403** `missing_requested_with` before the view
runs. A cross-site form can't set that header, so together with
`SameSite=Lax` (no cookie on a cross-site POST) it is the API's CSRF defence
(see "CSRF protection"). GET is not checked.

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

Tests: `tests/api/`.

## API

`app` (`app/main.py`) is a flask-openapi3 `OpenAPI` app titled "plates
API". Every JSON endpoint lives on an `APIBlueprint`, so its path, Pydantic
models and responses end up in the contract `openapi.json` at the repo root.
`/healthz` is registered with `doc_ui=False`, so neither it nor `/static`
is in the contract. flask-openapi3's default `422` validation response is removed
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
  response, query and path models, and `service.py` the business rules
  (`app/customers/service.py` is the one home of the customer edit rules:
  `PATCH /api/customers/<id>` calls `update_customer`, and `create_order`
  uses `apply_type_rules`). The routes stay thin: read the input, call the
  service, turn its exceptions into error responses, return a schema.
- **Registration** in `app/main.py`: `app.register_api(customers_api_bp)`,
  next to `auth_api`.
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
| GET | `/api/customers?q=&type=` | — | **200** `{"items": [{"id", "name", "type", "document_type", "document_number", "phone", "email", "municipality", "parent"}]}` (`parent` the company it belongs to, `{"id", "name"}` or `null`), every customer ordered by name whose name or document number contains `q` (case- and accent-insensitive; blank: all) and whose type is `type` (any spelling of a `CUSTOMER_TYPES` value; blank: all); **400** `invalid_filter` for an unknown `type` |
| GET | `/api/customers/municipalities` | — | **200** `{"items": ["ABEJORRAL", ...]}`: the accepted municipalities, the suggestions of *Municipio* |
| GET | `/api/customers/{customer_id}` | — | **200** the customer's id, name and data, `parent` (`{"id", "name"}` or `null`), `members` (the customers that belong to it, `[{"id", "name"}]`) and `billing` (`{"name", "document_type", "document_number"}`: the company's for a member with no document of its own); **404** `not_found` |
| PATCH | `/api/customers/{customer_id}` | any of `name`, `type`, `document_type`, `document_number`, `document_relation`, `phone`, `email`, `address`, `neighborhood`, `municipality`: a string or `null`; `parent_customer_id`: an integer or `null` | **200** the stored customer as the GET answers it: omitted keys keep their value, `null` or blank clears, strings are stripped, the vocabularies are canonicalized, the type rules clear the fields that don't apply (`document_relation` only for `CLIENTE`, the address fields only for `GESTOR`/`CLIENTE`) and the name is canonicalized (`normalize_requested_by`); **400** `invalid_body` (not a JSON object, a non-string value, an unknown key); **400** `invalid_fields` with `fields` (blank name, a vocabulary value not in its list, a `document_number` with no `document_type` on the merged customer: `document_type` "Elige el tipo de documento para este número."; a type with no number is fine; `parent_customer_id` for the customer itself, an unknown one, one that belongs to another company, or a customer that has members; every bad field at once); **403** `missing_requested_with`; **404** `not_found`; **409** `customer_name_exists` "Ya existe otro cliente con el nombre '<canonical>'." |
| POST | `/api/customers/{customer_id}/merge` | `{"merged_customer_id": int}` | Needs `customers.manage`. Merges that customer into `customer_id` and deletes it (`merge_customers` in `app/customers/merge.py`). **200** the kept customer as the GET answers it; **404** `not_found`; **409** `customer_merge_refused` for the same customer twice, a merged one with portal users or companies that would nest |
| GET | `/api/customers/{customer_id}/ownership-cards` | — | **200** `{"items": [{"id", "transit_license", "plate_number", "engine_number", "chassis_number", "vehicle_type", "registered_in", "vehicle_brand"}]}`, the customer's cards ordered by id, whatever the customer's type (`{"items": []}` without cards); **404** `not_found` for an unknown customer |

**Customer portal users endpoints** (`app/customers/portal_users_api.py`,
a separate blueprint under the same `/api/customers` prefix; the users
writes go through `app/auth/portal_accounts.py`). Every endpoint needs
`customers.manage`, answers `Cache-Control: no-store`, **401**
`not_authenticated` without a valid access token, **403** `forbidden`
without the permission and **403** `portal_user` with a portal user's
token. A portal user is `{"id", "username", "active", "created_at",
"must_change_password", "last_login_at", "invitation_pending"}` (`username`:
the user's email; `last_login_at`: the latest
successful login from `login_attempts`, ISO 8601 naive UTC, or `null`;
`invitation_pending`: invited and no invitation used yet), never
the password hash. An invitation answer is `{"user": portal user, "link",
"email_sent"}`: the link appears only there, and `email_sent: false` means
the email failed but the user and the link are good.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/customers/{customer_id}/users` | — | **200** `{"items": [portal user]}`, the customer's portal users ordered by id (never staff users nor another customer's); **404** `not_found` for an unknown customer |
| POST | `/api/customers/{customer_id}/users` | `{"email": str, "temporary_password": str}` | **201** the created portal user: active, only the `customer` role, `must_change_password: true` (the first login forces a new password); the email is stripped and lowercased and becomes the username. Checked in this order: **404** `not_found` for an unknown customer; **409** `customer_not_eligible` for a customer that isn't `GESTOR`, `EMPRESA` or `TRÁNSITO` ("Solo los clientes de tipo GESTOR, EMPRESA o TRÁNSITO pueden tener acceso al portal. Cambia el tipo del cliente si corresponde.") or lacks document type or number ("Este cliente necesita tipo y número de documento antes de tener acceso al portal."); **400** `invalid_fields` with `fields.email` "Escribe un correo como nombre@correo.com." and `fields.temporary_password` "La contraseña debe tener al menos 10 caracteres."; **409** `email_exists` "Ya hay un usuario con ese correo." **400** `invalid_body` (not a JSON object, a missing key, a non-string value, an unknown key); **403** `missing_requested_with` |
| POST | `/api/customers/{customer_id}/invitations` | `{"email": str}` | **201** an invitation answer: creates the user with a random password nobody knows and emails a 7-day link to set their own. The same checks as the direct creation, plus **429** `too_many_invitations` after 30 invitations (new or repeated) by the same staff user in an hour |
| POST | `/api/customers/{customer_id}/users/{user_id}/invitation` | — | **200** an invitation answer with a new link, which ends the earlier one; **404** `not_found` as in the PATCH; **409** `invitation_not_pending` for an inactive user or one who isn't pending; **429** `too_many_invitations` |
| PATCH | `/api/customers/{customer_id}/users/{user_id}` | `{"active": bool}` | **200** the stored portal user. Turning an active user off revokes its refresh tokens and ends its unused links in the same transaction (its current access token lasts until it expires); turning it on doesn't check eligibility again. **400** `invalid_body` (missing, non-boolean or `null` `active`, an unknown key); **403** `missing_requested_with`; **404** `not_found` for an unknown customer or user, another customer's user or a staff user |

**Portal endpoints** (`app/portal/api.py`, rules in `app/portal/service.py`;
see [`CUSTOMER_PORTAL.md`](CUSTOMER_PORTAL.md)). Every endpoint is
`@portal_required` and acts only for the token's customer (`cid`), never for
a customer id from the request: the `/pedidos/open` endpoints only on the
open pedido of the token's user, the others on the customer's sent pedidos
(sent by any of its users); another customer's pedido, an unknown id and any
open pedido (the caller's own included) answer the same **404** `not_found`
there. Every answer
carries `Cache-Control: no-store`; every endpoint also answers **401**
`not_authenticated` without a valid access token, **403**
`password_change_required` while the password must change and **403**
`forbidden` for a staff token (an admin's included); every write answers
**403** `missing_requested_with` without the header. A line
(`PedidoLineOut`) is `{"id", "line_type", "plate_type", "plate_number",
"plate_to", "quantity", "city", "added_at", "warnings", "photos"}`; `photos` is
`{"front", "back"}`, each the URL of that ownership card photo or `null` (its
`?v=` changes when the photo is replaced); `warnings` lists
the line's plates the customer already sent ("La placa <PLATE> ya la
enviaste en el <P-number>.") or that repeat on another line of the pedido
("La placa <PLATE> ya está en otra línea de este pedido."), and never blocks
a save.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/portal/cities` | — | **200** `{"items": [str]}`: every city a line accepts (`cities.CITIES`, `COLOMBIA` included), alphabetically |
| GET | `/api/portal/pedidos/open` | — | **200** `{"id", "lines": [line], "updated_at"}`, lines in the order added; `{"id": null, "lines": [], "updated_at": null}` when the user has no open pedido (nothing is created) |
| POST | `/api/portal/pedidos/open/lines` | `{"line_type", "plate_type", "plate_number", "plate_to", "quantity", "city"}` (every key, strict types) | **201** the new line, appended to the user's open pedido (created when there is none): `line_type` `placa` or `rango`, `plate_type` any spelling of a `PLATE_TYPES` value (stored canonical), `plate_number` (and `plate_to` for a `rango`, `null` stored for a `placa`) through `validate_plate`, `quantity` 1 to 999 and, for a `rango`, the numbers it holds (`count_range`) or twice that for a car type (otherwise `fields.quantity`, or `fields.plate_to` for a reversed range, different ending letters or more than 999 numbers), `city` required (`normalize_city`); **400** `invalid_body` (not a JSON object, a wrong type, a missing or unknown key); **400** `invalid_fields` with `fields` (every bad field at once; a plate format error is `validate_plate`'s message); **429** `too_many_lines` "Agregaste demasiadas placas en la última hora. Espera un rato e inténtalo de nuevo." past 300 lines added by the user within the hour |
| PATCH | `/api/portal/pedidos/open/lines/{line_id}` | the whole line, as in the POST | **200** the line with the new values (`added_at` and the photos stay, except that turning it into a `rango` deletes its photos); **400** as in the POST; **404** `not_found` unless the line is on the user's open pedido (another user's or customer's line, or one of a sent or returned pedido, answers the same) |
| DELETE | `/api/portal/pedidos/open/lines/{line_id}` | — | **204** (an empty open pedido stays), and the line's photos are deleted; **404** as in the PATCH |
| PUT | `/api/portal/pedidos/open/lines/{line_id}/photos/{side}` | multipart `file`: a JPG, PNG or WebP photo up to 5 MB, checked by its content | **200** the line with the photo of that `side` (`front` or `back`) added or replaced; **400** `invalid_fields` with `fields.file` (missing, empty, too heavy or not a photo; the stored photo stays); **404** `not_found` for an unknown side or as in the PATCH; **409** `photo_on_range` "Las fotos de la tarjeta solo se agregan a las líneas de una placa."; **413** `payload_too_large` over 12 MB |
| GET | `/api/portal/pedidos/open/lines/{line_id}/photos/{side}` | — | **200** the photo, `inline`, typed by the stored extension; **404** `not_found` for an unknown side, no photo, or as in the PATCH |
| DELETE | `/api/portal/pedidos/open/lines/{line_id}/photos/{side}` | — | **204**; **404** as in the GET |
| POST | `/api/portal/pedidos/open/import` | multipart `file`: the pedido Excel (.xlsx) | **201** the whole open pedido after appending the Excel's lines (its header is ignored), all or nothing; **400** `invalid_file` (no file; not Excel content: "Sube el Excel (.xlsx) del pedido."; the parser's message, the `.xls` hint included; no lines); **400** `file_too_large` over 5 MB; **400** `invalid_fields` with `lines.<i>.<field>` keys (0-based, the line rules of the POST) and nothing added; **413** `payload_too_large` over 12 MB; **429** `too_many_lines` when the lines would pass the limit |
| POST | `/api/portal/pedidos/open/submit` | `{"payment_method"}` | **200** `{"id", "number", "status", "payment_method", "submitted_at", "lines": [line]}`: the pedido is sent (`submitted`, its `P-` number, `submitted_at`/`submitted_by`, the canonical `PAYMENT_METHODS` value) and is no longer open, so the next line starts a new one; **400** `invalid_body`; **400** `invalid_fields` `{"payment_method": "Elige una forma de pago de la lista."}`; **409** `empty_pedido` "Agrega al menos una placa antes de enviar el pedido." without an open pedido or lines |
| GET | `/api/portal/pedidos?status=&plate=` | — | **200** `{"items": [sent pedido]}`: every pedido of the customer except the open ones, sent by any of its users, last sent first (no lines). `status` (blank = all) keeps one `state.code`; `plate` (blank = none, cleaned with `clean_plate`) keeps the pedidos with a line holding it as its `plate_number` or `plate_to` (the first or last plate of a range; not its interior). **400** `invalid_filter` "El estado del filtro no es válido. Elige uno de la lista." |
| GET | `/api/portal/pedidos/{pedido_id}` | — | **200** the sent pedido plus `"lines": [line]`, in the order added; **404** `not_found` |
| PATCH | `/api/portal/pedidos/{pedido_id}` | `{"payment_method"}` | **200** the pedido as in the GET, with the canonical `PAYMENT_METHODS` value; only for a returned pedido (any user of the customer). **400** `invalid_body` (not a JSON object, a non-string value, a missing or unknown key); **400** `invalid_fields` `{"payment_method": "Elige una forma de pago de la lista."}`; **404** `not_found`; **409** `pedido_not_editable` "Este pedido ya no se puede cambiar: solo puedes corregir un pedido devuelto." for a submitted or attended pedido |
| POST | `/api/portal/pedidos/{pedido_id}/lines` | the line, as in `/pedidos/open/lines` | **201** the new line of the returned pedido; **400** as in `/pedidos/open/lines`; **404**; **409** `pedido_not_editable`; **429** `too_many_lines` when it would take the pedido's creator past 300 lines within the hour (nothing added) |
| PATCH | `/api/portal/pedidos/{pedido_id}/lines/{line_id}` | the whole line | **200** the line with the new values; **400** as in the POST; **404** `not_found` also for a line not on that pedido; **409** `pedido_not_editable` |
| DELETE | `/api/portal/pedidos/{pedido_id}/lines/{line_id}` | — | **204** (an empty pedido stays), and the line's photos are deleted; **404** as in the PATCH; **409** `pedido_not_editable` |
| PUT, DELETE | `/api/portal/pedidos/{pedido_id}/lines/{line_id}/photos/{side}` | as in `/pedidos/open/lines/{line_id}/photos/{side}` | The same answers, for a returned pedido (any user of the customer); **404** `not_found` also for a line not on that pedido; **409** `pedido_not_editable` for a submitted or attended one |
| GET | `/api/portal/pedidos/{pedido_id}/lines/{line_id}/photos/{side}` | — | **200** the photo, for any sent pedido of the customer; **404** `not_found` |
| POST | `/api/portal/pedidos/{pedido_id}/submit` | — | **200** the pedido as in the GET: the returned pedido is sent again with the **same** `number` (`submitted_at`/`submitted_by` updated), `state.code` `pending_review`; **404**; **409** `pedido_not_editable`; **409** `empty_pedido` when it has no lines |

A sent pedido is `{"id", "number", "payment_method", "submitted_at",
"returned_at", "return_note", "state"}`; `returned_at` and `return_note` are
set only while it is returned. `state` is what the customer sees:
`{"code", "label", "order_number", "received_by_name", "delivered_at"}`, the
code (`CUSTOMER_STATES`) and its label being `pending_review` "Por revisar"
(sent, no production order, also after the order is deleted), `returned`
"Devuelto para corregir", then from the linked order's `production_status`:
`received` "Recibido · pedido <order_number>" (`pending`), `in_production`
"En producción", `ready` "Listo" and `delivered` "Entregado".
`order_number` is set whenever an order is linked; `received_by_name` and
`delivered_at` only for a delivery signed on INGSE's tablet (`null` for a
legacy one). The receiver's document, the signature and the staff user who
delivered are never exposed. The returned-pedido writes never touch the
user's open pedido, and the `/pedidos/open/...` endpoints keep answering 404
for a returned pedido's lines.

**Customer pedido staff endpoints** (`app/portal/staff_api.py`, rules in
`app/portal/staff_service.py`). INGSE's review of the customer pedidos: every
endpoint needs `customer_pedidos.review` (seeded for `admin` and
`point_of_sale`), so a portal token answers **403** `portal_user`. Every
answer carries `Cache-Control: no-store`; every endpoint also answers **401**
`not_authenticated` and **403** `forbidden` without the permission; the
PATCH answers **403** `missing_requested_with` without the header. An open
pedido is never shown: it answers **404** `not_found` like an unknown id. The
tabs are `to_attend` (submitted, no order), `returned` and `attended`
(submitted with an order). A pedido item is `{"id", "number", "state",
"customer": {"id", "name", "document_type", "document_number"}, "payment_method",
"line_count", "submitted_at", "returned_at", "return_note", "attended_at",
"order": {"id", "order_number"} | null}`, `state` its tab, `returned_at` and
`return_note` the last return (kept after a resend). The customer and the
tariffs come through `app/orders/customer_pedidos.py`.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/customer-pedidos?status=` | — | **200** `{"items": [item], "counts": {"to_attend", "returned", "attended"}}`: the pedidos of the tab `status` (blank = `to_attend`), `to_attend` oldest sent first, the others newest first, and the count of every tab (the sidebar badge). **400** `invalid_filter` "La pestaña no es válida. Elige Por atender, Devueltos o Atendidos." |
| GET | `/api/customer-pedidos/{pedido_id}` | — | **200** the item plus `"lines"`, `"estimated_total"`, `"missing_tariff"` and `"audit"`. Each line is `{"id", "line_type", "plate_type", "plate_number", "plate_to", "quantity", "city", "unit_price", "estimated_value", "other_orders", "format_warnings", "photos"}`: `photos` as in the portal line, with this API's URLs; `unit_price` the current tariff of its type and `estimated_value` tariff × quantity, whole pesos, `null` without a tariff; `other_orders` `[{"id", "order_number", "order_date", "customer", "production_status"}]` are the live orders already holding its plate (both ends of a range, `app/orders/drafts.py::lookup_plates`), never the pedido's own order; `format_warnings` are `validate_plate`'s messages, or "El cliente no marcó el tipo de placa." for a line with no type. `estimated_total` adds the known values; `missing_tariff` is true when some line has none. `audit` is `{"submitted", "returned", "attended"}`, each `{"at", "by"}` (the username) or `null` when it never happened. **404** `not_found` |
| GET | `/api/customer-pedidos/{pedido_id}/lines/{line_id}/photos/{side}` | — | **200** the ownership card photo (`front` or `back`), `inline`, typed by the stored extension; **404** `not_found` for an open or unknown pedido, a line of another pedido, an unknown side or no photo |
| PATCH | `/api/customer-pedidos/{pedido_id}` | `{"status": "returned", "return_note": str}` | **200** the detail as in the GET: the pedido goes back to the customer to fix (`returned_at`, `returned_by` the signed-in user, the trimmed note). **400** `invalid_body` (not a JSON object, an unknown key); **400** `invalid_fields` with `fields.status` "Solo puedes devolver el pedido para corregir. Recarga la página e inténtalo de nuevo." or `fields.return_note` "Escribe qué debe corregir el cliente antes de devolver el pedido." (missing or blank) / "La nota puede tener hasta 1000 caracteres. Acórtala e inténtalo de nuevo."; **404** `not_found`; **409** `pedido_not_returnable` for a pedido already returned or attended |

The order is made through the point of sale: `POST /api/order-drafts` with
`{"customer_pedido_id"}` and `POST /api/orders` with `customer_pedido_id`
("Order draft and plate lookup endpoints", "Orders endpoints").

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
  `declarations_to_review` (`declarations.review`),
  `customer_pedidos_to_attend` (`customer_pedidos.review`), `possible_duplicates`
  and `doubtful_data` (`duplicates.review`) and one `low_blanks` per category under its
  threshold (`inventory.manage`), with `category` and `available` instead of
  `count`. An item is there only when there is something to attend to; a
  client skips a `kind` it doesn't know.
- `blanks` (`inventory.manage`): `available` can be negative; `threshold` is
  `LOW_STOCK_THRESHOLDS` in `app/inventory/service.py`.
- `activity`: the 10 newest of the orders created (`records.view`), the
  production steps (`production.view`), the declarations received
  (`declarations.review`), the customer pedidos still waiting to be attended
  (`customer_pedidos.review`, only their number) and the price changes
  (`pricing.manage`). `actor` is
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
| GET | `/api/production-orders?status=&customer=&customer_id=&delivery_from=&delivery_to=&q=&delivered_since=` | — | **200** `{"items": [{"id", "order_number", "customer", "plates": [{"plate_number", "plate_type"}], "delivery_date", "has_declaration", "status", "status_changed_at"}]}`, at most 200, fully voided orders left out; `customer` is `requested_by`, `plates` the non-voided plates by id. Every filter is optional (blank: absent): `status` one status or several separated by commas (`pending,ready`); `customer` a case-insensitive part of `requested_by`; `customer_id` the exact `production_orders.customer_id`, a whole number of 1 or more (orders without a customer never match); `delivery_from` / `delivery_to` inclusive `YYYY-MM-DD` bounds on `delivery_date` (with either one, orders without a delivery date are left out); `q` part of the order number or of a plate (`abc 123` finds `ABC123`); `delivered_since` a `YYYY-MM-DD` Colombia day: a `delivered` order is listed only when `status_changed_at` is at or after 00:00 of that day (default: today in Colombia), other statuses are never affected. Oldest first (`order_date`, `id`) when `status` holds only active statuses, newest first otherwise; **400** `invalid_filter` for an unknown status, an invalid date or a `customer_id` that is not a whole number of 1 or more |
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
`app/declarations/schemas.py`). The data and actions of the
Next.js `/declarations` review, with the rules in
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
| GET | `/api/declarations?stage=&reason=&q=` | — | **200** `{"items": [{"id", "stage", "status", "acting_as", "created_at", "declarant": {"name", "document_type", "document_number"}, "review_flags", "cards": {"card_count", "plate_total", "plates", "plate_types", "reasons": [{"reason", "count"}], "has_loss", "flagged_numbers"}, "attended_order": {"id", "order_number", "production_status"} \| null}], "counts": {"to_review", "awaiting_notarization", "ready", "attended", "rejected", "all"}}`, pending first and then newest first. `stage` one of `to_review` (default), `awaiting_notarization`, `ready`, `attended`, `rejected`, `all`; `reason` `all` (default), `loss` or `deterioration` (also `perdida` / `deterioro`): a declaration matches when any card has it; `q` part of the declarant's, a card's or a linked customer's name, document, plate or transit licence. `plates` holds every plate in card order, `plate_types` the plate type of each (the card's `vehicle_type`, `""` when missing, same order), `reasons` the cards per reason with PÉRDIDA first, `flagged_numbers` the 1-based numbers of the flagged cards. `counts` ignore `q` and `reason`; **400** `invalid_filter` for an unknown `stage` or `reason` |
| GET | `/api/declarations/{declaration_id}` | — | **200** `{"id", "status", "stage", "acting_as", "created_at", "review_flags", "accepted_data_policy_at", "accepts_marketing", "declarant", "gestor", "review_note", "reviewed_at", "reviewed_by", "cards", "files", "pdf_url", "photos_zip_url", "plate_total", "notarization", "attended_order"}`: `declarant` the declared person (`name`, `document_type`, `document_number`, `address`, `neighborhood`, `municipality`, `phone`, `email`); `gestor` `{"id", "name"}` of the linked customer or `null`; `reviewed_by` a username; each card `{"id", "number", "reason", "plate_quantity", "plate_number", "transit_license", "engine_number", "chassis_number", "vehicle_type", "registered_in", "vehicle_brand", "owner_relation", "owner", "review_flags", "flag_details": [{"flag", "title", "lines"}], "plates_lost", "can_reassign", "customer", "ownership_card", "photos": {"front", "back", "used_plates"}}` (`flag_details` only while `pending_review`, else `[]`); `files` `{"signature", "notarized_pdf", "id_front", "id_back"}`; every file and photo is the URL of its download endpoint below when the file is stored, else `null`; `pdf_url` only when approved; `photos_zip_url` only when a cédula or card photo is stored; `notarization` `{"needed", "received", "received_at", "received_by"}` (`needed`: approved with a PÉRDIDA card); **404** `not_found` |
| PATCH | `/api/declarations/{declaration_id}` | exactly one of `{"status": "approved", "note"?: str \| null, "reassign_card_ids"?: [int], "customer_choices"?: [{"name", "document_number", "customer_name": str \| null, "parent_customer_id"?: int \| null}]}`, `{"status": "rejected", "note": str}`, `{"notarized": bool}` | **200** the declaration as the GET detail answers it. Approve creates or links the customers and ownership cards (`reassign_card_ids` are card ids of this declaration whose ownership card moves from another customer; a blank note is `null`); reject needs a note; `notarized` marks (`true`, a second mark keeps the first stamp) or undoes (`false`) the notarized copy. **400** `invalid_body` (not a JSON object, a wrong type, an unknown key, both `status` and `notarized` or neither, a `status` other than the two, `note` or `reassign_card_ids` with `notarized`, `reassign_card_ids` with `rejected`); **400** `invalid_fields` (`FieldErrorResponse`) with `fields.note` for a missing or blank rejection note; **404** `not_found`; **409** `customer_document_exists` (`RepeatedDocumentResponse`, `error.person: {"name", "document_number"}`, `error.customers: [{"id", "name", "company"}]`, `id` `null` for a customer this same approval would create, `company` the `{"id", "name"}` a new person could belong to or `null`) when a person to create has another customer's document: approve again with every answer so far in `customer_choices`, whose `customer_name` is one of those names or `null` for a new customer, created under `parent_customer_id` and with no document of its own when that is one of those companies; it asks about one person at a time; **409** `review_conflict` when the approval or rejection is refused (not pending, a card of another customer without reassignment, a type conflict, a reassign id of another declaration, ...); **409** `notarization_conflict` when the declaration is not approved with a PÉRDIDA card, or for an undo once an order attended it |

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
plate's `quantity` (the /orders "Placas" column). Production and
declarations data come through those domains' services.

The list and the export take the same filters, every one optional (blank:
absent) and combined with AND:

| Parameter | Filter |
|---|---|
| `from`, `to` | inclusive `YYYY-MM-DD` bounds on `order_date` |
| `customer` | a case-insensitive part of `requested_by` |
| `payment_method` | any spelling of a payment method (`credito` finds `CRÉDITO`), matched exactly once canonicalized |
| `production_status` | one of `pending`, `in_progress`, `ready`, `delivered` |
| `q` | as the old /records search: part of the order number, or part of a plate's `plate_number` or `plate_to` (`abc 1` finds `ABC123`) |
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
| GET | `/api/orders?from=&to=&customer=&payment_method=&production_status=&q=&plate_number=&order_number=&company_id=&limit=` | — | **200** `{"items": [{"id", "order_number", "order_date", "customer", "company", "cities", "plate_count", "total", "payment_method", "production_status", "is_possible_duplicate", "matched_plates"}]}`, newest first (`order_date`, `created_at`, `id`, as the old /records list); `customer` is `requested_by`, `company` the name of the company it belongs to or `null`, `company_id` keeps a company and everyone who belongs to it, `cities` the distinct cities of its plates, `is_possible_duplicate` true when any plate is flagged; with `plate_number`, `matched_plates` lists the plates the lookup matched, each `{"id", "plate_number", "plate_type", "quantity", "city"}`, otherwise `[]`; **400** `invalid_filter` |
| GET | `/api/orders/{order_id}` | — | **200** `{"id", "order_number", "order_date", "requested_by", "receipt_type", "receipt_number", "payment_method", "tracking_number", "client_order_number", "delivery_date", "payment_date", "dispatched_by", "received_by", "notes", "is_voided", "customer", "plates", "plate_count", "total", "production_status", "events", "delivery", "declarations"}`: the point-of-sale header; `is_voided` true when any plate is voided; `customer` `null` without `customer_id`, otherwise `{"id", "name", "type", "document_type", "document_number", "document_relation", "phone", "email", "address", "neighborhood", "municipality", "company", "billing"}` (`company` `{"id", "name"}` or `null`, `billing` as the customer's); every plate by id, voided ones included, `{"id", "plate_type", "plate_number", "plate_to", "quantity", "city", "reason", "vehicle_brand", "unit_price", "is_voided", "is_plate_annulled", "is_batch_replacement", "is_possible_duplicate", "ownership_card_id", "card_transit_license"}` (`unit_price` whole pesos or `null`); `events` and `delivery` as `GET /api/production-orders/{order_id}` answers them; `declarations` the linked ones by id, `[{"id", "status"}]`. Needs `records.view`; **404** `not_found` |
| POST | `/api/orders` | `{"order_date", "order_number"?, "requested_by", "receipt_type"?, "receipt_number"?, "payment_method"?, "tracking_number"?, "client_order_number"?, "delivery_date"?, "payment_date"?, "dispatched_by"?, "received_by"?, "notes"?, "customer": {"type"?, "document_type"?, "document_number"?, "document_relation"?, "phone"?, "email"?, "address"?, "neighborhood"?, "municipality"?, "parent_customer_id"?}, "lines": [{"line_type", "plate_type"?, "plate_number"?, "plate_to"?, "quantity"?, "city"?, "reason"?, "vehicle_brand"?, "unit_price"?}], "declaration_id"?, "customer_pedido_id"?, "confirm_order_duplicate"?, "confirm_duplicate"?, "confirm_new_customer"?, "replace"?}` (`OrderCreate`; dates `YYYY-MM-DD`, `unit_price` whole pesos, `line_type` one of `placa`, `rango`, `reposicion`, `anulada_orden`, `muestra`, `placa_anulada`) | Needs `orders.capture` and `X-Requested-With`. Saves the order through `service.create_order`, the one order save flow (a line with a blank `plate_type` is skipped, so the point of sale refuses one first; the first failing check answers), and commits. **201** the created order exactly as `GET /api/orders/{order_id}` answers it. **400** `invalid_body` (not a JSON object or not matching the schema); **400** `invalid_fields` (`FieldErrorResponse`) with the first failing check: `fields.declaration_id` «La declaración indicada no existe.», `fields.customer_pedido_id` for an unknown or open customer pedido, or one sent with `declaration_id` or `replace` («Un pedido de cliente no se puede guardar junto con una declaración ni reemplazar otro pedido.»), `customer.parent_customer_id` (the company of a new customer; ignored for a stored one), `customer.document_type` and `customer.document_number` together (not asked when the customer's company has a document), `order_date`, `requested_by`, `payment_method` «Elige una forma de pago.», `lines.<i>.<field>` for a line (`i` the 0-based position in `lines`; `city`, `plate_number`, `plate_to`), `lines` «Agrega al menos una placa.»; **409** `customer_document_exists` (`CustomerDocumentExistsResponse`, `error.customers: [{"id", "name", "company"}]`, `company` the `{"id", "name"}` the new one could belong to or `null`) for a new customer whose document another one outside its company has, unless `confirm_new_customer`; **409** `order_number_exists` (`OrderNumberExistsResponse`, `error.orders: [{"id", "order_number", "order_date", "customer"}]`) unless `confirm_order_duplicate`; **409** `duplicate_plates` (`DuplicatePlatesResponse`, `error.plates: [{"plate_number", "orders"}]`, `orders` empty for a plate only repeated in the body) unless `confirm_duplicate`, the declaration's own plates exempt; **409** `declaration_unusable` (`DeclarationUnusableResponse`) for a pending, rejected, already attended or not yet notarized declaration, with `error.attended_order` `{"id", "order_number"}` when it was attended (also by another save that attended it during this one), otherwise `null`; nothing is saved; **409** `customer_pedido_unusable` (`CustomerPedidoUnusableResponse`) for a returned or already attended customer pedido (also when another save attended it during this one), with `error.attended_order` when attended; nothing is saved; **409** `order_delivered` when `replace` would delete an order delivered with a signature. `replace` replaces every order with that number, with no collision or duplicate check. A missing `order_number` is a `400` on its field. With `SIIGO_TRANSFERS_ENABLED` on the API assigns the number instead: the one sent is ignored, the next one of `order_number_counter` is taken in the same transaction, `order_number_exists` never happens, `replace` and an ALISTAMIENTO `requested_by` are `400` `invalid_fields`, and without the counter the answer is **409** `order_number_not_configured` with nothing saved. With `declaration_id` the declaration is linked to the id of the created order in the same transaction; with `customer_pedido_id` the customer pedido is locked first and then attended by it in the same transaction (`production_order_id`, `attended_at`, `attended_by` the signed-in user), so one customer pedido becomes exactly one order. Logs `order created: user=<username> order_number=<n> plates=<lines>` (or `order replaced: ...`) |
| PUT | `/api/orders/{order_id}` | `{"order_date", "order_number", "requested_by", "is_voided", "receipt_type"?, "receipt_number"?, "payment_method"?, "tracking_number"?, "client_order_number"?, "delivery_date"?, "payment_date"?, "dispatched_by"?, "received_by"?, "notes"?, "lines": [{"id"?, "plate_type"?, "plate_number"?, "plate_to"?, "quantity"?, "city"?, "reason"?, "vehicle_brand"?, "unit_price"?, "is_plate_annulled"?}]}` (`OrderUpdate`; an optional header field left out is cleared; a line without `id` is a new plate) | Needs `orders.capture` and `X-Requested-With`. Saves the whole order through `service.update_order` (the `/orders` panel's *Editar*), and commits. **200** the saved order exactly as `GET /api/orders/{order_id}` answers it. A plate missing from `lines` is deleted (`[]` keeps the order with no plates); `is_voided` applies to every plate; `requested_by` may point the order to another customer but never changes a customer's data; `unit_price` is ignored for an existing plate (it keeps its price, or takes the current tariff when its type changes) and a new plate without one takes the current tariff; a new plate that already exists is flagged, never blocked. **400** `invalid_body` (not a JSON object or not matching the schema); **400** `invalid_fields` (`FieldErrorResponse`) with the first failing check and nothing saved: `requested_by`, `order_date`, then per line (`i` the 0-based position in `lines`) `lines.<i>.id` «Esta placa no pertenece a esta orden. Recarga la página e intenta de nuevo.» or «Esta placa está repetida. Recarga la página e intenta de nuevo.», `lines.<i>.plate_type` «Elige el tipo de placa.» (blank on a line with `id`; a new line with a blank type is skipped), `lines.<i>.plate_number`, `lines.<i>.plate_to`; **404** `not_found`. Logs `record saved: user=<username> order_id=<id> order_number=<n>` |
| DELETE | `/api/orders/{order_id}` | — | Needs `records.delete` and `X-Requested-With`. Deletes the order through `service.delete_order` (the `/orders` panel's *Eliminar pedido*), and recalculates the inventory. **204** empty: its plates and production history are deleted, a linked declaration is kept and unlinked. **404** `not_found`; **409** `order_delivered` «Este pedido ya se entregó con firma; no se puede eliminar.» for an order with a signed delivery, active or voided |
| GET | `/api/orders/export.xlsx?from=&to=&customer=&payment_method=&production_status=&q=&plate_number=&order_number=&company_id=` | — | Needs `records.view` (`orders.capture` alone gets **403**, even with a lookup). **200** every matching order (no limit; `limit` is ignored), `attachment` `pedidos_<from>_<to>.xlsx` (a missing `from` is `inicio`, a missing `to` today in Colombia), `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`: one sheet, a header row `Fecha`, `Orden`, `Cliente`, `Ciudad`, `Placas`, `Total`, `Forma de pago`, `Estado de producción`, `Posible duplicado`, `Empresa`, then one row per order in list order: the date as a date, the cities joined with `, `, plates and total as numbers, a blank payment method when there is none, the status's Spanish label, `Sí`/`No`; every text cell is written as a literal string, so a value starting with `=` is never a formula; **400** `invalid_filter` |
| GET | `/api/orders/settings` | — | Needs `orders.capture`. **200** `{"assigns_order_number": bool}`: whether the API assigns the number of a new order (`SIIGO_TRANSFERS_ENABLED`) |
| GET | `/api/orders/cities` | — | Needs `orders.capture`. **200** `{"items": ["CALI", ...]}`: every accepted city (`cities.CITIES`), the ones on saved plates first, most used first: the suggestions of the point of sale's *Ciudad*. A city outside the list is a `400` on its field |
| GET | `/api/orders/companies` | — | Needs `records.view`. **200** `{"items": [{"id", "name"}]}`: the customers other customers belong to, by name (the *Empresa* filter of `/orders`) |

`/export.xlsx`, `/cities` and `/companies` never reach the detail: `{order_id}` only takes an integer.

**Order draft and plate lookup endpoints** (`app/orders/drafts_api.py`,
models in `app/orders/schemas.py`, logic in `app/orders/drafts.py`; the
lookup is the *Buscar por archivo* panel of the Next.js `/orders`).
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
| POST | `/api/order-drafts` | multipart `file`, or JSON with exactly one of `{"declaration_id": int}` and `{"customer_pedido_id": int}` | Needs `orders.capture`. **200** `{"header", "customer_id", "customer", "lines", "notices", "existing_orders", "declaration_id", "exempt_plates", "customer_pedido_id"}`, every key always present: `header` the order-level fields of `POST /api/orders`, `customer` and each of `lines` the fields of its `customer` and `lines` (dates `YYYY-MM-DD`, `quantity` an integer, `unit_price` whole pesos), `null` for what is unknown; once the nulls are filled in, `{...header, customer, lines, declaration_id, customer_pedido_id}` is a `POST /api/orders` body. `customer_id` is the stored customer the order is for (the declaration's linked customer, otherwise the customer whose canonical name matches `header.requested_by`), `null` when it isn't stored yet. `notices` say in Spanish what to complete, each `{"field", "message"}`: `field` is a key of the save's field errors (`order_number`, `order_date`, `requested_by`, `payment_method`, `lines.<i>.plate_type`, `lines.<i>.city`, `i` the 0-based index of the line), or `null` when it concerns no single field; a problem on several lines gives one notice per line. From a file: `unit_price` is always `null`, `existing_orders` are the orders with exactly that number (`[{"id", "order_number", "order_date", "customer"}]`, `[]` when it could not be read), `declaration_id` and `customer_pedido_id` are `null` and `exempt_plates` is `[]`. From a declaration: one line per card with the current tariff when its type has one, `existing_orders` is `[]` and `exempt_plates` are its cleaned plates, which `POST /api/orders` does not count as duplicates. From a customer pedido (`to_attend` only, see "Customer pedido staff endpoints"): the stored customer by id, the pedido's payment method, its `P-` number as `client_order_number`, today's date, one line per pedido line with the current tariff when its type has one, `order_number` left for staff (a notice), `existing_orders` and `exempt_plates` `[]`. With `SIIGO_TRANSFERS_ENABLED` on no source has an `order_number` notice and `existing_orders` is always `[]`; a file's number still comes in `header.order_number`, for reference. **400** `invalid_body` (any other body: both ids, neither, or one that is not an integer); **404** `not_found` for an unknown declaration, or an unknown or open customer pedido; **409** `declaration_unusable` (`DeclarationUnusableResponse`) for a pending, rejected, already attended or not yet notarized one, with `error.attended_order` `{"id", "order_number"}` when attended, otherwise `null`; **409** `customer_pedido_unusable` (`CustomerPedidoUnusableResponse`, the same shape) for a returned or already attended customer pedido, with `error.attended_order` when attended |
| POST | `/api/plate-lookups` | multipart `file` | Needs `records.view`. **200** `{"items": [{"plate_number", "orders": [{"id", "order_number", "order_date", "customer", "production_status"}]}]}`: one item per distinct real plate (`is_real_plate`), cleaned, in document order, with both ends of a range; `orders` are those holding it on a plate that is not voided (`find_orders_for_plate`'s rule), each once, `[]` when none. The header may be unreadable; a pedido with no real plate gives `"items": []`. A request that is not multipart has no file: **400** `invalid_file` |

**Plates endpoints** (`app/orders/plates_api.py`, models in
`app/orders/schemas.py`, rules in `app/orders/service.py`): the duplicates
review as JSON, behind the Next.js `/orders/duplicates` screen. Every endpoint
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

**Review case endpoints** (`app/orders/review_cases_api.py`, rules in
`app/orders/review_cases.py`): the doubtful data of the same screen. Every
endpoint needs `duplicates.review` and carries `Cache-Control: no-store`; the
writes also need `X-Requested-With`. A write names the case by `key` and
`fingerprint`: **404** `not_found` when the case is gone, **409**
`review_case_changed` when its data changed.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/review-cases` | — | **200** `{"items": [{"key", "fingerprint", "kind", "value", "hint", "is_postponed", "plate_id", "orders", "customers"}]}`, without the accepted ones, the postponed last. `kind` is `invalid_order_number`, `repeated_order_number`, `unknown_city`, `plate_quantity`, `shared_document` or `invalid_phone` |
| GET | `/api/review-cases/cities` | — | **200** `{"items": ["CALI", ...]}`: the cities a correction accepts |
| PUT | `/api/review-cases/decision` | `{"key", "fingerprint", "decision": "accepted" \| "postponed" \| null}` | **204**; `null` removes the decision |
| POST | `/api/review-cases/correction` | `{"key", "fingerprint", "target_id"}` and the fields of its kind: `order_number`, `city`, `quantity` (with `city` if wanted), `phone` or `document_number` (`null` clears these two) | **204**, logged with its user; **400** `invalid_fields` with the message by field, or `invalid_body` for a field or row of another case. A customer's data also needs `customers.manage` (**403**) |

**Declaration file endpoints** (`app/declarations/api.py`, path models in
`app/declarations/schemas.py`). The downloads of a declaration, over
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
| GET | `/api/declarations/{declaration_id}/photos.zip` | — | **200** every photo of the declaration, `attachment` `declaracion-<id>-fotos.zip`, `application/zip`, with the entries (`cedula-frente`, `cedula-atras`, `tarjeta-N-PLACA-frente|atras|placas-usadas`, each with its file's extension; files gone from disk skipped); **404** `not_found` when no photo is left |

**Public declaration endpoints** (`app/declarations/public_api.py`, models in
`app/declarations/schemas.py`): what the Next.js `/declaracion` form reads
and sends, with **no login**. The submission runs the pipeline of
`app/declarations/submission.py`. Every answer,
errors included, carries `Cache-Control: no-store`, `X-Content-Type-Options:
nosniff`, `Referrer-Policy: same-origin` and `X-Frame-Options: DENY`. Both
answer **503** `unavailable` "El formulario no está disponible por ahora.
Acércate al mostrador de INGSE." while the form is switched off (see "Public
routes"); the Next.js form then shows that message.

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/public/declaration-form` | — | **200** `{"form_token", "turnstile_site_key", "document_types", "reasons", "vehicle_types", "cities", "max_plates_by_type", "max_cards", "data_policy": {"title", "paragraph_1", "paragraph_2_parts"}, "marketing": {"statement", "choice_yes", "choice_no"}}`: a fresh form token, the Turnstile site key (`null` when not set: draw no widget), the options (`vehicle_types` without `ORNAMENTAL`) and the legal text of `app/declarations/service.py` |
| POST | `/api/public/declarations` | `multipart/form-data` with the fields and files of the public form (see "Public declaration form"); up to 40 MB | **201** `{"received": true}`, the same for a declaration with or without alerts and for a honeypot hit (which stores nothing): it never carries an id, status or alert. Refusals, in the order of the checks: **403** `missing_requested_with`; **503** `unavailable`; **413** `payload_too_large`; **400** `invalid_form_token` (missing, invalid, sent too fast or expired: ask for a new form token); **400** `turnstile_failed` (reset the widget); **429** `rate_limited` (20 submissions from the IP in the last hour); **400** `invalid_fields`; **500** `internal_error` when saving fails. A refusal leaves no row and no file |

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
These endpoints manage staff only: a portal user is never listed and
answers 404 (see "Customer portal users endpoints").

| Method | Path | Body | Answers |
|---|---|---|---|
| GET | `/api/users` | — | **200** `{"items": [user]}`: every staff user, active or not, by id |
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

Only these routes respond without an access token: `/healthz`
(plus `/static`), the public declaration form's JSON API
(`/api/public/declaration-form` and `/api/public/declarations`), the JSON auth routes `/api/auth/login`,
`/api/auth/refresh`, `/api/auth/logout`, `/api/auth/password-reset` and
`/api/auth/password` (`/api/auth/me` answers 401 without an access token). The allowlist test
`tests/api/test_public_routes.py` walks
`app.url_map` and fails if any other route answers 200 to an
anonymous request; adding a public route requires editing its list on purpose.
The login page `/login`, `/password-reset`, `/set-password` and the
declaration form `/declaracion` are public too, but they are Next.js screens behind the proxy, not Flask routes.

`/api/public` switches itself off: without Turnstile keys
(nor `TURNSTILE_BYPASS`) it responds 503, so production exposes nothing until the owner configures
Cloudflare. `app/main.py` sets `MAX_CONTENT_LENGTH` to 12 MB for the whole app (the
pedidos of `POST /api/order-drafts` need it); `POST /api/public/declarations` raises it to
40 MB for the photos, and a larger body gets the 413 `payload_too_large`.

### Public declaration form

The form is the Next.js screen `/declaracion` (`docs/FRONTEND.md`, "Public
declaration form"); this is the contract it sends to
`POST /api/public/declarations`. This form is **only for people who declare for themselves** ("1 to 1"
procedure): it is not for gestores. A separate public endpoint is planned for
gestores; the service (`app/declarations/service.py`), the database and the `/declarations`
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
form in `max_plates_by_type` of `GET /api/public/declaration-form`. The **total of plates** is shown
summed and read-only; it is never typed or sent.

Cards carry no data from another owner: the declarant is the owner or
possessor of all of them. If someone sends `acting_as = GESTOR` by hand, the server
rejects it as a normal validation error (400 `invalid_fields` on `acting_as`,
before saving files): "Este formulario es solo para
personas que declaran por sí mismas…" ("This form is only for people who declare for themselves…"), and never calls `submit_declaration`. Any
`card_<i>_owner_*` fields that arrive are ignored. **The form has no
file field** for the notarized document: a card whose reason is PÉRDIDA shows
a note that INGSE hands the document over at the counter to be authenticated
at a notary. The received page repeats the notice generically, without
revealing status.

**What happens on submit:** all declarations arrive «Por revisar»
(`pending_review`), whether or not they have alerts. Submitting does not create customers or ownership
cards: the point of sale reviews the declaration in `/declarations` and, when
approving it, the customer and the cards are created. The sender always sees the same
page («Recibimos tu declaración», "We received your declaration"), with no status or alerts.

Per-IP limit: `MAX_SUBMISSIONS_PER_IP_PER_HOUR` = 20 (single constant in
`app/declarations/submission.py`), counted on the stored declarations of
the IP.

POST fields (`multipart/form-data`): `form_token`, `website` (honeypot),
`cf-turnstile-response`, `acting_as`, `declarant_<field>`, `signature` (PNG data
URL), `accept_terms`, `accept_data_policy`, `marketing_consent` and, for each card with index `i`:
`card_<i>_plate_number`, `_transit_license`, `_engine_number`,
`_chassis_number`, `_vehicle_type`, `_registered_in`, `_vehicle_brand`,
`_reason`, `_plate_quantity`, `_plates_lost` (`1` when ticked) and the photos
`_front`, `_back` and `_used_plates` (not sent when `_plates_lost` is); the
declarant's photos are `declarant_id_front` and `declarant_id_back`. The person fields are `name`, `document_type`,
`document_number`, `address`, `neighborhood`, `municipality`, `phone`, `email`.

The indices are set by the browser and can end up **sparse** (0, 2, 5) when
cards are removed; the server reads those that arrive, in numeric order. A
submission with more than `MAX_CARDS` distinct indices is rejected (400, before building anything or saving files),
and so is one without any card. A non-numeric quantity
is converted to 0 so that validation rejects it.

## Flow 1 — Upload an order (PDF or Excel) and save it as a new order

```mermaid
sequenceDiagram
    actor U as Usuario
    participant B as Navegador (/orders/new)
    participant D as POST /api/order-drafts
    participant PE as pedido_upload.py (pdf_extract / xlsx_extract)
    participant O as POST /api/orders
    participant I2 as app/orders/service.py
    participant DB as db/ / Postgres

    U->>B: drops the order (PDF or Excel) on Cargar pedido
    B->>D: multipart file
    D->>PE: read_uploaded_pedido(bytes)
    PE-->>D: ParsedPedido (header + lines)
    D->>DB: find_orders_by_number, get_customer_by_name
    D-->>B: draft (+ notices, existing_orders, customer_id)
    B-->>U: asks before replacing typed data, fills the form
    U->>B: reviews/corrects and "Guardar pedido"
    B->>O: OrderCreate
    O->>I2: create_order(conn, draft)
    I2->>DB: insert_order + insert_plate (x N)
    I2->>DB: recalc_inventory
    DB-->>O: commit
    O-->>B: 201 the order (toast)
```

## Flow 2 — Re-upload the PDF of an old order: detect and merge/replace

```mermaid
sequenceDiagram
    actor U as Usuario
    participant O as POST /api/orders
    participant I2 as app/orders/service.py
    participant DB as db/ / Postgres

    U->>O: save (order_number already exists)
    O->>DB: find_orders_by_number(order_number)
    DB-->>O: 1 or more existing orders
    O-->>U: 409 order_number_exists: dialog with<br/>Guardar de todas formas / Reemplazar
    alt Reemplazar (merge)
        U->>O: save again (replace: true)
        O->>I2: replace_order(conn, order_number, rows)
        I2->>DB: delete_order (for each match)
        I2->>DB: insert_order + insert_plate (new data)
        I2->>DB: recalc_inventory
        DB-->>O: commit
    else Save as new anyway
        U->>O: save again (confirm_order_duplicate: true)
        O->>I2: process_rows(conn, rows)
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
