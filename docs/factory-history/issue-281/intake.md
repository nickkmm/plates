DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Portal users get an email as their username, an invitation by email to set their first password, and a password reset by email from the login page.
- No migration: the email is `users.username` and the links use the existing `account_tokens` table.
- Portal users leave `/api/users`.
- An existing portal user whose username is not an email keeps signing in; it has no reset by email.

## Scope
- **Sign in**: a value with an `@` is trimmed and lowercased before the lookup and before the attempts limit, so the limit counts every spelling together. A value without `@` works as today. The login page says that a customer signs in with their email.
- **Creating a portal user with a temporary password** stays, and now asks for a valid email. Staff usernames keep their rule (no `@`).
- **Invitation**: staff with `customers.manage` invite an email for an eligible customer. It creates the user with an unusable random password and a single-use link that expires, and tries to email it. The answer carries the link once, and whether the email was sent; a sending failure or missing SMTP configuration does not undo the invitation. An email already in use is a 409.
- **Pending users** are marked in the customer's portal users list. Staff can send the invitation again, which invalidates the earlier links. Turning a pending user off invalidates its links.
- **Accepting**: a public page opened from the link asks for the new password twice. A used, expired, replaced or unknown link, or an inactive user, gets one same answer. After it the person signs in normally.
- **Password reset**: a public page linked from the login page asks for the email. The answer is always the same, including its timing as far as is practical. Only active portal users that already accepted get the email. The link opens the same kind of page; using it ends every session of the user.
- **Limits**: both flows answer 429 past a limit.
- **Users API**: portal users are not listed, and reading or editing one there is a 404.

Left out: a `users.email` column, password reset for staff, reading PDF pedidos in the portal, loading customer data, and setting the SMTP credentials in production (a person does it).

## Why
The pieces exist: `account_tokens` (migration `0023`) has no code using it, `app/shared/email.py` sends through SMTP, and `app/auth/portal_accounts.py` creates the users. The author settled how a pending user is stored and that the email is the username, so nothing blocks it. It is high risk because it adds public endpoints that set passwords.
