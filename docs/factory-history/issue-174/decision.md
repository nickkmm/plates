ESCALATE

## Summary
- Adds the `customer_pedidos` and `customer_pedido_lines` tables, the number sequence and the `customer_pedidos.review` permission, in migration `0022` and in `init.sql`.
- Adds `app/portal/`: customer-isolated SQL and pure state rules. There are no endpoints or screens, and nothing calls this code yet.
- The gate and all four reviews pass at `db7785e`. I re-ran the schema, portal, permissions and roles tests on Postgres: 135 passed, none skipped.
- I found no defect. It still needs a person, because merging runs the migration on production and grants a permission to a role.

## Why
Every acceptance criterion is met and the change stays inside intake's Scope. The project rules still say not to merge until a person has checked any change that adds a migration or touches role permissions, and this one does both.

## Acceptance criteria
"Re-run" means the tests passed in my own run; the rest says what I relied on.

1. Schema agreement: met. Re-run; `TestSchemaInvariant` also compares the new indexes and the sequence.
2. Idempotent migration: met. Re-run; the test applies `0022` twice.
3. Database rules: met. Re-run (`TestDatabaseRules`).
4. State rules: met. Re-run; all 16 pairs are covered.
5. Transitions in the database: met. Re-run; refused moves leave the row unchanged.
6. Numbering: met. Re-run, including `P-10000` and a resend that keeps its number.
7. Customer isolation: met. Re-run, and I read the SQL: every customer-side function filters by `customer_id`.
8. Open pedidos are personal: met. Re-run.
9. Frozen once sent: met. Re-run. The row lock against a concurrent submit is in the SQL, but no test runs two transactions at once.
10. Order deletion: met. Re-run, through `orders_service.delete_order`.
11. Catalog: met. Re-run; 14 codes, and `production` doesn't hold the new one.
12. Roles screen: met on the builder's evidence (Vitest, and the running app at 1280 and 375 px). CI's `frontend` job passes. Neither the UI reviewer nor I rendered the page.
13. Dependencies: met. My search finds no import of `app.portal` outside the package, and inside it only `app.orders.pdf_extract` and `app.portal` itself.
14. Docs: met. Every file in requirement 19 is in the diff, and my stale-count search finds nothing.
15. PR description: met. It lists three improvements with reasons.

## For the human
Recommendation: don't merge yet. Merge once you have checked these points; no code change is needed for them.

1. **Migration `0022`** (`app/migrations/0022_customer_pedidos.sql`, mirrored in `init.sql`). The deploy runs it on production. It only creates new tables, indexes and a sequence, and inserts one permission and two grants; it changes no existing rows. Confirm you are happy with that schema. `feedback-1.md` records your approval to create this file and edit `CLAUDE.md`; I only have that record.
2. **Permission.** `admin` and `point_of_sale` get "Revisar pedidos de clientes" on deploy. It has no effect until the staff endpoints exist.
3. **A product choice in the spec.** Any user of a customer can edit and resend a returned pedido, not only its creator. This is in `app/portal/repository.py` (`_VISIBLE`, `_EDITABLE`). Nothing uses it yet, and the endpoint task can narrow it.

**For the endpoint tasks, not this PR:**
- `attend_pedido` doesn't check that the order belongs to the pedido's customer, so the staff endpoint must.
- `return_pedido` and `attend_pedido` must require `customer_pedidos.review`.
- `customer_id` and `user_id` must come from the session, never from the request.

**State of the branch:** `main` has moved on (#161). The merge has no conflicts and `0022` is still free on `main`, but the tests ran without those commits.
