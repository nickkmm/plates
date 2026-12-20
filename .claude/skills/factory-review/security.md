# Lens: security

What can go wrong in plates. A finding needs a path in the change.

- **Permissions.** Every new or changed `/api` route has the right
  `permission_required` (`app/shared/auth.py`, catalog in
  `app/auth/permissions.py`). Portal routes are `@portal_required` and every
  customer-side query is filtered by `customer_id` (`app/portal/`).
- **CSRF.** State-changing `/api` requests require
  `X-Requested-With: XMLHttpRequest` (`docs/WEB.md`, "JSON API").
- **Login.** Password hashing, the token cookies (`app/auth/login.py`) and the
  login limits (`app/auth/login_limit.py`) are never weakened or logged.
- **Public endpoints** (`/api/public`, the declaration form): Turnstile, the
  anti-spam, upload size and type limits, and no way to read or change another
  customer's data.
- **Personal data** (names, ID numbers, phones, emails, plate numbers): kept
  out of logs, Sentry events and error responses, and collected only with the
  data-policy authorization (Ley 1581).
- **SQL** is always parameterized (psycopg placeholders, `sql.Identifier`),
  never built with f-strings from input. Uploaded file names never reach a
  path or storage key unsanitized (`app/shared/storage.py`).
- **Never committed:** `.env`, SSH keys, `dozzle_users.yml`, `data/`, real
  business spreadsheets.
- **New dependencies** the spec didn't ask for.
