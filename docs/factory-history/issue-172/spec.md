# Staff create and manage a customer's portal users directly

> Issue #172: Create portal accounts: direct users, email invitations and password reset

## Summary
- Intake rescoped #172 to its first slice: staff list a customer's portal users, create one directly (username + temporary password) and turn one on or off, under `/api/customers/{id}/users`.
- Email invitations, invitation acceptance, password reset by email and their rate limits are out: `users` has no email column yet, so they need a migration and a follow-up issue.
- No schema change: migration `0023_portal_accounts.sql` already added `users.customer_id`, `users.must_change_password`, the `customer` role and `login_attempts`.
- The new blueprint lives in `app/customers/` (customers may import `app.auth`, not the other way round). The users SQL stays in `app/auth/`, behind a small auth module the customers API calls.
- The work adds API tests, regenerates `openapi.json` and the typed client, and updates the docs.

## Context
- **Dependency rule.** `app/customers/__init__.py`: "app.customers imports app.shared and app.auth only". `app/auth/__init__.py`: app.auth imports no other domain package. `app/auth/api.py` already reads `app.customers.service.get_customer` for `/api/auth/me`. That is existing drift, and this job must not add more. So the new endpoints go in `app/customers/` and reach `users` only through `app/auth/` code. No SQL on `users`, `user_roles` or `login_attempts` may be written outside `app/auth/repository/`.
- **Customers API** (`app/customers/api.py`): an `APIBlueprint` with `url_prefix="/api/customers"` and the `customers` tag. `WRITE_PERMISSION = "customers.manage"`. It has an `after_request` hook that sets `Cache-Control: no-store`. Request bodies are declared for the contract only, through `bp.components_schemas[...]` plus `openapi_extensions={"requestBody": ...}`, and are validated by hand, so a bad body answers `400 invalid_body`. Errors come from `app/shared/api.py` (`error_response`, `field_error_response`, `http_error_response`). Models live in `app/customers/schemas.py`, and `CustomerPath` already exists there. `app/customers/service.py` holds the customer rules and `get_customer(conn, id)`. `CustomerRecord` has `type`, `document_type` and `document_number`. The vocabularies are `CUSTOMER_TYPES = ("TRÁNSITO", "EMPRESA", "GESTOR", "CLIENTE")` in `app/shared/normalize.py`, and `type` may be null.
- **Users API, the pattern to mirror** (`app/auth/users_api.py`):
  - It validates with `app/auth/service.py`: `USERNAME_RE`, `MSG_BAD_USERNAME`, `PASSWORD_MIN_LENGTH`, `MSG_SHORT_PASSWORD`, and `MSG_DUPLICATE_USERNAME` "Ese usuario ya existe.".
  - It hashes with `werkzeug.security.generate_password_hash`.
  - It catches `psycopg.errors.UniqueViolation` and answers `409 username_exists`.
  - On deactivation it revokes refresh tokens with `refresh_tokens.revoke_user(conn, user_id)` (`app/auth/refresh_tokens.py`).
  - It logs `current_app.logger.info("user created: by=%s user=%s ...")`.
  - `app/auth/service.py` is validation only and never writes.
- **Users SQL** (`app/auth/repository/users.py`):
  - `UserRecord` already carries `customer_id` and `must_change_password`.
  - `create_user(conn, *, username, password_hash, roles, active, assigned_by)` inserts no `customer_id` or `must_change_password`.
  - `update_user(conn, user_id, *, active)` and `set_must_change_password` exist.
- **Login attempts** (`app/auth/repository/login_attempts.py`): `login_attempts(username, ip, succeeded, attempted_at)` has naive UTC timestamps and an index on `(username, attempted_at)`.
- **Portal gate** (`app/shared/auth.py`): `permission_required` refuses a token with a customer id (`cid`) with `403 portal_user`, and refuses a flagged user with `403 password_change_required`. `PUT /api/auth/me/password` (`app/auth/api.py`) clears the flag. `tests/api/test_portal_accounts.py` shows how a portal user and `customer` role are set up in tests, and how the `cid` and forced change are asserted.
- **Wiring:** `app/main.py` registers each blueprint with `app.register_api(...)`. The contract test is `tests/api/test_openapi.py`, and test helpers are `tests/api/_helpers.py` (`XHR`, `api_login`, `api_post`). Admin credentials are `TEST_USERNAME`/`TEST_PASSWORD`. The production user (`PRODUCCION_*`) lacks `customers.manage`.
- **Docs:**
  - `docs/WEB.md` has the customers endpoint table (around line 414) and the "Users endpoints" table.
  - `docs/CUSTOMER_PORTAL.md` has "Accounts", "API (sketch)" and "Security".
  - `docs/ARCHITECTURE.md` and `docs/DOMAINS.md` describe the domains.
  - `CLAUDE.md` has the `app/customers/` bullet.

