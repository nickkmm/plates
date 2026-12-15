VERDICT: PASS

## Summary
- The /ingest save flow moved into `app.orders.service.create_order`. The Jinja `POST /ingest` and the new `POST /api/orders` both call it.
- `POST /api/orders` is behind `@permission_required("orders.capture")`, the same permission as `POST /ingest`. The shared `/api` `X-Requested-With` check applies, and `TestAccess` covers 401, 403 without the permission and 403 without the header.
- The body is validated with pydantic (`OrderCreate`: typed dates, `unit_price`/`quantity` ints >= 0, a closed `line_type` Literal), and a bad body gets a generic `400 invalid_body`. All SQL goes through the existing parameterized repositories, and the diff adds no new SQL.
- The declaration is now re-checked by id, range-guarded (`MAX_DECLARATION_ID`) and linked to the id this call inserted, in the same transaction. This closes the old link-by-number lookup, which could attach a declaration to the wrong order.
- Logs keep today's lines (username, order number, plate count) with no customer personal data. No secrets, `.env`, data files or new dependencies are committed.

## Findings
None.

## Notes
- The 409 `order_number_exists` / `duplicate_plates` bodies return other orders' `requested_by` (customer name), number and date. The spec asks for this, and `orders.capture` can already get the same data through the exact-number or plate lookup on `GET /api/orders`, so nothing new is exposed.
- `OrderCreate` puts no maximum length on its strings and no cap on the `lines` list. The endpoint is authenticated and staff-only, so this is not blocking. A `max_length` on `lines` and the free-text fields would limit oversized requests from a compromised session.
- `OrderCustomerIn.email` is free text (not `EmailStr`), the same as the old form path. This is a data-quality point, not a security one.
- The Jinja catch-all still renders `Error: <exc>` on unexpected exceptions, which can show internal DB error text to staff. This already happened before the change, and this change does not make it worse.
