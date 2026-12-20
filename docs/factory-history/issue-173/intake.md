DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted a first slice: the *Acceso al portal* section of the customer panel (list, *Crear usuario*, *Desactivar*/*Activar*), the forced password change page, and sending portal users to a `/portal` placeholder after login.
- Left out: *Invitar por correo*, `/invitation/[token]`, `/password-reset`, `/password-reset/[token]` and *¿Olvidaste tu contraseña?* on `/login`.
- Why: #172 was merged as the direct-creation slice only. There are no invitation or password-reset endpoints yet, and `users` has no email column, so those pages have no API to call.
- The slice is useful on its own: with it, staff can give a customer portal access today, and the person can sign in and set their own password.

## Scope
Build on the existing endpoints: `GET/POST /api/customers/{id}/users`, `PATCH /api/customers/{id}/users/{user_id}`, `GET /api/auth/me` and `PUT /api/auth/me/password`.

- **Customer panel (`/customers`), section *Acceso al portal***, shown only with `customers.manage` (`<Can>`):
  - The customer's portal users: username, state (active or inactive), last login (or none yet), and whether the user still has to change the temporary password. Covers the empty, loading and error states, and both one user and many.
  - *Crear usuario*: a form for username and temporary password. Field errors from the API (400 field errors, 409 `username_exists`) appear under the field. On success, the temporary password is shown once with a copy button, then never again.
  - *Desactivar* / *Activar* on each user, through the PATCH, with a success toast.
  - If the customer is not eligible (wrong type, or no document type or number), the section shows what is missing and links to the customer's edit form instead of the *Crear usuario* form. The front end may work this out from the customer's fields or use the API's 409 `customer_not_eligible` message, as long as the two always agree. The spec writer picks how.
- **Forced change**: while `/api/auth/me` says `must_change_password`, every page of the app sends the user to `/account/password`. That page has the current password, a new password and its confirmation, and calls `PUT /api/auth/me/password`. After success the user goes on to their home (`/portal` for a portal user, the usual home for staff). The page has no navigation to other screens.
- **Portal landing**: after login, a user with the `customer` role (`customer_id` set) goes to `/portal`, a placeholder page with a one-line Spanish message and a way to sign out. Portal users never see the staff shell or navigation, and a portal user who opens a staff route is sent to `/portal`. The API already refuses them.
- The front-end rules, UX copy rules and the review checklist in the issue apply: Storybook states, light and dark mode, `axe`, `loading.tsx`/`error.tsx` for the new routes.
- Tests: Playwright, staff create a user directly, then that user logs in, is forced to `/account/password`, cannot reach any other page until the change, and lands on `/portal` after it (acceptance criterion 2). Also the unit and component tests the touched code needs, plus acceptance criteria 4 to 7 as written.

Left out, for a follow-up issue once the backend exists:
- *Invitar por correo* (with *Copiar enlace* and the email-failed notice), `/invitation/[token]`, `/password-reset`, `/password-reset/[token]`, the *¿Olvidaste tu contraseña?* link, and acceptance criteria 1 and 3. These need `POST /api/customers/{id}/invitations`, `POST /api/auth/invitations/{token}`, the password-reset endpoints and somewhere to store a portal user's email. None of these exist yet (see "Accounts (still to come)" in `docs/CUSTOMER_PORTAL.md`).
- The pedido screens (already out of scope).

## Why
The direct-creation API this slice needs is on `main` (`app/customers/portal_users_api.py`), and so are the password change and the `must_change_password` gate (`app/auth/api.py`, `app/shared/auth.py`). The front end has nothing for any of it yet. Job 080 (#172) left invitations and reset out because `users` has no email column, and `app/` still has no invitation or reset endpoint, so the token pages can't be built here without also writing that backend. Risk is high because this changes where signed-in users can go (the forced change and keeping portal users out of staff screens).
