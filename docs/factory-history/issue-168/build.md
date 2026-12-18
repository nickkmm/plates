STATUS: READY

# Build: Make Flask a JSON-only API at app/main.py

## Summary
- The Flask app is now `app/main.py` (`app.main:app`), JSON only. `app/web/`, `app/auth/routes.py`, Flask-WTF, the session config, `/`, `POST /logout` and `/api/auth/logout/continue` are gone.
- Every HTTP error now answers the JSON error, under `/api` or not. `/healthz` is the only route outside `/api/`.
- `tests/web/` is gone. Its live tests moved to `tests/core/` and `tests/api/`, and the new `tests/api/test_app.py` pins the JSON 404 and the url_map.
- The `web.Dockerfile` CMD now runs `app.main:app` (commit 464abe4, made at the owner's request). The image builds, and its container answers `/healthz`. Draft PR #275 is open.

## Changes
- `web.Dockerfile`: the CMD's last argument is now `"app.main:app"`, and its comment was updated (commit 464abe4, the diff from round 1's build.md, committed by the orchestrator at the owner's request).
- `app/main.py` (new): the app object. It has the docstring, Sentry, `_PlatesOpenAPI` and the OpenAPI docs, the logger level, the `SECRET_KEY` check (with a comment saying it signs the anti-spam form token), the `JWT_SECRET` check, `get_storage()`, `init_api`, the 15 `register_api` calls, `COOKIE_SECURE`/`MAX_CONTENT_LENGTH`/`MAX_FORM_MEMORY_SIZE` and `/healthz`.
- Deleted: `app/web/` (app, csrf, helpers, navigation, 4 templates) and `app/auth/routes.py`.
- `app/auth/api.py`: `logout_continue` is removed, `refresh_continue` now redirects to `"/"`, and the docstrings are updated.
- `app/shared/auth.py`: dropped the `session` import and `session.clear()`.
- `app/shared/api.py`: `_handle_http_error` answers JSON for every path. Docstring and the 413 comment updated.
- `app/openapi_export.py` imports `app.main`. `requirements.txt` drops Flask-WTF. `pyproject.toml` drops `flask_wtf.*`. `setup.cfg` mutmut `also_copy` now lists `app/main.py`.
- Docstrings: every `api.py` and the `users`/`roles`/`public` APIs now name the X-Requested-With check as the CSRF defence. Also updated: `app/auth/__init__.py`, `app/shared/__init__.py`, `app/shared/tokens.py`, `app/dashboard/__init__.py`, `app/auth/login.py` and `app/cash_summary/service.py`.
- Front-end comments only: `nav.ts`, `order-draft-storage.ts`, and the test name in `shell-nav.test.ts`.
- Tests:
  - `test_antispam`, `test_copy_uploads_to_bucket`, `test_storage`, `test_uploads` and `test_auth` moved to `tests/core/`. In `test_auth.py`, the `logout_continue` stand-in and `secret_key` are dropped.
  - `test_login`, `test_permissions`, `test_roles`, `test_token_flow` and `test_public_routes` moved to `tests/api/`. Their nav and `/` checks are rewritten on `GET /api/auth/me` permissions and `/api` routes. Tests of the session, `/`, `landing_url`, `POST /logout`, `logout/continue` and the 403 page are dropped.
  - `tests/api/_helpers.py` gains `log_in`, `log_in_without_permissions`, `permissions`, `set_access_token` and `expire_access_token`. `tests/api/conftest.py` gains `authenticated_client`, `produccion_client` and `punto_venta_client`, and no longer touches `WTF_CSRF_ENABLED`.
  - New `tests/api/test_app.py`.
  - `test_auth_api.py` loses the CSRF test and the "HTML 404 page" test.
  - The other test modules import `app.main`.
- Docs:
  - `docs/WEB.md`: retitled "Web API (`app/main.py` and `/api`)". Rewrote the intro and dropped the `/`, `/logout` and `logout/continue` rows. `refresh/continue` is marked as kept until the cookie-path task. "CSRF protection" is now a short X-Requested-With section. The 404 and errors text now says all errors answer JSON. "Public routes" is updated, "Templates" is deleted, and the `csrf.exempt` step is dropped.
  - Also updated: `docs/README.md`, `ARCHITECTURE.md`, `LOCAL_DEVELOPMENT.md`, `FRONTEND.md`, `DOMAINS.md` and `MIGRATION_PLAN.md` (Phase 6 note), plus `.env.example`, `CLAUDE.md` and `README.md`.

## Acceptance criteria
1. [x] `test ! -e app/web && test ! -e tests/web && test ! -e app/auth/routes.py && test -f app/main.py`: all hold (deleted with `git rm`, `app/main.py` committed).
2. [x] `rg -n "render_template|flask_wtf|session\[" app` finds nothing. `rg -n -i "flask-wtf" requirements.txt pyproject.toml` finds nothing.
3. [x] `grep -n '"app.main:app"' web.Dockerfile` matches line 30 (the CMD). `grep -n "app.web" web.Dockerfile` finds nothing.
4. [x] `SECRET_KEY=x JWT_SECRET=y python -c "from app.main import app; ..."` printed `['/healthz', '/static/<path:filename>']`. Without `SECRET_KEY`, the import raised `RuntimeError: SECRET_KEY env var is required...`.
5. [x] Ran `flask --app app.main:app run --port 5870` against the local Postgres. `/healthz` gave 200 `{"status":"ok"}`. `GET /nope` gave 404 with `{"error":{"code":"not_found",...}}` and `Cache-Control: no-store`. `POST /logout` gave a JSON 404, and `GET /` gave a JSON 404 too.
6. [x] `POST /api/orders` with no X-Requested-With gave 403 `missing_requested_with`. With `X-Requested-With: XMLHttpRequest` and no cookie it gave 401 `not_authenticated`.
7. [x] `SECRET_KEY=x JWT_SECRET=y python -m app.openapi_export` left `git diff openapi.json` empty. `npm run gen:api:check` printed "schema.d.ts matches openapi.json".
8. [x] `tests/api/test_app.py` passes. `tests/core/` has `test_antispam.py`, `test_copy_uploads_to_bucket.py`, `test_storage.py`, `test_uploads.py` and `test_auth.py`. `tests/api/` has `test_public_routes.py`, `test_token_flow.py`, `test_permissions.py`, `test_roles.py` and `test_login.py`.
9. [x] Both Requirement 17 `rg` commands find nothing (I re-ran the first one after 464abe4). The second finds nothing. Note: Requirement 6's `rg -n "...session\." app` matches `app/migrations/0003_rename_to_english.sql:16` ("migrations this session."). That comment was already there, and applied migrations must not be edited. Outside migrations it finds nothing.
10. [x] `CLAUDE.md` has no `app/web`, `X-CSRFToken` or `csrf_token()`. Its CSRF bullet names `X-Requested-With`, and its run command reads `--app app.main:app`.
11. [x] `docs/WEB.md` has no "## Templates". Its "## CSRF protection" describes only X-Requested-With and says there is no Flask-WTF.
12. [x] `.env.example` says `SECRET_KEY` signs the anti-spam form token. The `LOCAL_DEVELOPMENT.md` `SECRET_KEY` row cites `app/main.py` and `app/declarations/submission.py`.
13. [x] `docker build -f web.Dockerfile .` succeeded. I ran the image with `--env-file .env` on 127.0.0.1:5871 (not `plates-web`, not port 8000). `GET /healthz` gave 200 `{"status":"ok"}` from gunicorn, and `/nope` gave the JSON 404. Then I stopped the container and removed the image.
14. [x] Draft PR https://github.com/nickkmm/plates/pull/275. Its body lists the improvements: all errors answer JSON, `logout/continue` is removed, and `docs/WEB.md` is kept rather than renamed. It names `refresh/continue` and the non-`/api` redirect branch of `app/shared/auth.py` as the follow-up for the cookie-path task.

## Validation
- `factory/bin/gate 077-remove-jinja-flask-wtf --quick tests/api tests/core/test_auth.py tests/core/test_antispam.py tests/core/test_storage.py tests/core/test_uploads.py tests/core/test_copy_uploads_to_bucket.py -n auto`: ruff and mypy passed, 1148 passed and 1 failed. The failure was `test_unknown_url_elsewhere_is_still_the_html_page`, which asserted the deleted HTML 404, so I removed it.
- `factory/bin/gate ... --quick tests/api/test_auth_api.py tests/api/test_app.py tests/api/test_public_routes.py tests/api/test_openapi.py`: PASS (40 passed).
- `ruff check` on every changed Python file: passed. `mypy app`: passed.
- `docker build -f web.Dockerfile .` passed, and the container answered `/healthz` with 200.
- `frontend`: `npm run lint`, `npm run typecheck`, `npm run test -- --run test/shell-nav.test.ts` (26 passed) and `npm run gen:api:check` all passed.

## Log
### Round 1
- Built the spec: `app/main.py`, deleted `app/web/` and `app/auth/routes.py`, made every error JSON, removed the session and Flask-WTF, moved and rewrote the tests, and updated the docs and front-end comments.
- The `web.Dockerfile` edit (Requirement 10) was denied by the auto mode classifier. As the spec says, I stopped short of opening the PR. Three commits are pushed to `factory/077-remove-jinja-flask-wtf`, and the tree is clean.
- Blocker cleared: the orchestrator committed the `web.Dockerfile` diff (464abe4). I pulled it, built the image and checked `/healthz` in a container on port 5871, then opened draft PR #275.
