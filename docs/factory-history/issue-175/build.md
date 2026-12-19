STATUS: READY

# Build: Portal API for the open pedido

## Summary
- Adds `/api/portal/pedidos/open`: read the open pedido, add, edit and delete lines, import an Excel, and submit it (which gives it a `P-` number). Every route is `@portal_required`; the customer id and the user id come only from the token.
- Line validation reuses `PLATE_TYPES`, `validate_plate` and `normalize_city`. **The city is required on every line** (POST, PATCH and each Excel row). This follows the user's correction relayed by the coordinator; the spec had assumed the city was optional.
- Lines carry duplicate warnings built only from the customer's own data. Limits: 300 lines per user per hour (429 `too_many_lines`) and 5 MB, Excel only, for the import.
- Contract, typed client, `EXPECTED_OPERATIONS` and the docs are updated. No migration. Draft PR #282.

## Changes
- `app/portal/api.py` (new): the `portal_api` APIBlueprint (`/api/portal`, tag `portal`) with 6 operations. Bodies are declared for the contract and validated by hand. Every response is `no-store`.
- `app/portal/schemas.py` (new): `PedidoLineIn` (strict, `extra="forbid"`), `PedidoLineOut`, `OpenPedidoOut`, `PedidoSubmit`, `SentPedidoOut`, `PedidoImport` and `PedidoLinePath`.
- `app/portal/service.py`: the docstring is updated, and the open-pedido rules are new:
  - `clean_line` (field errors, including the required city);
  - duplicate warnings;
  - `get_open_pedido`, `add_line`, `update_line`, `delete_line` (each checks the line against the caller's open pedido, otherwise `LineNotFoundError`);
  - `read_import` + `import_lines` (all or nothing, keys `lines.<i>.<field>`);
  - `submit_open_pedido`;
  - the constants `LINE_LIMIT`, `LINE_WINDOW` and `MAX_IMPORT_BYTES`.

  When a concurrent request creates the open pedido first (UniqueViolation), the transaction is rolled back and the pedido is re-read.
- `app/portal/repository.py`: two new queries.
  - `find_plate_matches`: filtered by the same `_VISIBLE` rule as the rest of the file, so it sees the customer's sent pedidos and the caller's own open one.
  - `count_lines_added_since`: lines of pedidos `created_by` the user, `added_at > LOCALTIMESTAMP - window`.
- `app/portal/__init__.py` and `app/main.py`: the blueprint is registered and the docstrings are updated.
- `openapi.json` and `frontend/src/lib/api/schema.d.ts`: regenerated.
- `tests/api/test_openapi.py`: the 5 new paths and their 4 `FieldErrorResponse` 400s.
- `tests/api/test_portal_pedidos_api.py` (new): 73 database tests.
- Docs:
  - `docs/CUSTOMER_PORTAL.md`: status, required city, the `PAYMENT_METHODS` list (TARJETA removed), the warnings rule, the API marked implemented, and the limits under Security.
  - `docs/WEB.md`: the "Portal endpoints" table.
  - `docs/DOMAINS.md`, `docs/ARCHITECTURE.md`, `README.md`, `CLAUDE.md`: the portal now has its JSON API.

## Acceptance criteria
1. [x] A GET with no open pedido returns the empty pedido and creates no row. Evidence: `TestGetOpenPedido::test_no_open_pedido_answers_the_empty_one_and_creates_nothing` passes.
2. [x] A valid POST returns 201 with the cleaned line and `warnings: []`, and creates one open row that a second POST reuses. Evidence: `TestAddLine::test_adds_the_cleaned_line_and_creates_the_open_pedido_once` passes.
3. [x] Field errors and bad bodies on POST and PATCH. Evidence:
   - `"12"` returns `validate_plate`'s message (`test_plate_format_error_is_validate_plates_message`);
   - a range without `plate_to` and an unknown `plate_type` each return their field (parametrized `test_field_errors`, which also covers city, quantity and `line_type`);
   - an unknown key returns `invalid_body` (`test_bad_body_is_invalid_body`);
   - on PATCH, `test_patch_field_errors_and_bad_body`.
4. [x] PATCH returns 200 with the new values; DELETE returns 204 and the line is gone from GET. Evidence: `TestUpdateAndDeleteLine` passes.
5. [x] Warnings:
   - a line whose plate alberto sent gets "La placa ABC123 ya la enviaste en el P-….";
   - a plate repeated in the open pedido gets "ya está en otra línea de este pedido.";
   - the same plate on customer B's pedido gives no warning.

   Evidence: `TestWarnings` passes.
6. [x] With 300 lines in the window the next line gets 429 `too_many_lines` and nothing is added. Lines added 2 hours ago don't count. An import that would pass the limit gets 429 and adds nothing. Evidence: `TestLineLimit` passes.
7. [x] Import:
   - a valid xlsx returns 201 with its lines appended after the existing ones;
   - a file over 5 MB returns `file_too_large`;
   - a PDF returns `invalid_file`;
   - an invalid line returns `invalid_fields` with `lines.<i>.<field>` keys and nothing is added;
   - the old .xls hint, the parser's own error, a missing file and a parsed pedido with no lines are also covered.

   Evidence: `TestImport` passes.
8. [x] Submit:
   - `transferencia` returns 200 with `submitted`, `TRANSFERENCIA` and `P-\d{4,}`, and `submitted_by`/`submitted_at` are set in the row;
   - afterwards GET is empty, PATCH and DELETE of the old line return 404, and the next line goes to a new pedido id;
   - `TARJETA` returns `fields.payment_method`;
   - with no lines, 409 `empty_pedido`.

   Evidence: `TestSubmit` passes.
9. [x] Every endpoint returns 401 without a token, and 403 `forbidden` for the admin token and for the production token. Every write returns 403 `missing_requested_with` without the header, and every answer is `no-store`. Evidence: `TestAuth` passes (parametrized over all 6 operations); the other tests assert `no-store`.
10. [x] Isolation:
    - ana gets 404 on beto's line and never sees B's lines;
    - alberto sees `id: null` while ana has an open pedido, and gets 404 on her lines.

    Evidence: `TestIsolation` passes.
11. [x] The contract has the 5 paths and 6 operations. Evidence: `tests/api/test_openapi.py` passes (12 tests) and `npm run gen:api:check` prints "matches openapi.json".
12. [x] Docs. Evidence:
    - `rg -n "TARJETA" docs/CUSTOMER_PORTAL.md` finds nothing;
    - the Security section states the 300 per hour line limit and the 5 MB limit;
    - `rg -n "no routes or API yet" CLAUDE.md README.md docs app/portal` finds nothing;
    - `docs/WEB.md` has the "Portal endpoints" table (line 426).

User correction (city required): `test_city_is_required` and the `city: None` / `"  "` cases of `test_field_errors` cover POST. `test_patch_field_errors_and_bad_body` covers PATCH (`city: ""`). `test_an_invalid_line_adds_nothing` covers an import row with no city (`lines.2.city`, nothing added). The message is "Elige la ciudad (para las placas que no dependen de una ciudad usa COLOMBIA).", the same wording as the point of sale.

## Validation
- `factory/bin/gate 081-add-the-portal-api --quick tests/api/test_portal_pedidos_api.py tests/api/test_openapi.py tests/core/db/test_portal.py tests/core/test_portal_service.py tests/api/test_portal_accounts.py`: PASS. ruff and mypy passed and 156 tests passed.
- `python -m app.openapi_export`: regenerated. `cd frontend && npm run gen:api && npm run gen:api:check`: PASS.
- `cd frontend && npm run typecheck`: PASS.
- No UI change, so there is no page to check and no ux-audit.

## Log
### Round 1
- Implemented spec.md: the API, service, repository queries, schemas, tests, contract and docs.
- Correction from the user, relayed by the coordinator mid-build: "la ciudad no puede ser opcional". The city is now required on every line (create, update and each Excel row) and answers a `city` field error. This overrides the spec's assumption that it was optional. It is tested and documented in `CUSTOMER_PORTAL.md` and `WEB.md`.
- The Excel parser rejects a table with no plates itself, using its own message, which passes through as `invalid_file`. The spec's "El Excel no tiene placas" guard is therefore tested by stubbing the parser.
- Commits up to deab21b are pushed to `factory/081-add-the-portal-api`. Draft PR: https://github.com/nickkmm/plates/pull/282.
