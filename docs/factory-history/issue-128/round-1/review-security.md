VERDICT: PASS

## Summary
- The Flask `GET`/`POST /login` and `login.html` are gone; the Next.js `/login` screen signs in through the existing `POST /api/auth/login`. No new endpoint, no new package, no schema change.
- Redirect targets stay safe: the front end uses `safeNextPath` (same rule as `is_safe_next`, with backslash and tab/newline handling), and Flask's `login_url()` url-encodes `next`, so it can't inject extra query parameters.
- `refresh_continue` still sanitizes `next` before passing it to `login_url`; `_refuse()` passes only the request's own path, as before.
- `login.conf` is an exact-match `location = /login` with `proxy_pass $front;` and no `proxy_set_header`, and a static test enforces that rule for every route file.
- No secrets, `.env`, `data/` or `*.xlsx` files are in the diff; the e2e credentials come only from env vars.

## Findings
None.

## Notes
- Login CSRF: the old HTML form carried a CSRF token. The API login replaces it with the required `X-Requested-With: XMLHttpRequest` header, which a cross-site form can't send without a CORS preflight. That protection is the same as before.
- `POST /api/auth/login` has no rate limit or lockout. That was already true of the API and of the removed Flask form, so this change doesn't make it worse. Now that this endpoint is the only way to sign in, an nginx `limit_req` on `/api/auth/login` would be worth a follow-up.
- The page treats any `authenticated` session status as a reason to call `window.location.replace(target)`, but `target` always goes through `safeNextPath` first, so this can't be used as an open redirect.
- `login/error.tsx` only logs to the browser console, and the API's 401 message is generic, so it doesn't reveal whether a username exists.
