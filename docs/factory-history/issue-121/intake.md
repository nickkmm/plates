DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: publish an OpenAPI contract for the existing `/api/auth` endpoints with `flask-openapi3`, commit `openapi.json`, and fail a test when it is stale.
- The dependency #120 has landed: `app/auth/api.py`, `app/auth/schemas.py` and the shared error schema in `app/shared/api.py` are on `main`.
- One reading made explicit: the two Jinja-only redirect endpoints (`/api/auth/refresh/continue`, `/api/auth/logout/continue`) stay out of the contract, so it holds exactly the four JSON paths.
- Medium risk: it changes how the whole Flask app is built (`app/web/app.py`) and touches the auth blueprint, which every login uses.

## Scope
Build:
- Add `flask-openapi3` (pinned) to `requirements.txt`. Make the app an `OpenAPI` instance titled "plates API". Every existing Jinja blueprint, the CSRF exemption for the API, the `/api` JSON error handling and the `X-Requested-With` check must behave exactly as they do now.
- Register `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout` and `GET /api/auth/me` through an `APIBlueprint`, with their existing Pydantic models (`LoginRequest`, `LoginResponse`, `MeResponse`) as request and response schemas. Document the error responses each one can answer (`400`, `401`, `403` for a missing `X-Requested-With` on POSTs, `429` if it applies) with the shared `ErrorResponse` schema, and `204` for logout. Today's runtime behaviour stays the same: same status codes, same bodies, same Spanish messages, same cookies, same `Cache-Control: no-store`. A body that fails validation must still answer today's `invalid_body` error, not the library's default 422 body.
- `/api/auth/refresh/continue` and `/api/auth/logout/continue` keep working but do not appear in the contract. No Jinja route appears in it.
- `python -m app.openapi_export` writes `openapi.json` at the repo root (sorted keys, 2-space indent, trailing newline, the same bytes on every run). `--check` exits 0 when the file matches and 1 when it differs, and prints how to regenerate it. A pytest test runs the check. Exporting must not need a database or a real `SECRET_KEY`.
- Swagger UI at `/api/docs` only when `OPENAPI_DOCS=1`. When the variable is unset, `/api/docs` (and any other doc or spec route the library adds) answers the usual `/api` JSON 404. Document the variable in `.env.example` and `docs/LOCAL_DEVELOPMENT.md`.
- A new "API" section in `docs/WEB.md` covering the conventions listed in the issue and how to regenerate the contract. Update `app/web/app.py`'s module docstring if the route map changes.
- Tests cover: the check passes on the committed file, the contract has the four paths and no Jinja or `/continue` path, `/api/docs` answers 404 without `OPENAPI_DOCS`, and the existing auth API and Jinja tests still pass.

Left out (as the issue says): generating the front-end client, and converting any other endpoint.

## Why
The request is clear and settles every decision: `docs/MIGRATION_PLAN.md`, "Decisions", already picks `flask-openapi3` and a committed contract, and the schemas are already Pydantic models in `app/auth/schemas.py` and `app/shared/api.py`. It is one PR's worth of work. It is rated medium because swapping `Flask` for `OpenAPI` in `app/web/app.py` reaches every route, and the library's own validation and doc routes must not change the auth API's responses or expose Swagger UI in production.

## Questions
None.
