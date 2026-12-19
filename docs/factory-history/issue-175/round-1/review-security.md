VERDICT: PASS

## Summary
- Adds the customer portal open-pedido API (`/api/portal/pedidos/open`: read, add/edit/delete lines, Excel import, submit) in `app/portal/api.py`, `service.py`, `schemas.py` and two new repository queries.
- Every route is `@portal_required`; `customer_id` and the user id come only from the access token, never from the path, query or body. Staff tokens (admin included) get 403.
- PATCH/DELETE check that the line is in the caller's own open pedido in the same transaction, then call repository functions that also filter by `customer_id`/`user_id` in SQL. Any other line gets the same 404, so the answer doesn't reveal whether the line exists.
- All new SQL is parameterized. The duplicate-warning query uses the existing `_VISIBLE` filter, so other customers and other users' open pedidos stay hidden.
- Abuse limits are in place: 300 lines per user per hour (429), a 5 MB Excel cap with a check of the file's leading bytes (magic bytes), and the existing zip-bomb and row caps of `xlsx_extract`. There are tests for isolation, auth, CSRF header and `no-store`.

## Findings
None.

## Notes
- `app/portal/service.py` `_check_line_limit`: the limit counts only the lines still stored (as the spec asks, following `login_attempts`). A user can delete lines and add more, and two concurrent requests can both pass the check. This doesn't block the change: storage stays bounded at about 300 rows per user per hour, and the endpoints need a portal login. To make it strict later, count insert events or take a per-user advisory lock.
- `app/portal/service.py` `import_lines`: every parsed line is validated before the rate-limit check. An invalid Excel with many rows returns one field error per row, but `xlsx_extract.MAX_ROWS = 500` bounds that, so it is fine.
- Duplicate warnings show `P-` numbers of pedidos sent by other users of the **same** customer. The spec intends this, and it is data of the same customer account.
- `read_uploaded_pedido` logs a parser crash with `logger.exception` and no file contents, so no customer data goes into the logs or Sentry from this path. The view never echoes the user's input back except in the cleaned plate strings.
- No new dependencies, migrations, secrets or business data files in the diff.
