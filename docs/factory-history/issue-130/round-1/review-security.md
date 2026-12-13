VERDICT: PASS

## Summary
- Adds four `/api/customers` endpoints (search, detail, PATCH, ownership cards) plus a shared customer service used by the Jinja edit and the API.
- Every endpoint is behind `permission_required`: reads need `customers.manage` or `orders.capture`, and PATCH needs `customers.manage` only. Tests check 401, 403 for the production user, and 403 on PATCH for point of sale.
- The PATCH is exempt from CSRF, like `auth_api`, and is still guarded by the shared `X-Requested-With` check. The body is strict (`extra="forbid"`, strict str types) and validated by hand.
- No raw SQL is added: the search filters in Python over `list_customers`, and updates go through the existing parameterized repository. No secrets, no new dependencies, no schema change.

## Findings
None.

## Notes
- Point-of-sale users can now read customer PII (names, document numbers, phones, emails, addresses) through `GET /api/customers` and `/{id}`. This is not new exposure: `/ingest` (`app/orders/routes/ingest.py` `_customers_context`) already embeds the full customer list with those attributes in the page for the same role. The API returns it as JSON with `Cache-Control: no-store`.
- The list has no pagination or limit (out of scope in the spec). Any reader role can pull every customer's personal data in one request. That is acceptable for an internal authenticated API of a few hundred rows; consider a limit when the list grows.
- Error responses carry no internal details. `CustomerValidationError` messages hold field names only. A `UniqueViolation` becomes a 409 that echoes the canonical name the caller submitted, which is the same message the Jinja screen showed before.
- Jinja `POST /customers/<id>` is now stricter: a forged vocabulary value gets a 400 instead of being silently stored as NULL. It still has CSRF and `customers.manage`.
- `tests/web/test_token_flow.py` now sends `X-Requested-With` on `/api` routes so the auth guard itself is tested. The header check stays covered by `test_without_x_requested_with_is_403_and_changes_nothing`.
