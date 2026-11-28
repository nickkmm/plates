# Generate the OpenAPI contract for /api/auth with flask-openapi3

> Issue #121: Generate the OpenAPI contract from Flask with flask-openapi3

## Summary
- Make the Flask app a `flask_openapi3.OpenAPI` instance ("plates API") and move the four JSON `/api/auth` endpoints onto an `APIBlueprint` with their existing Pydantic models and the shared `ErrorResponse` for errors.
- Add `python -m app.openapi_export` (writes a byte-stable `openapi.json` at the repo root; `--check` fails when it is stale) and a pytest test that runs the check.
- Swagger UI at `/api/docs` only with `OPENAPI_DOCS=1`; off by default and in production, where every doc route answers the `/api` JSON 404.
- Runtime behaviour of the auth API, the Jinja pages, CSRF and the `/api` error handling must not change; the two Jinja-only `/continue` endpoints stay out of the contract.
- Docs: new "API" section in `docs/WEB.md`, `OPENAPI_DOCS` in `.env.example` and `docs/LOCAL_DEVELOPMENT.md`, plus `CLAUDE.md` and the `app/web/app.py` docstring.

## Context
- `app/web/app.py` builds the app today with `app = Flask(__name__)`, refuses to start without `SECRET_KEY` and `JWT_SECRET` (`RuntimeError` at import), calls `csrf.init_app(app)`, `csrf.exempt(auth_api_bp)`, `init_api(app)`, registers 13 plain `flask.Blueprint`s (one per domain plus `auth_api_bp`), and defines the HTML 404 / CSRF error handlers, a context processor, `/` and `/healthz`. Its module docstring is the route map.
- `app/auth/api.py` is the `auth_api` blueprint (`url_prefix="/api/auth"`): `POST /login` (reads JSON by hand with `request.get_json(silent=True)`, validates `LoginRequest` and answers `400 invalid_body` "Escribe tu usuario y tu contraseña." for a non-object body or a validation error, `401 invalid_credentials` for bad credentials, `200 LoginResponse` plus cookies), `POST /refresh` (`200 LoginResponse` or `401 not_authenticated` with cookies cleared), `POST /logout` (`204`, empty body), `GET /me` (`200 MeResponse` or `401`), and the Jinja-only `GET /refresh/continue` and `GET /logout/continue` (302 redirects). An `after_request` sets `Cache-Control: no-store`. `app/shared/auth.py` names the endpoint `auth_api.refresh_continue` through `url_for`, so the blueprint name `auth_api` must stay.
- `app/auth/schemas.py` holds `LoginRequest` (`strict=True`), `UserOut`, `LoginResponse`, `MeUser`, `MeResponse`.
- `app/shared/api.py` holds `ErrorDetail` / `ErrorResponse`, `HTTP_ERRORS`, `error_response`, `http_error_response`, `is_api_request` and `init_api` (JSON error handlers under `/api/`, and the `before_request` that answers `403 missing_requested_with` for POST/PUT/PATCH/DELETE without `X-Requested-With: XMLHttpRequest`). Depends on no domain package.
- `docs/WEB.md`, "JSON API (`/api`)" documents the endpoints, cookies, errors and the header rule; `docs/MIGRATION_PLAN.md` "Decisions" picks `flask-openapi3` and a committed contract, "API design (resources)" lists the conventions.
- Tests: `tests/api/test_auth_api.py` (with `tests/api/conftest.py` `client` fixture, CSRF on, and `tests/api/_helpers.py`) cover the auth API; `tests/web/` cover the Jinja pages; `tests/conftest.py` sets `SECRET_KEY` / `JWT_SECRET` test values before any `app` import.
- Dependencies are pinned in `requirements.txt` (runtime: `flask==3.1.3`, `pydantic==2.14.3`). There is no `frontend/` yet.
- `.gitattributes` forces LF only for `*.sh` and `factory/bin/*`; this checkout has `core.autocrlf=true`, so a committed `openapi.json` would be checked out with CRLF on Windows unless it gets its own rule.
- `pyproject.toml`: mypy checks `app` with `disallow_untyped_defs` for `app.shared.*` and others; ruff and mypy run on `app/` (`factory/checks.sh`, `.github/workflows/test.yml`).

