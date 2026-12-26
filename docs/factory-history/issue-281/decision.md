ESCALATE

## Summary
Staff can invite a customer's user by email from *Acceso al portal*. The person sets their password from a single-use link, signs in with their email and can reset a forgotten password.

## Why
Round 2 passed CI and the four reviews with no findings, and the change stays inside the intake's scope. It touches login, access to personal data and email sending, so a person should look at it before it reaches production.

## Acceptance criteria
1. Email sign-in ignores capitals and shares one limit: met, `TestEmailSignIn`.
2. Bad email 400, repeated 409: met, `test_customer_portal_users_api.py`.
3. Invitation 201, token not stored, one email: met, `TestInvite`.
4. Email failure keeps the invitation: met, `TestInvite`.
5. The link works once: met, `TestInvite`.
6. Every dead link answers the same: met, `TestInvalidLinks`, `TestInviteAgain`.
7. A short password keeps the link: met, `TestInvite`.
8. The reset tells nothing and ends old sessions: met, `TestPasswordReset`.
9. Hourly limits: met, `TestInvite`, `TestPasswordReset`.
10. `/api/users` is staff only: met, `test_the_users_api_leaves_portal_users_out`.
11. Per-IP limits and public route list: met, `test_nginx_conf.py`, `test_public_routes.py`.
12. No token or email in the logs: met, `test_no_log_record_holds_a_token_or_an_email`.
13. Screens: met, vitest for login, both public pages and the panel.

`tests/api/test_account_links_api.py` (3 to 10 and 12, and 1) was run again for this decision: 23 passed.

## For the human
Recommendation: don't merge yet

- **Check:** on http://localhost:8090, open an eligible customer, invite an email, open the copied link, set a password and sign in. No browser has checked these screens. Locally the link starts with `https://placas.ingse.co` unless `PUBLIC_BASE_URL` is set, so replace that part with `http://localhost:8090`.
- **Before customers use it:** production needs `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `MAIL_FROM`. Without them the invitation link can still be copied and sent by WhatsApp, but no reset email arrives.
- **Know:** a portal user with a plain username can't recover a password by email, and `/users` no longer manages portal users. Turn the old user off and invite the person by email.
- There is no migration. Files to look at: `app/auth/account_links.py`, `app/auth/api.py`, `deploy/nginx/nginx.conf`.