## Requirements
1. **Auth-side portal account functions.** Add the portal-user operations to `app/auth/`, as a new module `app/auth/portal_accounts.py`. It may write but never commits; the caller commits, as in `refresh_tokens.py`. It provides:
   - `list_portal_users(conn, customer_id)`: the users whose `customer_id` is this customer, ordered by id, each with its last successful login.
   - `create_portal_user(conn, *, customer_id, username, temporary_password, created_by)`: validates the username with `USERNAME_RE` and the password length with `PASSWORD_MIN_LENGTH`, reusing the messages of `app/auth/service.py`. It then creates an active user with exactly the `customer` role, `customer_id` set, `must_change_password = true` and the werkzeug hash of the password, and returns it. A duplicate username surfaces as a distinct error the API turns into 409.
   - `set_portal_user_active(conn, *, customer_id, user_id, active)`: returns None (the API answers 404) when the user doesn't exist or its `customer_id` is not this customer, staff users included. It sets `active` and revokes the user's refresh tokens when an active user is turned off.

   The SQL goes in `app/auth/repository/`:
   - `create_user` gains optional `customer_id` and `must_change_password` keywords with defaults that keep current callers unchanged.
   - A new `list_users_for_customer` query.
   - A last-successful-login query over `login_attempts`: max `attempted_at` with `succeeded`, per username, null if none.
2. **Eligibility rule** in `app/customers/service.py`: a function that returns None for a customer of type `GESTOR`, `EMPRESA` or `TRÁNSITO` with both `document_type` and `document_number` set, or the Spanish message otherwise. The type is checked first.
   - Wrong or empty type: "Solo los clientes de tipo GESTOR, EMPRESA o TRÁNSITO pueden tener acceso al portal. Cambia el tipo del cliente si corresponde."
   - Missing document: "Este cliente necesita tipo y número de documento antes de tener acceso al portal."
3. **New blueprint** `app/customers/portal_users_api.py`: an `APIBlueprint` with `url_prefix="/api/customers"` and the `customers` tag, registered in `app/main.py`. Every endpoint is `@permission_required("customers.manage")` and answers `Cache-Control: no-store`. Routes stay thin: read input, call the customers service and `app.auth.portal_accounts`, return a schema.
   - `GET /api/customers/{customer_id}/users` returns **200** `{"items": [portal user]}`, and **404** `not_found` for an unknown customer. A portal user is `{"id", "username", "active", "created_at", "must_change_password", "last_login_at"}`, where `last_login_at` is an ISO 8601 datetime or null. Never a password hash.
   - `POST /api/customers/{customer_id}/users` takes `{"username", "temporary_password"}` and returns **201** with the created portal user.
     - The username is stripped before validation and storage.
     - **400** `invalid_body`: not a JSON object, a missing key, a non-string value or an unknown key (a strict, `extra="forbid"` model).
     - **400** `invalid_fields`: `fields.username` gets the users API message, and `fields.temporary_password` gets "La contraseña debe tener al menos 10 caracteres.".
     - **404** `not_found` for an unknown customer.
     - **409** `customer_not_eligible` with the eligibility message. Eligibility is checked before the username and password.
     - **409** `username_exists` "Ese usuario ya existe.".
   - `PATCH /api/customers/{customer_id}/users/{user_id}` takes `{"active": bool}`, required, strict, `extra="forbid"`. It returns **200** with the stored portal user.
     - **400** `invalid_body`.
     - **404** `not_found` for an unknown customer, an unknown user, a user of another customer or a staff user.
     - Turning an active user off revokes its refresh tokens in the same transaction. Turning a user on doesn't check eligibility again.
   - All writes need `X-Requested-With: XMLHttpRequest`. The shared check already answers **403** `missing_requested_with` without it.
   - Spanish `invalid_body` message in the customers API tone, for example "No pudimos leer los datos del usuario. Recarga la página e intenta de nuevo."
4. **Models** in `app/customers/schemas.py`: `PortalUserOut`, `PortalUserList`, `PortalUserCreate` and `PortalUserUpdate`, plus a path model with `customer_id` and `user_id`. The two request bodies are declared in `components_schemas` the way `CustomerUpdate` is.
5. **Logging:** an info line on create (`portal user created: by=<staff username> customer=<id> user=<username>`) and on PATCH (`portal user updated: by=... customer=... user=... active=...`). No password, hash or token in any log line.
6. **Tests:** a new file `tests/api/test_customer_portal_users_api.py` using `clean_db`/`db_conn` and the helpers in `tests/api/_helpers.py`. It covers every acceptance criterion below that names a test.
7. **Contract:** regenerate `openapi.json` with `python -m app.openapi_export`, and `frontend/src/lib/api/schema.d.ts` with `cd frontend && npm run gen:api`. Commit both.
8. **Docs:**
   - `docs/WEB.md`: add the three endpoints to the customers API section, with body, answers and messages in the existing table style, and note the separate module.
   - `docs/CUSTOMER_PORTAL.md`: "Accounts" and "API (sketch)" say direct creation, the list and the active toggle exist now, and invitations and email reset are still to come.
   - `docs/DOMAINS.md`: the new auth functions and customers rule, if it lists the domain functions.
   - `docs/ARCHITECTURE.md`: no change unless it names the customers modules.
   - `CLAUDE.md`: the `app/customers/` bullet mentions the portal users API (`portal_users_api.py`).

