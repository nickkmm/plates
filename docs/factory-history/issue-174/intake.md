DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written: the two customer pedido tables, the `app/portal/` base and the `customer_pedidos.review` permission fit in one pull request.
- The business rules are already settled in `docs/CUSTOMER_PORTAL.md`, including who reviews pedidos, so there are no questions.
- Risk is high because it adds a migration, which runs on production when the PR is merged, and grants a new permission.
- No endpoints or screens are included. The only visible effect is a new permission, "Revisar pedidos de clientes", in the roles administration.

## Scope
**Schema**
- A new idempotent migration, `0022_customer_pedidos.sql`, creates `customer_pedidos`, `customer_pedido_lines` and the sequence `customer_pedido_number_seq`, with the columns and references listed in the issue. If `0022` is taken on `main` by then, use the next free number.
- The database itself enforces: at most one `open` pedido per user, a unique pedido number, at most one pedido per production order, and deletion of the lines with their pedido.
- `status` stores only `open`, `submitted` or `returned`. "Attended" is not stored as a status: it means submitted with a production order linked.
- `init.sql` ends with the same schema and records the migration.

**Permission**
- `customer_pedidos.review`, "Revisar pedidos de clientes", is added to the catalog in the code and in the database with `sort_order` 15, and granted to `admin` and `point_of_sale` only. The catalog ends at 13 today; the gap at 14 is harmless, because only the order matters.

**Portal domain**
- Data access to create, read, update and delete pedidos and their lines, by customer and by user. Every customer-side query filters by `customer_id`, so one customer can never read or change another's pedido.
- Pure state rules: open to submitted, submitted to returned, returned to submitted, submitted to attended. Every other move is refused, including any move from attended.
- The number (`P-0001` format) is assigned on the first submit and kept when a returned pedido is sent again.
- The portal may depend on orders, never the reverse.

**Tests and docs**
- Schema agreement and the one-open-pedido rule, every allowed and refused transition, customer isolation in the queries, and the permission catalog.
- `docs/DATABASE.md` and `docs/DOMAINS.md` updated.

**For the spec to settle:** deleting a production order is possible today, so state what happens to a pedido linked to it, following how declarations linked to an order are handled.

**Left out:** endpoints, screens, the `customer` role and `portal.*` permissions, `users.customer_id`, portal accounts, Excel import, and creating an order from a pedido. Improvements found while building must stay inside this scope; larger ones go in the PR description as follow-ups.

## Why
`docs/CUSTOMER_PORTAL.md` records the decisions this needs, and nothing like it exists yet: there is no `app/portal/` and no pedido table. The line columns match `ParsedLine` in `app/orders/pdf_extract.py`, and the catalog in `app/auth/permissions.py` already has a test that keeps it equal to the database. The latest migration in the checkout I read is `0021_order_deliveries.sql`, so `0022` is the next number there.
