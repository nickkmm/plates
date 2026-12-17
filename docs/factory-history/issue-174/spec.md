# Customer pedidos tables, portal domain base and review permission

> Issue #174: Add the customer pedidos tables, the portal domain and the review permission

## Summary
- Specifies migration `0022_customer_pedidos.sql`: two tables, a number sequence and the new permission, mirrored in `init.sql`.
- Specifies a new `app/portal/` package: SQL that keeps each customer's pedidos separate, plus pure state rules. No endpoints or screens.
- Deleting or replacing a production order sends its pedido back to "submitted, not attended", the same as declarations today.
- The only visible change is "Revisar pedidos de clientes" in the roles administration, placed under *Ventas* instead of falling into *Otros*.

## Context
**Schema.** `init.sql` is the fresh schema; `app/migrations/*.sql` are applied by `app/schema_migrate.py` and run on production at deploy. The latest file is `0021_order_deliveries.sql`, which is the model to follow: header comment, `IF NOT EXISTS`, partial unique index. The schema has no `CHECK` constraints; allowed status values are Python constants.

**Deleting an order.** `declarations.production_order_id` is `ON DELETE SET NULL` (`0010_declarations_production_order.sql`), so a deleted or replaced order leaves its declaration pending again. `delete_order` and `replace_order` in `app/orders/service.py` rely on that.

**Permissions.** `PERMISSIONS` in `app/auth/permissions.py` holds 13 codes and is mirrored by the `permissions` table (seeded in `init.sql` and `0017_permissions.sql`, `sort_order` 1 to 13). These tests pin the catalog:
- `tests/test_schema_migrate.py`: `TestPermissions` and `_SEEDED_ROLE_PERMISSIONS`
- `tests/core/test_permissions.py`: the ordered list and the count 13
- `tests/core/db/test_roles.py`: the count 13

**Roles screen.** It reads the catalog from the API. `groupPermissions` in `frontend/src/features/roles/schemas.ts` groups codes by the prefix before the dot; an unknown prefix goes to "Otros".

**Domain pattern.** `app/production/repository.py` and `app/production/service.py` are the pattern: dataclass rows read with `class_row`, status constants, and functions that take `conn` and never commit. `set_production_status` is a conditional `UPDATE` that returns whether it changed a row.

**Line shape.** `ParsedLine` in `app/orders/pdf_extract.py` has `line_type`, `plate_type` (`""` when the document marked none), `plate_number`, `plate_to`, `quantity` and `city`.

**Product rules.** `docs/CUSTOMER_PORTAL.md`: an open pedido is visible only to the user who created it; once sent, every user of that customer sees it.

This job adds no screen or component, so there are no design references or page pattern to name.

## Requirements

### Schema
1. New migration `app/migrations/0022_customer_pedidos.sql` (next free number if taken), safe to run twice. `init.sql` ends with the same schema and lists the file in its `INSERT INTO schema_migrations`. No applied migration is edited.
2. `customer_pedidos`:

   | Column | Definition |
   |---|---|
   | `id` | `SERIAL PRIMARY KEY` |
   | `customer_id` | `INTEGER NOT NULL`, FK `customers(id)` |
   | `created_by` | `INTEGER NOT NULL`, FK `users(id)` |
   | `status` | `TEXT NOT NULL`: `open`, `submitted` or `returned` |
   | `number` | `TEXT UNIQUE`, NULL until the first submit |
   | `payment_method` | `TEXT` |
   | `submitted_at`, `returned_at`, `attended_at` | `TIMESTAMP` |
   | `submitted_by`, `returned_by`, `attended_by` | `INTEGER`, FK `users(id)` |
   | `return_note` | `TEXT` |
   | `production_order_id` | `INTEGER UNIQUE`, FK `production_orders(id) ON DELETE SET NULL` |
   | `created_at`, `updated_at` | `TIMESTAMP NOT NULL DEFAULT now()` |

