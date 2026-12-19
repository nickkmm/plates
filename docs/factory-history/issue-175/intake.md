DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted the customer portal API for the user's open pedido: read it, add/edit/delete lines, import an Excel, and send it to INGSE.
- The dependencies are on `main`: `@portal_required` (customer id from the token only) is in `app/shared/auth.py`, and the isolated pedido SQL and state rules are in `app/portal/`.
- Risk is high because this is the first customer-facing write API. Cross-customer isolation, the `P-` numbering and the rate limit all need careful tests.
- API only. The portal screens and the sent pedidos/tracking endpoints come in later tasks.

## Scope
Build the customer-side JSON API for the open pedido under `/api/portal/pedidos/open`. Every endpoint uses `@portal_required`. The customer id and the user id come only from the token, never from the request.

- `GET /api/portal/pedidos/open`: the caller's open pedido with its lines, in the order they were added. If the caller has none, return an empty pedido (no id, no lines) and create nothing.
- `POST /api/portal/pedidos/open/lines` (201): add one line: a plate or a range (from-to), the plate type, the quantity and the city. The first line creates the open pedido. Plates are validated with `validate_plate`, as the point of sale does. An invalid plate gets a 400 with a Spanish message on the field.
- `PATCH` / `DELETE /api/portal/pedidos/open/lines/{id}` (200 / 204): edit or remove a line of the caller's open pedido, with the same validation. A line of another user or another customer, or a line of a pedido already sent, gets a 404 (the same answer as a line that doesn't exist).
- Duplicate warnings: line responses include `warnings` when a plate already appears in the same customer's own pedidos, for example "Ya la enviaste en el P-0231", or when it is already on another line of the same open pedido. Never check against other customers' data or the staff-side orders.
- Rate limit on line creation, about 300 lines per user per hour. Past it, answer 429 with a Spanish message. Count from the existing data (`customer_pedido_lines.added_at`) or another approach that needs no migration, if possible. The Excel import counts toward the limit too.
- `POST /api/portal/pedidos/open/import`: a multipart Excel of up to 5 MB, read with `parse_pedido_xlsx`. Its lines are added to the open pedido (created if needed), with the same validation and warnings. A file that is too large or doesn't parse gets a 400 with Spanish copy that says what happened and what to do.
- `POST /api/portal/pedidos/open/submit` `{payment_method}`: the method must be one of `PAYMENT_METHODS` in `app/shared/normalize.py`, the constant the point of sale uses. The pedido needs at least one line. Sending sets the payment method, assigns the `P-` number and sets `submitted_at`/`submitted_by` through `submit_pedido`, then returns the sent pedido. The pedido can't change after that, and the next line added starts a new open pedido.
- Pydantic schemas in `app/portal/schemas.py`, an `APIBlueprint` registered in `app/main.py`, the regenerated `openapi.json` and the regenerated frontend `schema.d.ts`.
- Tests in `tests/api/` for every endpoint: success, validation, 401 without a token, 403 for a staff token (including an admin), 404. Security tests: customer A's user gets 404 on customer B's lines, and a second user of the same customer can't see or edit the first user's open pedido.
- Update `docs/CUSTOMER_PORTAL.md` (API and Security, including the rate limit and the upload limit now in place). The doc's payment-method list differs from the code's `PAYMENT_METHODS`; the code is the source of truth, so make the doc match it.

Left out, as the issue says: the sent pedidos list and detail (`GET /api/portal/pedidos`, `/{id}`), editing and resending returned pedidos, the staff `/api/customer-pedidos` endpoints and every portal screen.

## Why
The groundwork this task needs is already merged. `app/shared/auth.py` has `portal_required`, which passes `customer_id` from the token. `app/portal/repository.py` already has the per-user and per-customer SQL: `get_open_pedido`, `create_open_pedido`, `add_lines`, `update_line`, `delete_line`, and `submit_pedido` with the `P-` sequence. `validate_plate`, `PAYMENT_METHODS` and `parse_pedido_xlsx` exist to reuse. So this is one cohesive API slice with no schema change. It is rated high risk because it is customer-facing, writes data and depends on strict customer isolation.
