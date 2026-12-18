VERDICT: PASS

## Summary
- The Flask app moves to `app/main.py` as a JSON-only API; `app/web/`, Jinja, Flask-WTF, the Flask session, `POST /logout` and `/api/auth/logout/continue` are removed.
- No security control was weakened: `SECRET_KEY` and `JWT_SECRET` startup checks, `COOKIE_SECURE`, `MAX_CONTENT_LENGTH`/`MAX_FORM_MEMORY_SIZE`, `init_api` and the `X-Requested-With` check on `/api` writes are all kept.
- Dropping Flask-WTF is safe: the only non-`/api` state-changing route (`POST /logout`) is deleted, and `/healthz` (GET) is the only route outside `/api/`, pinned by a new test.
- Every HTTP error now answers the fixed JSON body with `Cache-Control: no-store`. That leaks less than the old HTML pages did.
- No secrets, `.env`, data files or new dependencies in the diff (one dependency removed).

## Findings
None.

## Notes
- `app/main.py`: `app.secret_key` is still set from `SECRET_KEY`. The anti-spam form token (`app/declarations/submission.py:170,329`, via `current_app.secret_key`) still signs with it, so the public form's anti-spam protection still works. The comment and `.env.example` now say this correctly.
- `app/shared/api.py` `_handle_http_error`: 500 is still registered on `InternalServerError` and not on `Exception`, so Sentry and Flask still log unhandled errors. Responses show only the fixed Spanish message, never the exception text.
- `app/shared/auth.py` `_refuse()`: dropping `session.clear()` is harmless because nothing reads the Flask session any more. A stale legacy session cookie is now inert.
- `app/auth/api.py` `refresh_continue`: the open-redirect guard on `next` is unchanged. The fallback is now the literal `"/"`, which is safe.
- Logout revocation is still covered by `POST /api/auth/logout`, which is what the front end calls. Removing `logout/continue` leaves no path that clears cookies without revoking the refresh token.
- Follow-up, already out of scope here: the non-`/api` redirect branch of `_refuse()` and `refresh/continue` stay until the cookie-path task.