3. `customer_pedido_lines`:

   | Column | Definition |
   |---|---|
   | `id` | `SERIAL PRIMARY KEY` |
   | `customer_pedido_id` | `INTEGER NOT NULL`, FK `customer_pedidos(id) ON DELETE CASCADE` |
   | `line_type` | `TEXT NOT NULL`: `placa` or `rango` |
   | `plate_type` | `TEXT NOT NULL`, no FK, because `ParsedLine` allows `""` |
   | `plate_number`, `plate_to`, `city` | `TEXT` |
   | `quantity` | `INTEGER NOT NULL DEFAULT 1` |
   | `added_at` | `TIMESTAMP NOT NULL DEFAULT now()` |

4. A partial unique index on `customer_pedidos (created_by) WHERE status = 'open'`, and plain indexes on `customer_pedidos (customer_id)` and `customer_pedido_lines (customer_pedido_id)`.
5. Sequence `customer_pedido_number_seq`, `OWNED BY customer_pedidos.number`, so the test fixture's `TRUNCATE ... RESTART IDENTITY` resets it.

### Permission
6. `("customer_pedidos.review", "Revisar pedidos de clientes")` is appended to `PERMISSIONS`. The migration and `init.sql` seed it with `sort_order` 15 and grant it to `admin` and `point_of_sale` only.
7. `groupPermissions` places the `customer_pedidos` prefix under "Ventas".

### `app/portal/`
8. The package has `__init__.py`, `repository.py` and `service.py`. Within `app/` it imports only `app.orders` and `app.shared`, and no other package imports it. Both modules are added to the `disallow_untyped_defs` list in `pyproject.toml`.
9. `repository.py` follows the repository pattern above and provides:
   - **Pedidos:** create an open one, get the user's open one, get one by id, list the customer's sent ones (every status except `open`, newest first), update the payment method, and delete an open one.
   - **Lines:** add (from `ParsedLine` values), list, update and delete.
   - **Transitions:** submit, return and attend, as in requirements 12 to 14.
10. Every customer-side function requires `customer_id` and applies it in the SQL, line functions included (through the parent pedido). Reading or changing an `open` pedido also requires its `created_by` user. A pedido the caller may not see behaves exactly like one that doesn't exist. Only return and attend, which are staff actions, take no `customer_id`; their docstrings say so.
11. Lines and payment method change only while the pedido is `open` or `returned`. The SQL enforces this and locks the parent row, so a concurrent submit can't let a late edit through. Every write to a pedido or its lines sets `updated_at`.
12. **Submit** (from `open` or `returned`) sets `submitted_at` and `submitted_by`. The first submit assigns the number from the sequence as `P-` plus at least four digits (`P-0001`, `P-10000`); a resend keeps it.
13. **Return** (from `submitted` with no production order) sets `returned_at`, `returned_by` and `return_note`.
14. **Attend** (from `submitted` with no production order) sets `production_order_id`, `attended_at` and `attended_by`; `status` stays `submitted`.
15. Each transition is one conditional `UPDATE` that reports whether it changed a row, so a stale or repeated action changes nothing.
16. `service.py` holds only pure rules, with no Flask or database access:
    - a function that derives the state (`open`, `submitted`, `returned`, `attended`) from `status` and `production_order_id`;
    - a check that allows exactly open → submitted, submitted → returned, returned → submitted and submitted → attended, and raises a `ValueError` subclass with a Spanish message for anything else.
17. After the linked order is deleted, the pedido is `submitted` again and can be attended or returned. `attended_at` and `attended_by` keep the last values, so the state is never read from them.

### Tests
18. Add both tables to `TABLES` in `tests/conftest.py` and to `_APP_TABLES` in `tests/test_schema_migrate.py`, and update the tests that pin the catalog (see Context). New tests cover the acceptance criteria below.

