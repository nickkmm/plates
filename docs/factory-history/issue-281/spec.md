# Portal invitations, password reset and email sign-in

> Issue #281: Add portal invitations and password reset by email

## Summary
Portal users sign in with an email. Staff invite them by email (or keep using a temporary password), and they can reset their password from the login page. Links use `account_tokens`; there is no migration.

## Context
- `app/auth/portal_accounts.py` creates portal users (`users.customer_id` set, role `customer`); `app/customers/portal_users_api.py` is its API; `app/auth/service.py` holds `USERNAME_RE`, the password rule and their messages.
- `app/auth/api.py` and `app/auth/login.py` are the login; `app/auth/login_limit.py` the per-username limit; `app/auth/refresh_tokens.py` the pattern for hashed tokens read with `FOR UPDATE`.
- `account_tokens` (`kind` `invitation`/`password_reset`, `token_hash`, `expires_at`, `used_at`, `created_by`) exists and no code uses it.
- `app/shared/email.py`: `get_email_sender().send(...)`, `EmailError`. `normalize_email` in `app/shared/normalize_fields.py` is the email rule.
- `deploy/nginx/nginx.conf` limits `POST /api/auth/login` per IP; `tests/test_nginx_conf.py` checks it. `plates-web` reads `.env` whole (`env_file`), so a new variable needs no compose change.
- Front end: `features/customers/components/portal-*.tsx` (*Acceso al portal*), `features/auth/` (`BrandFrame`, `LoginForm`), `features/account/` (`PasswordInput`, the password rules), route group `src/app/(auth)/`.
- `tests/api/test_public_routes.py` pins the public routes.
- UI references (21st.dev searches: forgot password form, set new password page, invite team member by email, pending invitations list, copy invite link): [Forgot Password Form](https://21st.dev/@cnippet-dev/components/v-form-11) (one field, one action, a way back), [New Password Form](https://21st.dev/@diarmuradi/components/new-password-1) (two fields with show/hide), [Invite Team Member Form](https://21st.dev/@cnippet-dev/components/v-form-13) and [Team Invitation](https://21st.dev/@kokonutd/components/team-invitation) (invite and pending rows). The repo's own login, forced password change and *Copia la contraseña ahora* box already have those structures, and are the pattern to follow.

## Requirements
1. **Email sign-in.** `POST /api/auth/login`: a trimmed username with an `@` is lowercased before the limit, the recorded attempt and the lookup. Without `@` nothing changes.
2. **Portal usernames are emails.** `POST /api/customers/{id}/users` takes `email` instead of `username`, normalized with `normalize_email` and lowercased; a bad one is `400 invalid_fields` on `email`. A duplicate is 409 `email_exists`. Staff usernames keep `USERNAME_RE`. Existing portal users with another username keep working.
3. **Links.** New `app/auth/account_links.py`: a 32-byte url-safe token, only its SHA-256 stored; an invitation lasts 7 days, a reset 1 hour. Issuing one expires the user's earlier unused links. The URL is `<PUBLIC_BASE_URL>/set-password#<token>`: in the fragment, so it reaches no server log. `PUBLIC_BASE_URL` is an environment variable, `https://placas.ingse.co` by default, never the request's Host.
4. **Invite.** `POST /api/customers/{id}/invitations` `{"email"}` → 201 `{"user", "link", "email_sent"}`, with `customers.manage` and the same eligibility check. The user is created and committed before the email is sent; an `EmailError` gives `email_sent: false`.
5. **Invite again.** `POST /api/customers/{id}/users/{user_id}/invitation` → 200, same body. 404 for a user of another customer or staff; 409 `invitation_not_pending` for an inactive user or one that isn't pending.
6. **Pending** = has an invitation and none was used. `PortalUserOut.invitation_pending` says so. Turning any portal user off expires their unused links.
7. **Set the password.** Public `POST /api/auth/password` `{"token", "new_password"}` → 204: under a row lock, stores the hash, clears `must_change_password`, marks the link used, expires the user's other links, revokes their refresh tokens and clears the caller's session cookies. A short password is `400 invalid_fields` and does not use up the link. Unknown, used, expired, replaced, or of an inactive user: the same 400 `invalid_link`.
8. **Ask for a reset.** Public `POST /api/auth/password-reset` `{"email"}` → always 204 for a well-formed body. An email goes only to an active, not pending portal user, sent in the background so the answer takes the same time.
9. **Limits.** Invitations (4 and 5 together): 30 per staff user per hour, then 429 `too_many_invitations`. Reset: at most 3 emails per user per hour, silently; and plates-proxy limits both public endpoints per IP with 429, as for the login.
10. **`/api/users`** lists only staff; reading, editing or setting the password of a portal user is 404.
11. **Logs** never hold a token, a link or a password.
12. **Screens** (Spanish; page pattern: the single-form account page of `BrandFrame`):
    - Login: the field is *Usuario o correo*, with a link *¿Olvidaste tu contraseña?* to `/password-reset`.
    - `/password-reset`: *Correo*, *Enviar enlace*, then one neutral confirmation. It says that INGSE staff ask an administrator instead.
    - `/set-password`: new password twice, *Guardar contraseña*, then *Iniciar sesión*. Without a token, or with `invalid_link`, it explains it and offers a new link.
    - *Acceso al portal*: *Correo* (prefilled with the customer's) with *Enviar invitación* as the main action and the temporary password as the alternative. After inviting, a box says whether the email went out and shows the link once with *Copiar* and *Listo*. A pending row shows *Invitación pendiente* and *Reenviar invitación*.
13. No `useEffect` in new files, no code comments. Regenerate `openapi.json` and the typed client. Update `docs/CUSTOMER_PORTAL.md`, `docs/WEB.md`, `docs/DOMAINS.md`, `docs/DATABASE.md`, `docs/FRONTEND.md`, `docs/LOCAL_DEVELOPMENT.md`, `docs/PRODUCTION.md` where they become wrong, and `.env.example`.

## Acceptance criteria
1. Signing in as ` Ana@Empresa.com ` works for `ana@empresa.com`, and failures under different capitals count together (API test).
2. Creating a portal user with a bad email is 400 on `email`; a repeated one is 409 (API test).
3. An invitation answers 201 with a link whose token isn't stored in the database, and records one email to that address containing the link (API test).
4. With a sender that raises `EmailError`, the invitation is still 201, with `email_sent: false` (API test).
5. An invited user can't sign in before using the link and can after; the link fails a second time with `invalid_link` (API test).
6. A replaced, expired, or deactivated user's link gives the same `invalid_link` body as an unknown one (API test).
7. A short password is 400 and the link still works afterwards (API test).
8. A reset for an unknown, staff, inactive or pending user answers exactly like a real one and sends nothing; for a real one it sends one email, and using it revokes the old sessions (API test).
9. The 31st invitation in an hour is 429, and a 4th reset sends no email (API test).
10. `/api/users` omits portal users, and GET, PATCH and PUT password on one are 404 (API test).
11. Both public endpoints are limited in `nginx.conf` (`tests/test_nginx_conf.py`) and listed in `PUBLIC_RULES`.
12. No log record holds the token (API test with `caplog`).
13. Vitest: login label and link, the reset confirmation, the set-password form with and without a token and with `invalid_link`, inviting with the email sent and not sent, and inviting again.

## Out of scope
`users.email`, reset for staff, reading PDFs in the portal, loading customers, and the SMTP credentials in production.

## Assumptions
- Invitation 7 days, reset 1 hour, 30 invitations an hour, 3 resets an hour: common values, kept as constants.
- `email_sent: true` means the mail server accepted it, not that it was delivered.
- After setting the password the person signs in, instead of being signed in by the link: it confirms they know the password.
- A user locked by failed attempts stays locked up to 15 minutes after a reset, as today.
