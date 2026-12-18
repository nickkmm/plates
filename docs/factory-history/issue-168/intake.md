DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written: this is Phase 6 of `docs/MIGRATION_PLAN.md`, and almost nothing still uses the Jinja layer.
- `app/web/` now holds only the app factory, three templates (403, 404, CSRF error), `navigation.py`, `csrf.py` and `helpers.py`. No API imports any of them.
- Risk is high because the change moves the gunicorn entrypoint (`web.Dockerfile`), removes CSRFProtect and the session, and every merge to `main` deploys.
- One catch: nginx still sends unknown paths to Flask (`location /`), so the spec has to say what a non-`/api` 404 answers once the HTML page is gone.

## Scope
Build what the issue lists, in one PR:
- Move the app creation from `app/web/app.py` to `app/main.py` (`app.main:app`), then delete `app/web/` completely: the templates, `navigation.py`, `csrf.py`, `helpers.py` (`format_cop` is only a Jinja filter now, so it goes), the context processor, the Jinja filters, the CSRF error handler and the `csrf.exempt(...)` calls.
- Delete `app/auth/routes.py` (Flask's `POST /logout`). Nothing in `frontend/src` calls it, because logout goes through `/api/auth/logout`.
- Remove the session config (`SESSION_COOKIE_*`, `WTF_CSRF_TIME_LIMIT`, and `PERMANENT_SESSION_LIFETIME` if it is set anywhere). Remove Flask-WTF from `requirements.txt` and `pyproject.toml`. Keep `COOKIE_SECURE`, `MAX_CONTENT_LENGTH`, `MAX_FORM_MEMORY_SIZE`, Sentry, the OpenAPI setup, `init_api` and the startup checks.
- Keep `SECRET_KEY` and its startup check. The public declaration's anti-spam form token signs with `current_app.secret_key` (`app/declarations/submission.py`). Say this in `.env.example` and `docs/LOCAL_DEVELOPMENT.md`.
- `/` and the 404:
  - Delete Flask's `index()` and its 403 page, since nginx sends `= /` to Next (`deploy/nginx/routes/shell.conf`).
  - Unknown non-`/api` URLs still reach Flask through nginx's default `location /`. The HTML 404 handler goes, so make every 404 answer the existing JSON error (`app/shared/api.py`) rather than Werkzeug's English HTML page.
  - Changing the nginx default is routing and is out of scope.
- `app/openapi_export.py` imports `app.main`. `openapi.json` should not change (no endpoint changes); regenerate it if it does.
- Point every reference to `app/web` at the new place: `web.Dockerfile` CMD, `docs/LOCAL_DEVELOPMENT.md` (run command `--app app.main:app`, the env var table), and `CLAUDE.md`'s `# Project` (the `app/web/` bullet and the CSRF bullet, now "every state-changing `/api` request sends `X-Requested-With`") and `# Software factory` (the run command).
- Update the module docstrings that say "exempt from Flask-WTF CSRF (app/web/app.py)", plus `app/auth/__init__.py`, `app/shared/__init__.py`, `app/dashboard/__init__.py` and `app/shared/api.py`.
- Docs:
  - `docs/WEB.md` becomes the API doc, or is renamed `docs/API.md` with `docs/README.md` updated.
  - Update `docs/ARCHITECTURE.md`, and the `app/web/navigation.py` mentions in `docs/FRONTEND.md`.
  - Leave historical plan docs (`ARCHITECTURE_AND_POS_PLAN.md`) and applied migrations untouched.
- Tests:
  - Delete the `tests/web/` tests that only cover deleted HTML (CSRF, not-found page, nav/logout, `format_cop`).
  - Move the ones that still apply (anti-spam, storage, uploads, copy-to-bucket, token flow, permissions, ...) to `tests/api/` or the matching domain folder, with their fixtures.
  - Add a test that an unknown non-API URL answers the JSON 404.

Left out (the issue's next task): narrowing the `access_token` cookie path to `/api` and changing nginx's default route.

Note for the builder: auto mode blocks agent edits to `web.Dockerfile`. The one-line CMD change (`app.web.app:app` to `app.main:app`) may need the owner to make or approve it. Without it the deployed container would not start, so the PR must not be opened without it.

## Why
`app/web/app.py` registers only APIBlueprints, plus `auth_routes_bp` (the lone `POST /logout`). Its remaining Jinja code serves only `/`, the 404 page and the CSRF error page. `navigation.py`, `csrf.py` and `helpers.py` are imported only by `app/web/app.py`. That makes this a contained but deploy-critical refactor that fits one PR. It is rated high risk because it changes the production entrypoint and removes a security layer (CSRFProtect), and the only things replacing that layer are the `X-Requested-With` check and the deletion of the last form route.
