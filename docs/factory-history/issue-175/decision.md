ESCALATE

## Summary
- Adds the customer portal API for the open pedido (6 operations under `/api/portal/pedidos/open`): read it, add, edit and delete lines, import an Excel, and submit it with a `P-` number.
- Every route is `@portal_required`, and the customer and user ids come only from the token. A line outside the caller's own open pedido gets the same 404 whether it belongs to another customer, another user or a sent pedido, or doesn't exist.
- The city is required on every line, following the user's correction ("la ciudad no puede ser opcional"). This replaces the spec's assumption that it was optional.
- Round 1 gate PASS (2588 tests, ruff, mypy). The code and security reviews both PASS with no findings. No migration, no new dependency, no deploy or config change.
- Escalated because this project always has a person merge, and because the change adds customer-facing routes and their permission and isolation rules.

## Why
All 12 acceptance criteria are met, with tests named in build.md. The final round's gate and both reviews pass, and the change stays inside intake's Scope. The docs (CUSTOMER_PORTAL.md, WEB.md, DOMAINS.md, ARCHITECTURE.md, README.md, CLAUDE.md) are updated to match. Still, this is the first customer-facing write API, and it adds new route permissions and cross-customer isolation. In this project those need a person to check them before they reach production.

## Acceptance criteria
1. GET with no open pedido returns the empty pedido and creates no row: met (`TestGetOpenPedido`).
2. A valid POST returns 201 with `warnings: []` and creates one open pedido that a second POST reuses: met (`TestAddLine`).
3. Field errors (plate, plate_to, plate_type, and the city now required) and `invalid_body`, on POST and PATCH: met (`test_field_errors`, `test_city_is_required`, `test_patch_field_errors_and_bad_body`). I spot-checked `clean_line` in `app/portal/service.py`: a missing city after `normalize_city` returns a `city` field error.
4. PATCH returns 200 and DELETE returns 204: met (`TestUpdateAndDeleteLine`).
5. Duplicate warnings come only from the customer's own pedidos: met (`TestWarnings`). I spot-checked `find_plate_matches` in `app/portal/repository.py`: it is parameterized and filtered by the existing `_VISIBLE` customer and user rule.
6. 300 lines per hour returns 429 `too_many_lines`, including on import: met (`TestLineLimit`).
7. Import: a valid xlsx is appended, over 5 MB returns `file_too_large`, a PDF returns `invalid_file`, an invalid line returns `lines.<i>.<field>` and adds nothing: met (`TestImport`).
8. Submit assigns `P-` and freezes the pedido, the next line starts a new pedido, `TARJETA` is rejected, and an empty pedido returns 409: met (`TestSubmit`).
9. 401, 403 for admin and staff tokens, `missing_requested_with`, and `no-store` on every operation: met (`TestAuth`). I confirmed that all 6 views in `app/portal/api.py` carry `@portal_required`.
10. Cross-customer and cross-user isolation returns 404: met (`TestIsolation`).
11. Contract, typed client and `EXPECTED_OPERATIONS`: met (test_openapi passes, and `gen:api:check` matches).
12. Docs (no TARJETA, Security limits, no "no routes or API yet", WEB.md table): met (build.md evidence; the diff touches those files).

## For the human
Recommendation: don't merge yet

The change itself looks correct and is well tested, and I found no problems. Under this project's rules, though, new route permissions on a customer-facing API need a person to check them before merging, because a merge to `main` deploys to production. Please check:

- **Isolation and permissions.** `app/portal/api.py`: every route is `@portal_required` and reads the ids only from the token. In `app/portal/service.py`, `update_line`, `delete_line` and `_open_line` should check that the line is in the caller's open pedido. In `app/portal/repository.py`, `find_plate_matches` and `count_lines_added_since` should apply the customer and user filters.
- **Required city.** Confirm that a required city is what you want for portal lines and for Excel imports, including the message "Elige la ciudad (para las placas que no dependen de una ciudad usa COLOMBIA).". This makes customer Excels with blank cities fail.
- **Accepted limits.** Both reviews note that the 300 lines/hour limit counts only lines still stored: a customer can delete lines and add more, and parallel requests can go slightly over the limit. Confirm that this is acceptable for now.
- **Duplicate warnings.** Warnings show the `P-` numbers of pedidos sent by other users of the same customer. That is intended by the spec.

Tests to look at: `tests/api/test_portal_pedidos_api.py` (`TestAuth`, `TestIsolation`).
