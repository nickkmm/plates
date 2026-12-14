VERDICT: PASS

## Summary
- Replaces the Flask `/precios` editor with `GET`/`PUT /api/plate-type-prices` and a Next `/prices` screen; nginx sends `/prices` to Next and 301s `/precios`.
- Writes stay admin-only (`pricing.manage`); the PUT is CSRF-exempt like the customers API and protected by the global `X-Requested-With` check, with tests for 401, 403 and `missing_requested_with`.
- Input is validated by hand (JSON integer, > 0, <= NUMERIC(12,2) max, no extra keys) and reaches SQL only through the existing parameterized `repository.set_price`.
- No new dependencies, no secrets or business data in the diff, and no raw HTML rendering in the new front end.

## Findings
None.

## Notes
- `app/pricing/api.py:79`: the GET now also admits `orders.capture` (point of sale), which the Flask page did not. The spec asks for it, the data is the suggested price per plate type (no customer data), and point of sale already sees these prices through order capture, so this is a deliberate, low-risk widening. Writes still require `pricing.manage`, and `tests/api/test_pricing_api.py` covers point of sale and production getting 403 on PUT.
- `app/shared/auth.py:142`: the `permission_required` docstring says every protected route uses one code; the GET passes two. Harmless (`any()` semantics, read-only route), but the docstring could be updated.
- `app/pricing/service.py` echoes the submitted value in `"'<value>' no es un precio válido."`. It is returned as JSON to the same caller and rendered as text by React, so it is not an XSS vector.
- `plate_type` from the path is checked against `PLATE_TYPES` before any SQL; an unknown type is a 404 with no DB write. Nothing new is logged.
- `deploy/nginx/routes/prices.conf` has no `proxy_set_header`, and `absolute_redirect off` keeps the 301 relative, so it does not leak the internal host or port.