## Requirements
1. Add `flask-openapi3` pinned to an exact version in `requirements.txt` with a one-line comment saying what it is for, plus the pinned Swagger UI plugin package if the chosen version ships the UI separately (in 4.x it is `flask-openapi3-swagger`). No other new dependency.
2. In `app/web/app.py`, `app` becomes a `flask_openapi3.OpenAPI` instance with `info.title` "plates API" and a fixed `info.version`. Everything else the module configures (secret checks, logging, CSRF init, the API's CSRF exemption, `init_api`, config, error handlers, context processor, Jinja filters/globals, `/`, `/healthz`) behaves exactly as today.
3. `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout` and `GET /api/auth/me` are registered through a `flask_openapi3.APIBlueprint` still named `auth_api` with `url_prefix="/api/auth"`, still exempt from Flask-WTF CSRF and still carrying `Cache-Control: no-store` on every response. In the contract:
   - login: request body `LoginRequest`; responses `200 LoginResponse`, `400`, `401`, `403` (missing `X-Requested-With`), each error with `ErrorResponse`;
   - refresh: `200 LoginResponse`, `401`, `403` with `ErrorResponse`;
   - logout: `204` (no body), `403` with `ErrorResponse`;
   - me: `200 MeResponse`, `401` with `ErrorResponse`;
   - no `422` response appears anywhere in the contract (flask-openapi3 adds one by default; turn it off or replace it, since the app never answers 422);
   - each operation has a short English summary and an `auth` tag.
   `429` is not documented: nothing raises it yet.
4. Runtime behaviour of the four endpoints is unchanged: same status codes, JSON bodies, Spanish messages, cookies and headers. A login body that is not JSON, not a JSON object, misses a field or has a non-string field still answers `400` `invalid_body` "Escribe tu usuario y tu contraseña.", never the library's validation body or a 422. If flask-openapi3's own body validation would change this, keep the existing hand validation in the view and declare the body for the contract only, or route the library's validation error to the same `invalid_body` response; either way `tests/api/test_auth_api.py` must pass unchanged in its assertions.
5. `GET /api/auth/refresh/continue` and `GET /api/auth/logout/continue` keep working as today (same redirects and cookies, `url_for("auth_api.refresh_continue")` still resolves) and do not appear in the contract (e.g. `doc_ui=False`/hidden route or a plain Flask route on the same blueprint).
6. The Jinja blueprints stay plain `flask.Blueprint`s, unchanged, and no Jinja route, `/`, `/healthz` or static route appears in the contract.
7. New module `app/openapi_export.py`, run as `python -m app.openapi_export`:
   - builds the spec from the app (`app.api_doc` or equivalent) without a database connection and without the caller setting `SECRET_KEY` / `JWT_SECRET` (it may set throwaway placeholder values in its own process with `os.environ.setdefault` before importing `app.web.app`; it must never weaken the app's own startup checks);
   - with no argument writes `openapi.json` at the repo root: `json.dumps(spec, sort_keys=True, indent=2, ensure_ascii=False)` plus one trailing `\n`, UTF-8, LF line endings, identical bytes on every run;
   - with `--check` writes nothing, exits `0` when the committed file equals the generated text and `1` when it differs or is missing, printing to stderr that the contract is stale and the command to regenerate it (`python -m app.openapi_export`);
   - fully typed (passes mypy as configured) and ruff-clean.
8. Commit the generated `openapi.json` at the repo root, and add `openapi.json text eol=lf` to `.gitattributes` (with a comment) so the byte comparison holds on Windows checkouts.
9. Swagger UI is served at `/api/docs` only when the environment variable `OPENAPI_DOCS` is exactly `1` (read once in `app/web/app.py`, like `COOKIE_SECURE`). When it is unset or anything else, the library registers no doc, UI or spec routes at all, so `/api/docs`, `/api/docs/...` and the library's default `/openapi` paths answer the usual `/api` JSON 404 (or the HTML 404 outside `/api`). The exported contract is the same whether or not `OPENAPI_DOCS` is set.
10. New tests (e.g. `tests/api/test_openapi.py`, no database needed):
    - the check passes on the committed file (call the module's check function or run `python -m app.openapi_export --check` and assert exit 0);
    - the check fails (returns/exits 1) when the file content differs, using a temporary copy, never modifying the committed file;
    - the generated contract's `paths` are exactly `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/refresh` with the methods of Requirement 3, no `/continue` path and no non-`/api` path, and the error responses reference the `ErrorResponse` schema;
    - with `OPENAPI_DOCS` unset, `GET /api/docs` answers 404 with the JSON `not_found` error body.
11. Docs:
    - `docs/WEB.md`: new "API" section (next to "JSON API (`/api`)") with the conventions from the issue (domain layout `app/<domain>/{routes.py, schemas.py, service.py, repository.py}`, thin routes, one-way dependencies, Pydantic models in `schemas.py` registered on an `APIBlueprint`, `{"items": [...]}` lists and query-parameter filters, the status-code list, the error shape with English `code` and Spanish `message` following the UX copy rules, the `X-Requested-With` rule, `@permission_required(code)` from `app/shared/auth.py`, API tests in `tests/api/` covering success, validation, 401, 403, 404), how to regenerate the contract (`python -m app.openapi_export`, commit `openapi.json`; the test fails otherwise), that the client generation (`cd frontend && npm run gen:api`) joins this step with the front-end task, and how to open Swagger UI locally (`OPENAPI_DOCS=1`, `/api/docs`). Also update the "JSON API" section where it says how the blueprint is built.
    - `.env.example`: an `OPENAPI_DOCS=` entry with a comment (`1` serves Swagger UI at `/api/docs`; leave empty in production).
    - `docs/LOCAL_DEVELOPMENT.md`, "Environment variables": an `OPENAPI_DOCS` row.
    - `CLAUDE.md`: one line in the "Project" list naming `openapi.json`, `app/openapi_export.py` and that endpoint changes must regenerate the contract.
    - `app/web/app.py` module docstring: mention the `OpenAPI` app, `/api/docs` behind `OPENAPI_DOCS`, and the contract.

## Acceptance criteria
1. `python -m app.openapi_export --check` run from the worktree root (with no `SECRET_KEY`, `JWT_SECRET` or database configured) exits 0; `git status` shows nothing changed after `python -m app.openapi_export` is run twice in a row.
2. After adding a field to `MeResponse` in `app/auth/schemas.py` without regenerating, `python -m app.openapi_export --check` exits 1 and its stderr names `python -m app.openapi_export`; reverting the field makes it exit 0 again.
3. `openapi.json` has `info.title` "plates API", exactly the paths `/api/auth/login` (post), `/api/auth/refresh` (post), `/api/auth/logout` (post), `/api/auth/me` (get), no `/continue` path, no non-`/api` path, and no `422` response; its keys are sorted, it uses 2-space indent, LF endings and ends with one newline.
4. In `openapi.json`, login's request body references `LoginRequest`, login and refresh's `200` reference `LoginResponse`, me's `200` references `MeResponse`, logout documents `204`, and every `400`/`401`/`403` response references `ErrorResponse`.
5. With `OPENAPI_DOCS` unset, `GET /api/docs` on the test client answers 404 with `{"error": {"code": "not_found", ...}}` (covered by a new test); with `OPENAPI_DOCS=1` and the app run locally as in `CLAUDE.md`, "Checking a page", `http://127.0.0.1:<port>/api/docs` shows Swagger UI listing the four endpoints.
6. `tests/api/test_auth_api.py` and `tests/web/` pass with their assertions unchanged (bodies, statuses, cookies, `Cache-Control: no-store`, `invalid_body` for a bad login body, `missing_requested_with` 403, redirects of the `/continue` endpoints).
7. `requirements.txt` pins `flask-openapi3` (and its Swagger UI plugin if used) with `==`; `.gitattributes` contains `openapi.json text eol=lf`.
8. `docs/WEB.md` has an "API" section with the conventions and the regenerate command; `.env.example`, `docs/LOCAL_DEVELOPMENT.md` and `CLAUDE.md` mention `OPENAPI_DOCS` / the contract as in Requirement 11.

## Out of scope
- Generating the front-end client (`frontend/`, `npm run gen:api`, `openapi-typescript`) and any CI step beyond the pytest test.
- Converting any other endpoint or Jinja route to the API, or adding new endpoints.
- Changing the auth API's behaviour, messages, cookies, status codes or the `/api` error handling; adding `429`/rate limiting.
- Adding security schemes, servers, examples or other contract extras beyond what Requirement 3 lists.
- Editing `factory/checks.sh`, `factory/config.json` or `.github/workflows/`.
- Enabling Swagger UI in production or in `docker-compose.yml`.

## Assumptions
- The two `/continue` endpoints are left out of the contract: intake decided so, and they are Jinja-only redirects removed in phase 6.
- `429` is not documented on the auth endpoints: nothing answers it yet, and intake said "if it applies".
- `403 missing_requested_with` is documented on the three POSTs only: `GET` is not checked.
- `OPENAPI_DOCS` turns on only with the exact value `1`: the issue says `OPENAPI_DOCS=1`, and a narrow switch is safest for production.
- Swagger UI lives under `/api/docs` (so its 404 is the JSON one when off), and the contract is not served at runtime when it is off; the committed file is the source the front end will read.
- `openapi_export` may set placeholder `SECRET_KEY`/`JWT_SECRET` in its own process: intake requires exporting without a real secret, and the app module refuses to import without them.
- `ensure_ascii=False` and a `.gitattributes` LF rule: keeps the Spanish text readable and the byte check stable under `core.autocrlf=true`.
- A fixed `info.version` (e.g. "1.0.0") rather than a git- or date-derived one: the output must be the same bytes on every run.
