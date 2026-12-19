# Portal accounts: customer link, cid token claim, forced password change, login rate limit

> Issue #171: Add portal users: customer link, customer role, portal tokens and login rate limit

## Summary
- Adds the account base of the customer portal: `users.customer_id`, `users.must_change_password`, the `account_tokens` and `login_attempts` tables, the `customer` role and the `portal.pedidos` permission, in migration `0023_portal_accounts.sql` (0021 and 0022 are taken).
- Access tokens of portal users carry a `cid` claim; `permission_required` refuses them with `403 portal_user`, and a new `portal_required` admits only them (never a staff admin).
- A `must_change_password` flag, carried in the token, blocks every protected endpoint with `403 password_change_required` until the new `PUT /api/auth/me/password` succeeds.
- Login is limited per username in the app (15 failures in 15 minutes lock it; a success resets the count) and per IP in plates-proxy (nginx, 10 requests/min, burst 10), as the owner decided on the issue.
- No screens: the password-change UI and the creation of portal users are the next task.

## Context
- **Token**: `app/shared/tokens.py` issues and decodes the HS256 access JWT (`sub`, `username`, `perms`, `iat`, `exp`) into the frozen dataclass `AccessClaims`. `issue_access_token(user_id, username, perms, now)` is called only from `app/auth/login.py::set_token_cookies`.
- **Request check**: `app/shared/auth.py` decodes the cookie once per request (`_load`, cached on `flask.g`) and exposes `current_user()`, `signed_in_user()`, `has_permission()`, `@authenticated` (only `/api/dashboard`) and `@permission_required(*codes)` (every other protected route; it sets `required_permissions` on the wrapper). No database read. Errors come from `app/shared/api.py` (`error_response(status, code, message)`, `http_error_response`, `HTTP_ERRORS` already has a 429 `rate_limited` entry).
- **Login flow**: `app/auth/login.py` (`authenticate`, `sign_in`, `refresh`, `sign_out`, cookie helpers) behind `app/auth/api.py` (`POST /login`, `POST /refresh`, `POST /logout`, `GET /me`; bodies in `app/auth/schemas.py`: `LoginRequest`, `LoginResponse`, `UserOut`, `MeResponse`, `MeUser`). `refresh` reloads the user from the database, so new user fields reach refreshed tokens through `UserRecord`.
- **Users SQL**: `app/auth/repository/users.py` (`UserRecord`, `_SELECT_COLUMNS`, `get_user_by_username`, `get_user_by_id`, `set_user_password`); refresh tokens in `app/auth/refresh_tokens.py` (`issue`, `revoke_user`) and `app/auth/repository/refresh_tokens.py`. Password rules: `app/auth/service.py::validate_password` (`PASSWORD_MIN_LENGTH = 10`, `MSG_SHORT_PASSWORD`).
- **Catalog**: `app/auth/permissions.py::PERMISSIONS` (ordered tuple) and `effective_permissions` (admin gets every code). `tests/test_schema_migrate.py::TestPermissions::test_permissions_table_matches_permissions_catalog_exactly` compares `SELECT code, label FROM permissions ORDER BY sort_order` with `PERMISSIONS`. `customer_pedidos.review` already has `sort_order` 15 (migration `0022`, `init.sql`), so `portal.pedidos` at 14 goes **before** it in the tuple.
- **Schema**: `init.sql` (roles/permissions seed ~lines 105-185, `users` ~190, `schema_migrations` list ending with `0022_customer_pedidos.sql`); migrations `app/migrations/0015_roles_and_permissions.sql`, `0017_permissions.sql`, `0019_refresh_tokens.sql` and `0022_customer_pedidos.sql` show the idempotent style (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`, guarded `DO` blocks). Test tables: `TABLES` in `tests/conftest.py` (line ~160), `_APP_TABLES`, `_SEEDED_ROLES` and `_SEEDED_ROLE_PERMISSIONS` in `tests/test_schema_migrate.py`, plus a "safe to apply twice" test per migration (e.g. `test_0022_customer_pedidos_sql_is_safe_to_apply_twice_directly`).
- **Customers**: `app/customers/repository/customers.py::get_customer` exists; `app/customers/service.py` has no single-customer read yet. `app/customers` does not import `app/auth`.
- **Client IP**: `app/declarations/antispam.py::client_ip(request)` reads `X-Real-IP` then `remote_addr`; `app/auth` must not import `app/declarations`.
- **Proxy**: `deploy/nginx/nginx.conf` (plates-proxy; `location /api/` passes to `$web`), checked statically by `tests/test_nginx_conf.py` (`test_pages_go_to_next_and_only_the_api_to_flask` currently asserts only `/api/` and `=/healthz` go to `$web`; `_locations()` parses `location ... { ... }` bodies without nested braces). Described in `docs/ARCHITECTURE.md`, "Deployment", "In-stack proxy" paragraph.
- **Front end**: `frontend/src/features/auth/components/login-screen.tsx` shows `ApiError.message` for any non-401 failure, so the app's 429 message reaches the user without a front-end change.
- **Tests**: `tests/core/test_auth.py` exercises the decorators on a standalone Flask app with tokens it issues (`tests/api/_helpers.py::set_access_token`); `tests/api/test_auth_api.py` covers the auth endpoints; `tests/api/test_token_flow.py`, `tests/core/test_tokens.py` cover tokens.
- **Docs**: `docs/DATABASE.md` ("Columns per table", `users` at ~392), `docs/WEB.md` ("Roles and permissions (`app/shared/auth.py`)"), `docs/CUSTOMER_PORTAL.md` ("Data model"), `docs/ARCHITECTURE.md`.

## Requirements

### Schema
1. New migration `app/migrations/0023_portal_accounts.sql`, idempotent (safe to apply twice), with a header comment in the style of `0019`/`0022`:
   - `users.customer_id INTEGER REFERENCES customers(id)` (nullable; null = staff), added with `ADD COLUMN IF NOT EXISTS`, plus an index on it.
   - `users.must_change_password BOOLEAN NOT NULL DEFAULT false`.
   - Table `account_tokens`: `id SERIAL PK`, `user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `kind TEXT NOT NULL` (`invitation`/`password_reset`, no CHECK, validated in Python by the next task), `token_hash TEXT NOT NULL UNIQUE`, `expires_at TIMESTAMP NOT NULL`, `used_at TIMESTAMP`, `created_by INTEGER REFERENCES users(id) ON DELETE SET NULL`, `created_at TIMESTAMP NOT NULL DEFAULT now()`; index on `user_id`.
   - Table `login_attempts`: `id SERIAL PK`, `username TEXT NOT NULL`, `ip TEXT`, `succeeded BOOLEAN NOT NULL`, `attempted_at TIMESTAMP NOT NULL DEFAULT now()`; indexes on `(username, attempted_at)` and `(ip, attempted_at)`.
   - Role `customer` (label `Cliente`, `is_system = true`); permission `portal.pedidos` "Crear y enviar pedidos desde el portal", `sort_order` 14; `role_permissions` row (`customer`, `portal.pedidos`) only (not admin's informational rows).
2. `init.sql` reaches the same end schema (columns in `CREATE TABLE users`, the two tables, the role, permission and grant in the existing seed blocks) and lists `('0023_portal_accounts.sql')` in `INSERT INTO schema_migrations`.
3. `app/auth/permissions.py::PERMISSIONS` gains `("portal.pedidos", "Crear y enviar pedidos desde el portal")` between `users.manage` and `customer_pedidos.review`.
4. `tests/conftest.py` `TABLES` adds `account_tokens` and `login_attempts`; `tests/test_schema_migrate.py` adds them to `_APP_TABLES`, adds `customer` to `_SEEDED_ROLES` and `_SEEDED_ROLE_PERMISSIONS`, and adds a `test_0023_portal_accounts_sql_is_safe_to_apply_twice_directly` test like the 0022 one.

### Tokens and the request check
5. `UserRecord` (and `_SELECT_COLUMNS`) carries `customer_id: int | None` and `must_change_password: bool`.
6. `app/shared/tokens.py`: `issue_access_token` takes keyword arguments `customer_id: int | None = None` and `must_change_password: bool = False`; it writes `cid` (int) only when `customer_id` is not None and `pwc: true` only when the flag is true. `decode_access_token` accepts tokens without them (tokens issued before the deploy stay valid), rejects an ill-typed `cid` (not an int, or a bool) or `pwc` (not a bool) with `InvalidTokenError`, and `AccessClaims` gains `customer_id: int | None` and `must_change_password: bool`. Update the module docstring.
7. `app/auth/login.py::set_token_cookies` passes the user's `customer_id` and `must_change_password` to the token, on login and on refresh. A staff user (null `customer_id`) never gets `cid`.
8. `app/shared/auth.py`:
   - `@permission_required`: after the 401 check, a token with `must_change_password` answers `403` `password_change_required`; then a token with `cid` answers `403` `portal_user`, whatever its permissions; then the existing permission check.
   - `@authenticated`: after the 401 check, the same `password_change_required` and `portal_user` refusals (`/api/dashboard` is a staff endpoint).
   - New `@portal_required`: 401 without a valid token, `403 password_change_required` when flagged, `403` (`forbidden`) unless the token has `cid` **and** `portal.pedidos` in its permissions; it calls the view with the keyword argument `customer_id` taken from the token only. An admin (no `cid`) is refused even though it holds every permission. It sets `required_permissions = ("portal.pedidos",)` on the wrapper like `permission_required`.
   - The Spanish messages: `portal_user` "Esta cuenta es del portal de clientes y no puede abrir esta sección." and `password_change_required` "Debes cambiar tu contraseña antes de continuar." (constants in `app/shared/auth.py`). Update the module docstring.

### Forced password change
9. `LoginResponse` gains `must_change_password: bool` (login and refresh both return it).
10. `GET /api/auth/me` stays open to flagged users and portal users; `MeResponse` gains `must_change_password: bool` (from the token) and `customer: {id, name} | null` (new model, e.g. `MeCustomer`). For a token with `cid` the name is read through a new `app/customers/service.py::get_customer(conn, customer_id)` wrapping the repository's `get_customer` (no SQL on `customers` inside `app/auth`); staff tokens get `customer: null` with no database read. `POST /api/auth/logout` is unchanged and stays open to flagged users.
11. New `PUT /api/auth/me/password`, body `{current_password, new_password}` (Pydantic model, strict, `extra="forbid"`, declared in the contract):
    - 401 without a valid access token; open to flagged users and portal users (it is not behind `permission_required`).
    - 400 `invalid_body` for a missing/ill-typed body; 400 `invalid_fields` (`field_error_response`) with `current_password`: "La contraseña actual no es correcta." when it does not match, or `new_password`: the existing `MSG_SHORT_PASSWORD` when it fails `validate_password(new, new)`.
    - On success, in one transaction: store the new hash (`generate_password_hash`, as `/api/users` does), set `must_change_password = false`, revoke every refresh token of the user (`refresh_tokens.revoke_user`) and issue a new one; answer 200 with `LoginResponse` and fresh cookies (`set_token_cookies`), so this browser stays signed in and every other session must sign in again. Log the change (user id, never the password).
    - A repository function sets the flag (e.g. `set_must_change_password(conn, user_id, value)`, or extend `set_user_password` with a keyword).
12. Nothing in this task sets `must_change_password = true` (the next task does).

### Login rate limit (app, per username)
13. Constants in one place, `app/auth/login_limit.py` (new module): `LOGIN_MAX_FAILURES = 15`, `LOGIN_WINDOW = timedelta(minutes=15)`, `MSG_TOO_MANY_ATTEMPTS = "Demasiados intentos. Espera 15 minutos o pídele a un administrador que revise tu cuenta."`, and the function deciding whether a username is locked. SQL for `login_attempts` goes in `app/auth/repository/` (new `login_attempts.py`, exported from `app/auth/repository/__init__.py`): insert one attempt, and count a username's failures since `max(now - LOGIN_WINDOW, its latest successful attempt)`.
14. `POST /api/auth/login` (after body validation, with the stripped username): if the username has `>= LOGIN_MAX_FAILURES` failures in that window, answer `429` `too_many_attempts` with `MSG_TOO_MANY_ATTEMPTS` **without checking the password**, and record the attempt as failed. Otherwise check the credentials and record the attempt with `succeeded` true or false. Unknown usernames are counted the same way. Timestamps are naive UTC (`utc_now()`).
15. The attempt records the client IP. Move `client_ip` from `app/declarations/antispam.py` to `app/shared/` (e.g. `app/shared/api.py::client_ip`) and keep `antispam.client_ip` importing it, so `tests/core/test_antispam.py` still passes. The app keeps no per-IP limit.
16. Refresh, logout, me and every other endpoint neither record nor check attempts. The login endpoint's contract lists the 429 response.

### Login rate limit (plates-proxy, per IP)
17. `deploy/nginx/nginx.conf`: in `http`, a `map $request_method $login_limit_key` (`POST` → `$http_x_real_ip`, default `""`) and `limit_req_zone $login_limit_key zone=login:10m rate=10r/m;`; in `server`, `location = /api/auth/login { limit_req zone=login burst=10 nodelay; limit_req_status 429; proxy_pass $web; }`, with a comment saying why it is loose (a branch's staff share one public IP) and that the key is the client address the shared nginx passes on. Never `$remote_addr` (`test_client_address_is_never_rewritten`).
18. `tests/test_nginx_conf.py`: allow `= /api/auth/login` in the list of locations that go to `$web`, and add a test that it holds `limit_req zone=login burst=10 nodelay` and `limit_req_status 429`, that the zone is keyed on the POST-only map of `$http_x_real_ip` at `rate=10r/m`.
19. `docs/ARCHITECTURE.md`, "In-stack proxy" paragraph: one or two sentences on the login limit.

### Contract and docs
20. Regenerate `openapi.json` (`python -m app.openapi_export`) and `frontend/src/lib/api/schema.d.ts` (`cd frontend && npm run gen:api`) and commit both. Fix any front-end type error the new fields cause (no new UI).
21. `docs/DATABASE.md`: the two new `users` columns, sections for `account_tokens` and `login_attempts` (purpose, columns, indexes, that `kind` is validated in Python, that old `login_attempts` rows are not pruned yet), the new role/permission wherever roles and permissions seeds are listed, and the diagram if it lists `users` relations.
22. `docs/WEB.md`, "Roles and permissions": portal users and `cid`, `portal_user`, `@portal_required`, the `customer` role, `must_change_password` and `PUT /api/auth/me/password`, the login limits (app per username, nginx per IP), and `customer` in `/api/auth/me`. Also the module docstrings of `app/main.py` (the public/protected endpoint list) and `app/auth/api.py`.
23. `docs/CUSTOMER_PORTAL.md`: the status line and "Data model" say `users.customer_id`, the `customer` role and `portal.pedidos` now exist; "Security" notes the login limits as implemented. `CLAUDE.md` needs no change unless a new module is worth a word in the `app/auth/` bullet (`login_limit.py`).

### Tests
24. `tests/core/test_tokens.py`: `cid`/`pwc` round trip; absent for staff; ill-typed values rejected; an old token without them still decodes.
25. `tests/core/test_auth.py` (standalone app): a token with `cid` and the route's permission gets `403 portal_user` from `permission_required` and `authenticated`; `portal_required` passes the token's `customer_id` to the view, refuses an admin token (every permission, no `cid`) and a `cid` token without `portal.pedidos` with 403; a `pwc` token gets `403 password_change_required` from all three.
26. `tests/api/test_auth_api.py` (or a new `tests/api/test_portal_accounts.py`), against the real app and database, with a portal user created in the test (a `customers` row, a `users` row with `customer_id`, role `customer`, and `portal.pedidos` also granted on a role that has `records.view`, or the user also holding `point_of_sale`):
    - its login sets a token with `cid`, and `GET /api/orders` answers `403 portal_user`; `GET /api/auth/me` returns `customer {id, name}`; refresh keeps `cid`; a staff login's token has no `cid` and `me` returns `customer: null`.
    - a user with `must_change_password = true`: login returns `must_change_password: true`; `GET /api/orders` answers `403 password_change_required`; `GET /api/auth/me` and `POST /api/auth/logout` work; `PUT /api/auth/me/password` with a wrong current password → 400 `invalid_fields` (`current_password`), with a short new password → 400 (`new_password`), without a token → 401, without the header → 403 `missing_requested_with`; with valid data → 200, `must_change_password: false`, after which `GET /api/orders` works for a role holding `records.view`, the old refresh token is rejected by `POST /api/auth/refresh`, and login with the new password succeeds.
    - rate limit: 15 failed logins for a username, then the 16th attempt with the **right** password answers 429 `too_many_attempts` with the Spanish message; 14 failures, then a success, then 14 more failures still lets the next login with the right password succeed (failures before a success no longer count); attempts older than 15 minutes (inserted with an old `attempted_at`) do not count; another username is not affected; `login_attempts` rows record `username`, `ip` (from `X-Real-IP`) and `succeeded`.
27. The catalog test passes unchanged with `portal.pedidos` (`tests/test_schema_migrate.py::TestPermissions`), and the schema tests cover migration vs `init.sql` for the new tables and columns.

## Acceptance criteria
1. `app/migrations/0023_portal_accounts.sql` exists; `init.sql` lists `0023_portal_accounts.sql` in `schema_migrations`; `pytest tests/test_schema_migrate.py` passes, including the new twice-apply test and the init-vs-migrations comparison with `account_tokens` and `login_attempts` in `_APP_TABLES`.
2. `pytest tests/test_schema_migrate.py -k permissions_table_matches` passes and `app/auth/permissions.py` contains `portal.pedidos`.
3. A test logs in as a portal user and gets `403` with `error.code == "portal_user"` on `GET /api/orders`, even though one of the user's roles holds `records.view`.
4. A test calls a `@portal_required` route with an admin token and gets 403, and with a portal token gets 200 with the token's customer id passed to the view.
5. A test shows a flagged user gets `403 password_change_required` on `GET /api/orders` until `PUT /api/auth/me/password` succeeds, after which the same request is 200; `GET /api/auth/me` and `POST /api/auth/logout` work while flagged.
6. A test shows `PUT /api/auth/me/password` rejects a wrong current password and a short new password with 400, revokes the previous refresh token, and returns `must_change_password: false`.
7. A test shows the 16th login attempt for a username after 15 failures within 15 minutes answers 429 `too_many_attempts` with "Demasiados intentos. Espera 15 minutos o pídele a un administrador que revise tu cuenta.", even with the right password, and that a successful login before reaching 15 resets the count.
8. `GET /api/auth/me` returns `customer: {id, name}` for a portal user and `customer: null` for staff (test).
9. `deploy/nginx/nginx.conf` has the `login` `limit_req_zone` keyed on a POST-only map of `$http_x_real_ip` at `rate=10r/m` and `location = /api/auth/login` with `burst=10`, `nodelay`, `limit_req_status 429` and `proxy_pass $web`; `pytest tests/test_nginx_conf.py` passes with a test for it.
10. `openapi.json` contains `PUT /api/auth/me/password`, a 429 response on `POST /api/auth/login`, `must_change_password` in `LoginResponse` and `MeResponse`, and `customer` in `MeResponse`; `cd frontend && npm run gen:api:check` passes.
11. `docs/DATABASE.md` documents `users.customer_id`, `users.must_change_password`, `account_tokens` and `login_attempts`; `docs/WEB.md` describes `portal_user`, `portal_required`, `password_change_required`, `PUT /api/auth/me/password` and the login limits; `docs/ARCHITECTURE.md` mentions the nginx login limit; `docs/CUSTOMER_PORTAL.md` no longer says `users.customer_id` and the `customer` role are still to be added.
12. `grep -rn "from app.declarations" app/auth app/shared` finds nothing, and `app/auth` reads the customer name only through `app/customers/service.py` (no SQL on `customers` in `app/auth`).

## Out of scope
- Creating portal users, invitations, password resets, using `account_tokens` in code, sending email (next task).
- Any portal endpoint or screen, and any front-end screen or redirect for the forced password change (no account can be flagged yet).
- Setting `must_change_password` from `/api/users` or any admin flow.
- A per-IP counter in the app, or the issue's original 10-per-username / 30-per-IP numbers.
- Pruning old `login_attempts` rows; rate limiting refresh, invitations or line creation; limiting the current-password check of `PUT /api/auth/me/password`.
- Customer pedido tables (they exist since `0022`) and any change to `app/portal/`.
- Editing an applied migration, or `factory/checks.sh` / `factory/config.json`.

## Assumptions
- Migration number `0023`: intake rescoped it, `0021` and `0022` are taken.
- `portal.pedidos` keeps `sort_order` 14 and sits before `customer_pedidos.review` (15) in the catalog: the catalog test orders by `sort_order`, and 14 was left free for it.
- Claim names `cid` and `pwc`, both optional: the issue names `cid`; optional claims keep tokens issued before the deploy valid for their last 5 minutes.
- `@authenticated` (`/api/dashboard`) also refuses portal tokens: the dashboard is a staff screen and the issue says every staff endpoint.
- Order of checks: 401, then `password_change_required`, then `portal_user`/permission: a flagged user should be told to change the password first.
- Requests refused with 429 are recorded as failed attempts, so the lock lasts until 15 minutes pass without new attempts; this matches the message "Espera 15 minutos" and keeps "every attempt recorded".
- `PUT /api/auth/me/password` revokes all refresh tokens and issues a new one to the caller, which is "revoke the other ones" with the existing `revoke_user`; it answers 200 `LoginResponse` so the client gets the cleared flag at once.
- The new password only has to pass the existing length rule (no confirmation field in the body, no "different from current" rule): the issue says "same password rules".
- `GET /api/auth/me` reads the customer name from the database for portal users only, through `app/customers/service.py`: the name is not in the token and staff keep the DB-free `me`.
- `client_ip` moves to `app/shared/`: `app/auth` cannot import `app/declarations`, and both need the same trusted `X-Real-IP` rule.
- The nginx 429 body is nginx's default (not the JSON error shape); the login screen then shows its generic message. Kept simple because the per-IP limit is loose and rarely hit.
