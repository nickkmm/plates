ESCALATE

## Summary
- Issue #121: the Flask app is now a flask-openapi3 `OpenAPI` app ("plates API"). The four JSON `/api/auth` endpoints are on an `APIBlueprint` and described in a committed `openapi.json`.
- `python -m app.openapi_export` writes the contract, and `--check` fails when the file is stale. A pytest test runs the check. Swagger UI is served at `/api/docs` only when `OPENAPI_DOCS=1`.
- Gate round 1: `GATE: PASS` (ruff, mypy, 1936 tests). The code review and the security review both say `VERDICT: PASS` with no findings.
- Escalated because the PR adds two runtime dependencies and a new environment variable, and it changes how the login API and the whole app are built. Merging to `main` deploys to production.

## Why
Every acceptance criterion is met, the evidence holds up, and the change stays inside intake's Scope. Even so, the PR adds dependencies (`flask-openapi3`, `flask-openapi3-swagger`) and an environment variable (`OPENAPI_DOCS`), and it re-registers login, refresh, logout and me. Each of these is an escalation trigger in this project and needs a person's check.

## Acceptance criteria
1. `--check` exits 0 with no secrets or DB, and two exports leave git clean: met. I checked this myself: `env -u SECRET_KEY -u JWT_SECRET .venv/Scripts/python -m app.openapi_export --check` returned rc=0 in the worktree, and `git status --porcelain` was empty afterwards.
2. A field added to `MeResponse` makes `--check` exit 1 and name the regenerate command: met. build.md shows the stderr text, `check()` in `app/openapi_export.py` prints it, and `test_check_fails_on_a_changed_contract` checks it.
3. Title "plates API", exactly the four paths with the right methods, no `/continue` path, no non-`/api` path, no 422, sorted keys, 2-space indent, LF: met. I checked this myself: the paths are login (post), logout (post), me (get) and refresh (post), and `grep -c 422 openapi.json` returns 0. `.gitattributes` forces LF, and `write()` writes bytes.
4. The LoginRequest, LoginResponse and MeResponse refs, logout's 204, and `ErrorResponse` on every 400/401/403: met. The decorators in `app/auth/api.py` match, and `test_contract_error_responses_use_error_response` checks it.
5. `/api/docs` returns the JSON 404 when docs are off, and Swagger UI shows when they are on: met. `test_docs_are_off_by_default` covers the first. The builder checked the second on a local server, with a headless Edge screenshot.
6. The auth API and Jinja tests pass with unchanged assertions: met. Those test files are not in the diff, and the full suite passed.
7. The dependencies are pinned with `==`, and `.gitattributes` has the LF rule: met (see the diff).
8. Docs: met. The diff updates `docs/WEB.md` (new "API" section), `.env.example`, `docs/LOCAL_DEVELOPMENT.md` and `CLAUDE.md`.

## For the human
Recommendation: don't merge yet

The work looks correct and complete. These project rules still need your check before a production deploy:
- **New runtime dependencies.** `requirements.txt` adds `flask-openapi3==4.3.2` and `flask-openapi3-swagger==5.31.0`. Confirm you accept them, and that the production image builds with them (`web.Dockerfile` installs `requirements.txt`).
- **New environment variable `OPENAPI_DOCS`.** Confirm it stays unset in the production env (VPS `.env` / `ENV_FILE_B64`) and in `docker-compose.yml`. When it is on, Swagger UI and the served spec need no login. See `.env.example` and `app/web/app.py`.
- **Login and app setup.** `app/web/app.py` now builds the app as `_PlatesOpenAPI` (an `OpenAPI` subclass that drops the library's 422) instead of `Flask`. `app/auth/api.py` moves login, refresh, logout and me onto an `APIBlueprint`. The reviews confirm that the CSRF exemption by blueprint name, the login body's own `invalid_body` validation, `Cache-Control: no-store` and the `/continue` redirects are unchanged. After deploying, sign in, refresh and sign out once on a running build to confirm.
- Minor: `_PlatesOpenAPI.generate_spec_json` relies on library internals (`spec_json`, `validation_error_status`). The exact pins and the contract test would catch a break on upgrade.

Files to look at: `app/web/app.py`, `app/auth/api.py`, `app/openapi_export.py`, `requirements.txt`, `.env.example`, `tests/api/test_openapi.py`, `openapi.json`.
