DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: yes

## Summary
- Accepted a first slice: staff create portal users directly, list a customer's portal users, and turn them on or off.
- Email invitations, accepting an invitation, password reset by email and their rate limits are left for a follow-up issue.
- The reason for the split: invitations and reset need an email address on the portal user, and `users` has no email column yet. That needs a migration and a schema decision of its own, and the full issue is too much auth code to review well in one PR.
- Dependencies #170 (EmailSender) and #171 (customer role, `customer_id`, `must_change_password`, `account_tokens`) are already on `main`.

## Scope
Build the staff-side account endpoints under `/api/customers/{id}/users`. Each needs `customers.manage` and follows the API conventions in the issue (CSRF header, the JSON error shape, `Cache-Control: no-store` like the rest of the customers API):

- `GET /api/customers/{id}/users` returns `{"items": [...]}` with the customer's portal users (users whose `customer_id` is this customer): id, username, active, created date, must-change-password flag and last successful login (from `login_attempts`, null if none). `404` for an unknown customer.
- `POST /api/customers/{id}/users` takes `{username, temporary_password}` and creates an active user with the `customer` role, `customer_id` set and `must_change_password = true`. Answers `201` with the user.
  - Eligibility: the customer must be of type `GESTOR`, `EMPRESA` or `TRÁNSITO` and have both a document type and a document number. Otherwise `409` `customer_not_eligible`. A missing document gets "Este cliente necesita tipo y número de documento antes de tener acceso al portal." and a wrong type gets a short Spanish message in the same tone saying which customer types can have portal access.
  - Username and password are validated the same way the staff users admin (`/api/users`) validates them. A username that is already taken answers `409` with a Spanish message.
  - The new user can log in, and is held by the existing `must_change_password` gate until it sets its own password through `PUT /api/auth/me/password`.
- `PATCH /api/customers/{id}/users/{user_id}` takes `{active}` and turns the user on or off. A user that does not belong to this customer, a staff user included, answers `404`, so these endpoints can never touch staff accounts. Turning a user off ends its sessions (revokes its refresh tokens), as deactivating a staff user does today.
- Log lines record who created or changed a portal user, with no passwords in them.
- Tests in `tests/api/`: direct creation for an eligible customer (`must_change_password` true, `customer` role, can log in and is blocked until it changes the password), `409` for a customer without a document and for a `CLIENTE`, duplicate username `409`, list and PATCH (including `404` for another customer's user or a staff user), `401` without a token, `403` without the permission and for a portal token, `404` for an unknown customer, `400` for an invalid body.
- Regenerate `openapi.json` and the frontend client, and update `docs/CUSTOMER_PORTAL.md` (and `docs/WEB.md` if it lists the endpoints) to say what exists now.

Left out, for a follow-up issue:
- `POST /api/customers/{id}/invitations`, `POST /api/auth/invitations/{token}`, `POST /api/auth/password-reset` and `/password-reset/{token}`, the invitation and reset emails, the 20/day and 5/hour/20-per-IP rate limits, and pending invitations in the GET list. These need somewhere to store the portal user's email (a `users.email` column, or an email on `account_tokens`), and a plan for the pending user, because `account_tokens.user_id` is NOT NULL and `users.username` is required and unique.
- The screens (already out of scope in the issue).

## Why
The base this needs is already merged: `app/migrations/0023_portal_accounts.sql` adds `users.customer_id`, `must_change_password`, `account_tokens` and the `customer` role, and `app/shared/email.py` provides `EmailSender`. But `users` has no email column (only `customers.email` exists in `init.sql`), so invitations and reset by email can't be built without a new migration. Doing that together with two token flows and three rate limits would make one very large auth PR. Direct creation needs no schema change and is useful on its own: staff can give a customer access today.
