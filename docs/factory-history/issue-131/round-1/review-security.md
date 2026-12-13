VERDICT: PASS

## Summary
- /customers moves from Flask (Jinja pages and routes deleted) to a Next screen that uses the existing /api/customers API. The API, its permission checks and openapi.json are unchanged.
- The server still enforces access: reads need customers.manage or orders.capture, and writes (PATCH) need customers.manage. The client-side usePermission gate only affects what the screen shows.
- The new redirect (`/customers/:id(\\d+)` to `/customers?customer=:id`) only matches digits, so it can't be used as an open redirect. The nginx customers.conf only proxies to `$front` and sets no headers.
- No raw HTML is rendered, no secrets or real data are committed, and no dependencies were added. The test fixtures are synthetic.

## Findings
None.

## Notes
- `app/web/navigation.py` `nav_url()` passes any target that starts with "/" through unchanged. That is safe because NAV_ITEMS is a static list in the code, not user input. A future entry must not be built from request data.
- `declaration_detail.html` builds `/customers?customer={{ id }}` from integer ids. Jinja autoescape stays on, and the links are still shown only to admins.
- `ApiError.fields` keeps only string values from the error body, and React renders them as text. There is no XSS path.
- `(app)/customers/error.tsx` logs the error to the browser console, not to Sentry. That matches the existing `(app)/error.tsx`, and the API's error bodies carry no personal data beyond what the user is already shown.
- The CSRF test for the deleted Flask POST was removed. The PATCH goes through /api, which still requires `X-Requested-With` through the shared client, so CSRF coverage is not reduced.
- `test_flask_answers_404_to_the_old_customers_pages` confirms there is no leftover unauthenticated Flask path.
