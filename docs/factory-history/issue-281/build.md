STATUS: READY

# Build: Portal invitations, password reset and sign in by email

## Summary
Staff invite a customer's user by email from *Acceso al portal*; the person sets their password from a single-use link and signs in with their email. A portal user who forgot the password gets a reset link by email.

## Changes
- `app/auth/account_links.py`, `app/auth/repository/account_tokens.py`: single-use hashed links (invitation 7 days, reset 1 hour), limits, emails.
- `app/auth/api.py`, `schemas.py`, `service.py`: `POST /api/auth/password` and `/password-reset`; a username with an `@` is lowercased at login.
- `app/auth/portal_accounts.py`, `app/customers/portal_users_api.py`, `app/customers/schemas.py`: `email` in place of `username`, invite, invite again, `invitation_pending`.
- `app/auth/users_api.py`: staff only.
- `app/shared/email.py`, `app/auth/login.py`: background sending; customer emails no longer reach the logs (issue #170's security review asked for it before a caller was wired in).
- `deploy/nginx/nginx.conf`: per-IP limit on both public endpoints.
- Front end: `/password-reset`, `/set-password`, login label and link, the invitation flow in *Acceso al portal*, and both pages added to the paths that never redirect to `/login`.
- Contract, typed client, docs and `.env.example` (`PUBLIC_BASE_URL`) updated.

## Design plan
- Colour: existing tokens only; yellow for the one primary action of each public page, warning tint only when the email failed.
- Type: system stack, 24px/600 page titles, 14px secondary text.
- Layout: the login's `BrandFrame`, left-aligned 24rem column; in the panel, the form is replaced by the result box, then the list.
- Principle: the result of an invitation (sent or not, and the link) is the one emphasised element. No new decoration.
- Pattern: Form (auth variant) for both pages.

## Acceptance criteria
1. [x] Email sign-in and shared limit: `TestEmailSignIn`.
2. [x] Bad email 400, repeated 409: `test_customer_portal_users_api.py` (`test_taken_emails_are_409` and the validation tests).
3. [x] Invitation 201, link not stored, one email: `TestInvite::test_creates_a_pending_user_and_emails_the_link`.
4. [x] `email_sent: false`: `TestInvite::test_survives_an_email_that_cannot_be_sent`.
5. [x] Works once: `TestInvite::test_the_link_sets_the_password_once`.
6. [x] Same body for dead links: `TestInviteAgain::test_replaces_the_earlier_link`, `TestInvalidLinks`.
7. [x] Short password keeps the link: `TestInvite::test_a_short_password_does_not_use_up_the_link`.
8. [x] Neutral reset and session revocation: `TestPasswordReset`.
9. [x] 31st invitation 429, 4th reset silent: `test_the_31st_in_an_hour_is_429`, `test_the_4th_in_an_hour_sends_nothing`.
10. [x] `/api/users` staff only: `test_the_users_api_leaves_portal_users_out`.
11. [x] `tests/test_nginx_conf.py`, `tests/api/test_public_routes.py`.
12. [x] `test_no_log_record_holds_a_token_or_an_email`.
13. [x] `frontend/test/{login,account-links,portal-access}.test.tsx`.

## Validation
- `factory/bin/gate --quick` on the touched API, email, nginx and boundary tests: PASS (ruff, mypy, pytest).
- Front end: `lint`, `typecheck`, `gen:api:check` clean; vitest on the touched files and their callers passes.
- Not run: Playwright specs (edited for the new labels), a real SMTP send, and any browser check.

## UX audit
Scope: login form, /password-reset, /set-password, Acceso al portal. Profile: .ux-profile.md. Install root: .claude/skills/.
- Hard gate: 1 pass (tokens only); 2 pass (no modal); 3 n/a; 4 pass (no new destructive action; Desactivar keeps its undo); 5 pass, *Listo* is the existing dismiss label; 6 pass (`onTouched`); 7 n/a (no motion added); 8 pass (Form); 9 and 10 unproven.
- Domain skills: anti-slop, surfaces, forms, labels, verbs, errors, defaults (email prefilled), keyboard (focus moves to each result heading), loaders, empty-states: pass from code. icon-buttons, motion, transitions, reduced-motion: n/a, none added. colour-palette, typography, spacing, viewports: unproven.
- Fixes applied: none needed.
- Unproven, no browser in the factory: screenshots at 375 and 1280, light and dark, page overflow, 60-30-10.

## Log
### Round 1
Implemented spec.md. The existing `loginRedirectPath` would have sent invited people to `/login`; both pages are now in its public list.

### Round 2
- review-ux finding 1: the temporary password and the invitation are now separate state in `portal-access.tsx`. An open password box is never replaced: *Reenviar invitación* hides meanwhile, and a resend already on its way shows after *Listo*. Test: "keeps a new temporary password until Listo, even when a repeated invitation answers later".
- review-code notes: a malformed address such as `a@[b.co` is now an `EmailError`, so an invitation answers 201 with `email_sent: false` in place of a 500; switching between invitation and temporary password clears the earlier error banner.
- Left as they are: the NUL character 500 (login has it too) and the uncounted races in the hourly limits.
- For the person who merges: portal users with a plain username can't recover a password by email. The spec asks for it; turn the user off and invite them by email.
