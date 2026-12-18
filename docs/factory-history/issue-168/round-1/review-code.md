VERDICT: PASS

## Summary
- Flask app moved to `app/main.py`; `app/web/`, `app/auth/routes.py`, Flask-WTF, the session, `/`, `POST /logout` and `logout/continue` are removed, as the spec asks.
- `_handle_http_error` now answers the JSON error for every path. The `X-Requested-With` check is still limited to `/api` writes.
- `web.Dockerfile` CMD is `app.main:app` and its comment is updated.
- Tests moved to `tests/api` and `tests/core`. The new `tests/api/test_app.py` pins the JSON 404 and the url_map. The full checks run passed (2510 tests).
- Grep checks for `app.web`, `app/web`, `flask_wtf`, `WTF_CSRF`, `render_template` and `session[` find nothing outside pycache and migrations.

## Findings
None.

## Notes
- `app/shared/api.py` module docstring: the first line is now longer than its neighbours after the edit. This is only a rewrap preference.
- `app/shared/auth.py` still uses `is_api_request` for the redirect branch. That is kept on purpose for the cookie-path task.
