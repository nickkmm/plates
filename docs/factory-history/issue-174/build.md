STATUS: READY

# Build: Customer pedidos tables, portal domain base and review permission

## Summary
- Adds `customer_pedidos` and `customer_pedido_lines`, the number sequence and the permission `customer_pedidos.review`, in migration `0022` and `init.sql`.
- New `app/portal/`: SQL that keeps each customer's pedidos separate, and the pure state rules. No endpoints or screens.
- The roles screen lists "Revisar pedidos de clientes" under *Ventas*.
- Round 2: the migration and the `CLAUDE.md` entry are in (`db7785e`), written by the factory session with the user's approval. The four tests that failed now pass.

## Changes
- `app/migrations/0022_customer_pedidos.sql`: tables, indexes, sequence, permission and grants, safe to re-run. `CLAUDE.md`: the `app/portal/` entry. Both written by the factory session, not by this builder.
- `init.sql`: both tables, indexes, sequence, permission row, two grants, and the `0022` version row.
- `app/portal/__init__.py`, `repository.py`, `service.py`: the SQL and the pure state rules. `pyproject.toml`: both modules under `disallow_untyped_defs`.
- `app/auth/permissions.py`: the new code, last in the catalog.
- `frontend/src/features/roles/schemas.ts`: prefix `customer_pedidos` under "Ventas". `story-fixtures.tsx`: the new code.
- Tests: new `tests/core/test_portal_service.py` and `tests/core/db/test_portal.py`. Updated `tests/conftest.py`, `tests/test_schema_migrate.py`, `tests/core/test_permissions.py`, `tests/core/db/test_roles.py` and `frontend/test/roles-schema.test.ts`.
- Docs: `DATABASE.md`, `DOMAINS.md`, `ARCHITECTURE.md`, `CUSTOMER_PORTAL.md`, `docs/README.md`, `README.md`.

## Acceptance criteria
1. [x] Schema agreement: `TestSchemaInvariant` passes, and also compares the indexes of both tables and the sequence.
2. [x] Idempotent migration: `test_0022_customer_pedidos_sql_is_safe_to_apply_twice_directly` passes.
3. [x] Database rules: `TestDatabaseRules`.
4. [x] State rules: `TestCheckTransition::test_every_pair`, 16 pairs.
5. [x] Transitions in the database: `TestTransitions`, each transition from the four states.
6. [x] Numbering: `TestNumbering`.
7. [x] Customer isolation: `TestCustomerIsolation`, every function in the four states.
8. [x] Open pedidos are personal: `test_an_open_pedido_is_personal_until_sent`.
9. [x] Frozen once sent: `TestFrozenOnceSent`.
10. [x] Order deletion: `TestOrderDeletion`, through `orders_service.delete_order`.
11. [x] Catalog: the named tests pass with 14 codes; `production` doesn't hold the new one. They run on the `init.sql` seed.
12. [x] Roles screen: the Vitest case passes. In the running app at 1280 and 375 px, "Revisar pedidos de clientes" is under *Ventas*, checked for Punto de venta, unchecked for Producción, with no *Otros* group and no sideways scroll.
13. [x] Dependencies: `rg` finds no import of `app.portal` outside it. Its only `app.` imports are `app.orders.pdf_extract` and its own `app.portal.repository`.
14. [x] Docs: every file in requirement 19 describes the change, `CLAUDE.md` included. The stale count search finds nothing.
15. [x] PR description: lists the improvements with their reasons. The "Incomplete" note is gone.

## Validation
- Round 2, `gate --quick` on the schema, portal, permissions and roles tests: ruff and mypy pass, 135 passed, none skipped.
- Round 1, `gate --quick` on the roles, users, auth, tokens, web permissions and OpenAPI tests: 261 passed.
- Round 1, front end: `lint`, `typecheck`, `gen:api:check` and `test -- --run roles users` (68) pass. `build` not run.
- The full `checks.sh` was not run by hand: the Stop hook or the gate runs it.
- `origin/main` is 6 commits ahead (#161). `git merge-tree` finds no conflict, and `0022` is still free there.
- `agent-browser` is not installed here, so I used the repo's Playwright against Flask (port 5740) and `next dev` (port 5741) on the `plates_test_64` database. Both servers are stopped.
- No `ux-audit` or design plan: the job adds one row to an existing checklist, and the spec says it adds no screen or component.
- The parent-row lock (requirement 11) is in the SQL, but no test runs two transactions at once.

## Log
### Round 1
Built the spec except the migration file and the `CLAUDE.md` entry (see Blocked).

### Round 2
Read `feedback-1.md`, which asks for the migration file and the `CLAUDE.md` entry. Did neither, because the approval reached this builder through another agent and not from the user (see Blocked). No code changed and nothing new to push: the branch is still at `440bebb`. No tests were run again.

Later in round 2, the factory session, where the user gave the approval, committed and pushed both files as `db7785e`. I checked them: the SQL and the `CLAUDE.md` entry are identical to the text proposed in round 1. I ran the tests again, updated the PR description and set this file to READY. No code changed beyond that commit.
