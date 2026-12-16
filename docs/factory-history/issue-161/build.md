STATUS: READY

# Build: Public declaration form API

## Summary
- `GET /api/public/declaration-form` and `POST /api/public/declarations` work without login, behind the same protections as `/declaracion`.
- The submission pipeline lives once, in `app/declarations/submission.py`; the HTML route and the API both call it.
- Validation errors carry their form field (`card_2_plate_number`, by the index the browser sent); the Spanish messages are unchanged.
- The 201 is always `{"received": true}`, also for flagged declarations and honeypot hits.
- Contract, typed client and docs updated. Draft PR: https://github.com/nickkmm/plates/pull/256

## Changes
- `app/declarations/service.py`: `DeclarationError(field, message, card)` and `declaration_errors(inp)`, the one set of rules; `validate_declaration` returns its messages.
- `app/declarations/submission.py` (new): limits, messages, response headers, `form_enabled`, `form_options`, parsing, files, and `submit_form()`, which returns None (accepted) or a `Refusal` (status, code, message, field errors).
- `app/declarations/public_routes.py`: only availability, body cap, CSRF and rendering.
- `app/declarations/public_api.py` (new) and `schemas.py`: the two endpoints and their models. `app/web/app.py`: registration, CSRF exemption, docstring.
- `openapi.json`, `frontend/src/lib/api/schema.d.ts`: regenerated.
- `pyproject.toml`: `submission` joins the strictly typed modules. `deploy/nginx/nginx.conf`: only the file path in a comment.
- Tests: new `tests/api/test_public_declaration_api.py`; `TestDeclarationErrors` in `tests/core/test_declarations.py`; `test_openapi.py`; `PUBLIC_RULES`; in `test_public_declaration.py` only the import, the stub and its monkeypatch target.
- Docs: `docs/WEB.md`, `docs/MIGRATION_PLAN.md`, `docs/ARCHITECTURE.md`, `docs/DOMAINS.md`, `CLAUDE.md`, `README.md`, and the declarations package docstrings.

## Acceptance criteria
Criteria 1 to 10: classes of `tests/api/test_public_declaration_api.py`, 56 passed against Postgres.
1. [x] GET options, token and site key: `TestForm`.
2. [x] 503 without both keys, on GET and POST, nothing stored: `TestAvailability` (no key, site key only, secret only; also compares the page's wording).
3. [x] Two-card submission stored; flagged and honeypot answers have the same status, bytes and headers: `TestAccepted`.
4. [x] Token and Turnstile refusals, with the `X-Real-IP` address sent to Turnstile: `TestProtections`.
5. [x] 19 stored submissions accept the next one, 20 answer 429, another IP is unaffected (real rows): `TestProtections`.
6. [x] Each reachable rule under its key, and indices 0 and 2 giving `card_2_...` with "Tarjeta 2: ": `TestFieldErrors`.
7. [x] Bad photo, photo over 5 MB and bad signature under their fields, uploads directory empty: `test_upload_errors_win_over_missing_ones`.
8. [x] No cards, too many cards and GESTOR: `TestFieldErrors`.
9. [x] 13 MB accepted, 41 MB answers the JSON 413.
10. [x] 403 without the header, one retry, persistent failure 500 without detail or files: `TestProtections`, `TestSaving`. The four headers are asserted on 200, 201, 400, 403, 413, 429, 500 and 503.
11. [x] The four HTML and core test files pass (in the 303-test run below). The removed lines in `git diff origin/main -- tests/web tests/core` are the import, the stub, its monkeypatch target and one docstring line; no assertion changed.
12. [x] Both routes call `submission.form_enabled`, `form_options` and `submit_form`; each keeps only the availability answer and the body cap, as requirement 2 asks.
13. [x] `test_openapi.py` and `test_public_routes.py` pass; `npm run gen:api:check`: "schema.d.ts matches openapi.json".
14. [x] `docs/WEB.md`, "Public declaration endpoints"; in `docs/MIGRATION_PLAN.md` the question moved to "Decided questions".

## Validation
All through `factory/bin/gate 060-add-the-public-declaration --quick`, which also runs ruff and mypy on `app/` (both passed):
- `tests/web/test_public_declaration.py tests/web/test_csrf.py tests/web/test_declaration_template.py tests/core/test_declarations.py tests/web/test_public_routes.py`: 303 passed. Run before `TestDeclarationErrors` was added and before later comment and docstring edits.
- The API, openapi, public routes, antispam and nginx tests plus `TestDeclarationErrors`: 113 passed, 1 failed. The failure was in the new rate-limit test, which posted the same file objects twice; fixed in the test.
- `tests/api/test_public_declaration_api.py` after that fix: 56 passed.

Also `npm run gen:api:check` and `npm run typecheck`: passed. On a dev server at port 5700: GET form 200, POST with a bad token 400 with the four headers, `/declaracion` 200; server stopped.

Known and unchanged: an error outside the save step (for example a full disk while storing a photo) still reaches the app's generic 500 and may leave the files already stored, as in `/declaracion` today. Requirement 3 asks for identical behaviour, so I left it.

## Log
### Round 1
Implemented the spec in four commits: structured errors, shared pipeline, API, docs. No UI change, so no design plan or UX audit.
