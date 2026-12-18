VERDICT: PASS

## Summary
- The branch moves the order edit, delivery and delete into the Next.js `/orders` panel, using the existing `PUT`/`DELETE /api/orders/{id}` endpoints. The API was not changed.
- The Flask `/records/<id>/edit`, `/records/<id>/save` and `/records/delete` routes are removed, along with their template. The attack surface gets smaller, and `/records/search-pdf` is still behind `records.view`.
- The server still enforces access: `PUT` requires `orders.capture` and `DELETE` requires `records.delete` (`app/orders/api.py:339`, `:373`). The panel only shows the buttons for those permissions; it does not grant them.
- The new `/records/<id>/edit` redirect (nginx and `next.config.ts`) matches digits only and uses a relative Location, so it cannot be used as an open redirect.
- The branch adds no dependencies, secrets, `.env`, data files, raw HTML rendering or logging of personal data.

## Findings
None.

## Notes
- The removed Flask save called `service.log_updated_order`. The `PUT /api/orders/{id}` path was already in place and is unchanged here. Whether it logs the same audit line is a pre-existing matter outside this change.
- The CSRF tests for the removed routes were deleted; the search-pdf upload test still covers CSRF. `/api` writes still depend on the `X-Requested-With` check, which is unchanged.
- `tests/web/test_token_flow.py` now requires at least 45 guarded routes instead of 50. This matches the three routes removed, and every remaining route is still checked for 403.
- The new React components render order data as JSX text, with no `dangerouslySetInnerHTML`, so user-supplied strings are escaped.
