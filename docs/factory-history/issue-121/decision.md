ESCALATE

## Summary
- Issue #121: the Flask app is now a flask-openapi3 `OpenAPI` app ("plates API"). The four JSON `/api/auth` endpoints sit on an `APIBlueprint` and are described in a committed `openapi.json`.
- `python -m app.openapi_export` writes the contract and `--check` fails when it is stale. A pytest test runs the check. Swagger UI is served at `/api/docs` only with `OPENAPI_DOCS=1`.
- Gate round 1: `GATE: PASS` (ruff, mypy, 1936 tests). The code and security reviews both say `VERDICT: PASS` and found nothing.
- Escalated because a person must check it: the PR adds two runtime dependencies and a new environment variable, and it touches the login/auth blueprint and how the whole app is built.

## Why
Every acceptance criterion is met and the change stays inside intake's Scope. But it adds dependencies (`flask-openapi3`, `flask-openapi3-swagger`) and a new environment variable (`OPENAPI_DOCS`), and it re-registers the login, refresh, logout and me endpoints. Each of those is an escalation trigger in this project, and merging to `main` deploys to production.

## Acceptance criteria
1. `--check` exits 0 with no secrets or DB, and two exports leave git clean: met. I checked this myself: `env -u SECRET_KEY -u JWT_SECRET .venv/Scripts/python -m app.openapi_export --check` returned rc=0. build.md reports identical bytes across runs.
2. A field added to `MeResponse` makes `--check` exit 1 and name the regenerate command: met. build.md shows the stderr text, and `check()` in `app/openapi_export.py` prints it. The test suite also covers a changed and a missing file.
3. `info.title` "plates API", exactly the four paths with the right methods, no `/continue`, no non-`/api` path, no `422`, sorted keys, 2-space indent, LF: met. I checked this myself: the paths are login (post), logout (post), me (get) and refresh (post), and the string "422" does not appear in the file. `.gitattributes` forces LF.
4. LoginRequest, LoginResponse, MeResponse and 204 refs, with every 400/401/403 pointing to `ErrorResponse`: met. The decorators in the diff of `app/auth/api.py` match, and `test_contract_error_responses_use_error_response` checks it.
5. `/api/docs` answers the JSON 404 when docs are off, and Swagger UI loads when they are on: met. `test_docs_are_off_by_default` covers the first. The builder checked the second with a local run and a headless Edge screenshot, because agent-browser was not available.
6. The auth API and Jinja tests pass unchanged: met. Their files are not in the diff, and the full suite passed (1936 tests).
7. Pinned dependencies and the `.gitattributes` rule: met (the diff of `requirements.txt` and `.gitattributes`).
8. Docs updated: met. The diff covers `docs/WEB.md` (new "API" section), `.env.example`, `docs/LOCAL_DEVELOPMENT.md` and `CLAUDE.md`.

## For the human
Recommendation: don't merge yet

The work looks correct and complete. These project rules still need your check before a production deploy:
- **New runtime dependencies**: `flask-openapi3==4.3.2` and `flask-openapi3-swagger==5.31.0` in `requirements.txt`. Confirm that you accept them and that the production image builds with them (`web.Dockerfile` installs `requirements.txt`).
- **New environment variable `OPENAPI_DOCS`**: confirm that it is not set in the production env (`ENV_FILE_B64` / VPS `.env`) or in `docker-compose.yml`. When it is on, Swagger UI and the served spec have no login. See `.env.example` and `app/web/app.py`.
- **Login and app setup**: `app/web/app.py` now builds the app as `_PlatesOpenAPI` (an `OpenAPI` subclass that drops the library's 422) instead of `Flask`, and `app/auth/api.py` moves login, refresh, logout and me onto an `APIBlueprint`. The reviews confirm that the CSRF exemption by blueprint name, the hand validation of the login body (`invalid_body`), `Cache-Control: no-store` and the `/continue` redirects are unchanged. After a deploy, a quick manual sign-in, refresh and sign-out on a running build is worth doing.
- Minor note from the code review: `_PlatesOpenAPI.generate_spec_json` relies on library internals (`spec_json`, `validation_error_status`). The exact pins and the contract test would catch a break on upgrade.

Files to look at: `app/web/app.py`, `app/auth/api.py`, `app/openapi_export.py`, `requirements.txt`, `.env.example`, `tests/api/test_openapi.py`, `openapi.json`.