## Acceptance criteria
1. Create a `GESTOR` customer with document type and number. `POST /api/customers/{id}/users` as admin with `{"username": "muva.ops", "temporary_password": "temporal12345"}` answers 201 with `active: true`, `must_change_password: true` and `last_login_at: null`. In the database the user has `customer_id = id` and roles exactly `["customer"]`. Test in `tests/api/test_customer_portal_users_api.py`.
2. The created user logs in through `POST /api/auth/login` and gets 200 with `must_change_password: true`. A staff endpoint answers 403. After `PUT /api/auth/me/password`, `GET /api/auth/me` shows `must_change_password: false`, and `GET /api/customers/{id}/users` then shows a non-null `last_login_at`. Test.
3. `POST` for an `EMPRESA` customer without a document number answers 409 `customer_not_eligible` with "Este cliente necesita tipo y número de documento antes de tener acceso al portal.". For a `CLIENTE` with a document, and for a customer with no type, it answers 409 `customer_not_eligible` with the type message. No user is created in any of these cases. Test.
4. `POST` with a username already taken, including a staff username such as `TEST_USERNAME`, answers 409 `username_exists`. Test.
5. `POST` with a bad username (`"a"`) answers 400 `invalid_fields` on `username`. A short password answers 400 `invalid_fields` on `temporary_password`. A missing key, a number for `username` or an unknown key answers 400 `invalid_body`. Test.
6. `GET /api/customers/{id}/users` lists only that customer's portal users, ordered by id, never staff users and never another customer's users. It answers 404 for an unknown customer. Test.
7. `PATCH /api/customers/{id}/users/{user_id}` with `{"active": false}` answers 200 with `active: false`, and the user's refresh tokens are revoked: a refresh with its old cookie fails, or `refresh_tokens` rows are revoked. The user can no longer log in. `{"active": true}` turns it back on. Test.
8. `PATCH` answers 404 for another customer's portal user, for a staff user's id and for an unknown id. It answers 400 `invalid_body` for `{}`, `{"active": "no"}` and `{"active": null}`. Test.
9. Every endpoint answers 401 without a token, 403 `forbidden` as the production user (no `customers.manage`) and 403 `portal_user` with a portal user's token. POST and PATCH answer 403 `missing_requested_with` without the header. Every response has `Cache-Control: no-store`. Test.
10. `openapi.json` contains `/api/customers/{customer_id}/users` and `/api/customers/{customer_id}/users/{user_id}`, and `frontend/src/lib/api/schema.d.ts` contains `PortalUserOut`. Check with `grep`, and with `tests/api/test_openapi.py` and `npm run gen:api:check`, both in checks.
11. `grep -rn "FROM users\|INTO users\|UPDATE users\|login_attempts" app/customers` finds nothing.
12. `docs/WEB.md` and `docs/CUSTOMER_PORTAL.md` describe the three endpoints, and `CLAUDE.md` names `app/customers/portal_users_api.py`.

## Out of scope
- `POST /api/customers/{id}/invitations`, `POST /api/auth/invitations/{token}`, `POST /api/auth/password-reset` and `/password-reset/{token}`, any invitation or reset email, `account_tokens` writes, and pending invitations in the GET list.
- The rate limits (20 invitations per customer per day, 5 resets per account per hour, 20 per IP per hour).
- Any migration or schema change, including a `users.email` column.
- Every screen: no frontend code beyond the regenerated `schema.d.ts`.
- Changing a portal user's password, username or roles from these endpoints, deleting portal users, and staff setting a portal user's password through `/api/users`.
- Hiding portal users from `/api/users` or changing that API's behaviour.
- Moving the existing `app.auth.api` → `app.customers.service` import.

## Assumptions
- **The endpoints live in `app/customers/portal_users_api.py`, with the user writes in `app/auth/portal_accounts.py`.** The documented dependency rule lets customers import auth but not the reverse, and users SQL must stay in auth.
- **The type check runs before the document check, and an untyped customer gets the type message.** A `CLIENTE` can never be eligible, so asking it for a document first would mislead staff.
- **Eligibility is checked only on create, not when re-activating.** Intake asked for the rule on creation only, and blocking re-activation after a customer edit would be a product decision.
- **The request body has no `temporary_password_confirm`.** The issue defines `{username, temporary_password}` and staff hand the password over themselves; only the minimum length rule applies.
- **New portal users hold only the `customer` role.** It grants `portal.pedidos`, the only portal permission.
- **`last_login_at` comes from `login_attempts` by username** and is shown as stored (naive UTC, serialized ISO 8601). That table is the only record of logins.
- **POST checks for a 404 customer first, then eligibility (409), then the field rules (400).** Staff learn first that the customer can't have access at all.
- **A deactivated user's current access token stays valid until it expires.** This matches deactivating a staff user today.