### Docs
19. Update:
    - `docs/DATABASE.md`: diagram, both tables, the permission count, `sort_order` (14 is unused) and the seeded roles.
    - `docs/DOMAINS.md`: the portal domain, the data layer table and the permission count.
    - `docs/ARCHITECTURE.md`, `docs/README.md`, `README.md` and `CLAUDE.md`: the new domain wherever they list the domains.
    - `docs/CUSTOMER_PORTAL.md`: the status line (tables and domain base exist, the rest doesn't), the final columns, and what happens when the order is deleted.

## Acceptance criteria
Database tests need the local Postgres, with `TEST_POSTGRES_DB=plates_test_64`. They must run, not skip.

1. **Schema agreement.** `TestSchemaInvariant` passes with both tables included. A test also shows that their indexes and the sequence are the same from `init.sql` and from the migrations; today's invariant compares only columns and constraints.
2. **Idempotent migration.** A test in `tests/test_schema_migrate.py` applies the new migration twice with no error and no change in the `permissions` and `role_permissions` counts.
3. **Database rules.** Tests show that:
   - a second `open` pedido for the same user raises `UniqueViolation`, while another user, or the same user after submitting, can have one;
   - a repeated `number` and a repeated `production_order_id` are rejected;
   - deleting a pedido deletes its lines.
4. **State rules.** A pure unit test covers all 16 from/to pairs of the four states: 4 allowed, 12 refused.
5. **Transitions in the database.** Tests show that each allowed transition stores its fields, and that a refused one returns "not changed" and leaves the row as it was.
6. **Numbering.** A test shows the first submit gives `P-0001`, the next pedido gets a different number, a returned pedido keeps its number when resent, and 10000 formats as `P-10000`.
7. **Customer isolation.** For every customer-side repository function that takes a pedido or line id, a test shows that customer B can neither read nor change customer A's data.
8. **Open pedidos are personal.** A test shows that a second user of the same customer can't read or change the first user's open pedido, and can read it once submitted.
9. **Frozen once sent.** A test shows that lines and payment method can't change while submitted or attended, and can while open or returned.
10. **Order deletion.** A test deletes the linked order through `app.orders.service.delete_order` and finds the pedido kept, `submitted`, with no order, and able to be attended by another order.
11. **Catalog.** `tests/core/test_permissions.py`, `tests/core/db/test_roles.py`, `TestPermissions` and `TestRolesAndPermissions` pass with 14 codes, and `production` doesn't hold the new one.
12. **Roles screen.** A case in `frontend/test/roles-schema.test.ts` shows `customer_pedidos.review` under "Ventas". In the running app, `/users/roles` shows "Revisar pedidos de clientes" under *Ventas* when a role is opened.
13. **Dependencies.** `rg "app\.portal|from app import portal" app --glob "!app/portal/**"` finds no import, and the `app.` imports in `app/portal/` are only `app.orders` and `app.shared`.
14. **Docs.** Every file in requirement 19 describes the change, and `rg "\b13 codes|1 to 13|all 13" docs/DATABASE.md docs/DOMAINS.md` finds no stale count.
15. **PR description.** It lists the improvements made over the issue and the docs, each with its reason, or says there were none.

## Out of scope
- Endpoints, Pydantic API schemas, `openapi.json` changes, screens, sidebar entries and counts.
- The `customer` role, `portal.*` permissions, `users.customer_id`, portal accounts and invitations.
- Excel import, duplicate warnings, and plate or payment method validation.
- Creating an order from a pedido, `customer_pedido_id` in `POST /api/orders`, and any change to `app/orders/`.
- Staff lists, staff detail and count queries: they come with the staff endpoints.
- Service functions that combine the rules with the database, and rules such as refusing to submit an empty pedido.
- `CHECK` constraints, and the Siigo permissions (`sort_order` 16 and 17).
- Larger improvements: list them in the PR description as follow-ups.

## Assumptions
- **Order deletion uses `ON DELETE SET NULL`.** Intake asked to follow declarations. Blocking the deletion would change how orders work today, and cascading would lose the customer's pedido.
- **`attended_at` and `attended_by` stay after the order is deleted.** The foreign key clears only its own column, and clearing the rest would mean changing the orders domain.
- **A resend keeps the last return note and date.** They record why it came back; a new return overwrites them.
- **Any user of the customer may edit and resend a returned pedido.** The docs share sent pedidos across the customer's users but don't say who edits a returned one. This is a product choice; the endpoint task can narrow it.
- **Only open pedidos can be deleted.** The docs say a pedido sent by mistake is returned and its lines removed.
- **No `CHECK` on `status` or `line_type`, and no FK on `plate_type`.** The schema has no `CHECK` constraints, and an imported line may have no recognised plate type.
- **The new permission goes under "Ventas".** The point of sale handles these pedidos, and "Otros" is the fallback for unknown codes.
