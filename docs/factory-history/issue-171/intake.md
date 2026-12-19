DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: yes

## Summary
- Accepted: the portal account base (customer link, `customer` role, `cid` in the token, forced password change, login rate limit) as one PR.
- Small rescope: the migration number in the issue (`0021`) is already taken by `0021_order_deliveries.sql` and `0022_customer_pedidos.sql`, so it becomes the next free one (`0023_portal_accounts.sql`).
- Login limits follow your answer on the issue: 15 failed attempts per username in 15 minutes lock that username for 15 minutes, and the per-IP limit goes in plates-proxy (nginx), not in the app.
- Risk is high: a migration, the shared auth decorator every staff endpoint uses, and login itself.

## Scope
Build what the issue specifies, with these points made explicit:

- **Schema** (new migration `0023_portal_accounts.sql`, idempotent, same end schema in `init.sql` plus its version row, `docs/DATABASE.md`, `tests/conftest.py` `TABLES`, schema tests): `users.customer_id` (nullable FK to `customers`, null = staff), `users.must_change_password` (default false), tables `account_tokens` and `login_attempts` with the two indexes, role `customer` (label `Cliente`, system) and permission `portal.pedidos` ("Crear y enviar pedidos desde el portal", sort order 14) granted only to `customer`, also added to the catalog in `app/auth/permissions.py`.
- **Tokens**: the access token of a user with `customer_id` carries a `cid` claim; a staff user never gets one, also after a refresh. `permission_required` answers `403` `portal_user` to any token with `cid`, whatever permissions its role holds. A new `portal_required` requires `cid` and `portal.pedidos` and hands the handler the customer id from the token only; an admin (no `cid`) gets `403` there despite "every permission".
- **Forced password change**: login returns `must_change_password`; while it is true, every `/api` endpoint except `GET /api/auth/me`, `POST /api/auth/logout` and the new `PUT /api/auth/me/password` answers `403` `password_change_required`. `PUT /api/auth/me/password` (`{current_password, new_password}`) checks the current password, applies the existing password rules, clears the flag and revokes the user's other refresh tokens. The flag check must not add a database read to every request (carry it in the token, re-issued on the change).
- **Login rate limit, per username (app)**: every attempt at `POST /api/auth/login` is recorded in `login_attempts`. When a username has 15 failed attempts within 15 minutes, that username is locked for 15 minutes: login answers `429` with "Demasiados intentos. Espera 15 minutos o pídele a un administrador que revise tu cuenta." in the API's error shape, even with the right password. A successful login resets the counter (failures before it no longer count). Only failed logins count; refresh and the rest of the API are untouched. The limit, window and lock time are constants in one place. The app keeps no per-IP counter (the `ip` column is recorded for audit only).
- **Login rate limit, per IP (plates-proxy)**: in `deploy/nginx/nginx.conf`, a `limit_req` zone keyed on `$http_x_real_ip` (the client address the shared nginx passes on, not the proxy's), 10 requests per minute with a burst of 10, applied only to `POST /api/auth/login`, answering `429`. It is kept loose because all the staff of a branch share one public IP. Cover it in `tests/test_nginx_conf.py` and mention it in `docs/ARCHITECTURE.md`.
- `GET /api/auth/me` adds `customer {id, name}` for portal users (null for staff). Regenerate `openapi.json` and the typed client; update the auth section of `docs/WEB.md` and the "Data model" note in `docs/CUSTOMER_PORTAL.md`.
- Tests as in the acceptance criteria.

Left out (as the issue says, plus the issue's 10-per-username and 30-per-IP numbers, replaced by your decision): creating portal users and invitations, email, any portal screen. No front-end screen for the password change yet, since no account can have the flag set until the next task. Pruning old `login_attempts` rows is also left out; the indexes keep the window query cheap.

## Why
Dependency #169 is merged, and the code is ready for this: `app/shared/auth.py` decodes the access token once per request in `permission_required`, so the `cid` rejection and `portal_required` fit there, and `app/portal/` already holds the pedido tables (migration `0022`) that wait on `users.customer_id`. It is large but coherent, and splitting it would leave portal tokens without the staff-endpoint guard.

The login limits follow the decision you posted on this issue (15 per username with a 15-minute lock, reset on success; per IP in nginx), not the numbers in the issue body. Acceptance criterion 3 becomes: the 16th login for a username after 15 failures within 15 minutes answers 429, and a successful login before that resets the count.

## Questions
