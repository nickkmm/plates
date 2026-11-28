STATUS: READY

# Build: Generate the OpenAPI contract for /api/auth with flask-openapi3

## Summary
- `app` is a flask-openapi3 `OpenAPI` app ("plates API"). The four JSON `/api/auth` endpoints are on an `APIBlueprint` and documented with their Pydantic models and `ErrorResponse`. The contract has no 422.
- `python -m app.openapi_export` writes a byte-stable `openapi.json` (committed, LF via `.gitattributes`). `--check` exits 1 when the file is stale, and `tests/api/test_openapi.py` runs that check.
- Swagger UI is served under `/api/docs` only with `OPENAPI_DOCS=1`. Otherwise no doc route exists and `/api/docs` returns the JSON 404.
- The auth API behaves exactly as before: the view still validates the login body itself, and the `/continue` redirects are kept out of the contract.
- Round 1: first build. Draft PR #200 is open.

## Changes
- `requirements.txt`: pins `flask-openapi3==4.3.2` and `flask-openapi3-swagger==5.31.0`, with comments.
- `app/web/app.py`: `app = _PlatesOpenAPI(...)`, an `OpenAPI` subclass whose `generate_spec_json` drops the library's 422 response and the `ValidationErrorModel` schema. `info` is "plates API" / "1.0.0". It reads `OPENAPI_DOCS` once (exact `"1"`), which sets `doc_ui` with `doc_prefix="/api/docs"`. When docs are on, `/api/docs` redirects to `/api/docs/swagger`. `app.register_api(auth_api_bp)`. `/` and `/healthz` use `doc_ui=False`. The docstring now covers the OpenAPI app, `/api/docs` and the contract.
- `app/auth/api.py`: `APIBlueprint("auth_api", url_prefix="/api/auth", abp_tags=[Tag("auth")])`. Each operation has a summary and responses. The login request body is declared through `openapi_extensions`, with `LoginRequest` registered in `bp.components_schemas`; the view's own validation is unchanged. Both `/continue` routes use `doc_ui=False`.
- `app/openapi_export.py` (new): `generate()`, `write()`, `check(path)` and `main()` (argparse, `--check`). It sets placeholder secrets with `os.environ.setdefault` in its own process only.
- `openapi.json` (new): the generated contract.
- `.gitattributes`: `openapi.json text eol=lf`, with a comment.
- `tests/api/test_openapi.py` (new): tests for a current, changed and missing contract, for paths and methods, for error refs and no 422, and for the default `/api/docs` 404.
- `docs/WEB.md`: new "API" section (conventions, regenerating the contract, Swagger UI). The "JSON API" intro now says how the blueprint is built.
- `.env.example`: `OPENAPI_DOCS=` entry. `docs/LOCAL_DEVELOPMENT.md`: `OPENAPI_DOCS` row. `CLAUDE.md`: a line in the Project list about the contract.

## Acceptance criteria
1. [x] `--check` exits 0 with no secrets or DB, and `git status` stays clean after two exports. Evidence: `env -u SECRET_KEY -u JWT_SECRET .venv/Scripts/python -m app.openapi_export --check` returned rc=0. After the commits I ran `python -m app.openapi_export` twice and `git status --porcelain` printed nothing. The sha1 was identical across runs.
2. [x] Adding `extra: str` to `MeResponse` makes `--check` exit 1, with stderr "openapi.json is stale: regenerate it with `python -m app.openapi_export` and commit it.". After reverting it, rc=0.
3. [x] `openapi.json` has `info.title` "plates API" and exactly the paths login (post), refresh (post), logout (post) and me (get), with no `/continue`, no non-`/api` path and no `422` (checked by the tests and by inspection). It has sorted keys and a 2-space indent. `git ls-files --eol` shows `i/lf w/lf attr/text eol=lf`, and the file ends with a single `}\n`.
4. [x] login's requestBody is `$ref LoginRequest`. login and refresh's 200 are `LoginResponse`, me's 200 is `MeResponse`, and logout has `204` "No Content". Every 400/401/403 is `$ref ErrorResponse` (`test_contract_error_responses_use_error_response`).
5. [x] With docs off, `test_docs_are_off_by_default` passes: `/api/docs` returns 404 `not_found` JSON. A manual test client run also gave `/api/docs/swagger` and `/api/docs/openapi.json` JSON 404s and `/openapi` the HTML 404. With `OPENAPI_DOCS=1` I ran the app on port 5360 as in CLAUDE.md. `/api/docs` returned a 302 to `/api/docs/swagger`. `agent-browser` is not installed on this machine, so I took a screenshot of the page with headless Edge instead: Swagger UI titled "plates API 1.0.0", with the `auth` tag listing POST login, POST logout, GET me and POST refresh, and the schemas.
6. [x] `tests/api/test_auth_api.py` and `tests/web/` are unchanged and pass in the full suite (1936 passed).
7. [x] `requirements.txt` has `flask-openapi3==4.3.2` and `flask-openapi3-swagger==5.31.0`. `.gitattributes` has `openapi.json text eol=lf`.
8. [x] `docs/WEB.md` has an "API" section with the conventions and `python -m app.openapi_export`. `.env.example`, `docs/LOCAL_DEVELOPMENT.md` and `CLAUDE.md` are updated.

## Validation
- `bash factory/checks.sh` with `TEST_POSTGRES_DB=plates_test_26 TEST_REQUIRE_DB=1` and credentials from the main `.env`: passed. Ruff clean, mypy found no issues in 69 files, pytest: 1936 passed.
- `python -m app.openapi_export --check` (no secrets): exit 0. With a stale `MeResponse`: exit 1.
- Local server with `OPENAPI_DOCS=1` on port 5360: curl and a headless Edge screenshot of Swagger UI. The server was stopped afterwards.

## Log
### Round 1
- I set up `.venv` and installed flask-openapi3 4.3.2 and the swagger plugin 5.31.0. Flask 3.1.3 and pydantic 2.14.3 stayed the same.
- I chose to keep the login body validation in the view. The library's `_validate_body` returns 422 bodies and parses a JSON string body as JSON, so the body is declared for the contract only.
- I removed the library's automatic 422 and `ValidationErrorModel` in an `OpenAPI` subclass.
- The library's `/api/docs/` page only links to the UIs, so with docs on `/api/docs` redirects to Swagger UI.
- `agent-browser` is not available here (no command, no node/npx), so I checked the page with curl and a headless Edge screenshot.
- Commits: 32ef4ce (code, contract, tests) and 21751a9 (docs). Pushed, and draft PR #200 is open.
