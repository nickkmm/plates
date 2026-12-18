VERDICT: PASS

## Summary
- Adds the Next.js `/orders/duplicates` screen over the existing `/api/plates` endpoints, with no API, schema or permission change.
- The Jinja `/review` routes and template are deleted. nginx answers `/review` with a relative 301 and sends only `/orders/duplicates` to Next.
- Access control stays on the server: every `/api/plates` endpoint still requires `duplicates.review`, and the writes still need `X-Requested-With`. The client-side permission check only decides what the screen shows.
- No raw HTML rendering, no new dependencies, no secrets or business data committed.

## Findings
None.

## Notes
- Removing the old `POST /review/update|resolve|delete` routes also removes a write path that skipped the API's validation (it saved any typed plate number). That shrinks the attack surface.
- The access tests that used to hit `/review` now hit `/api/plates` with the same roles (`production` and `point_of_sale` get 403, admin gets 200, a signed-out user is redirected to login). The CSRF case moved to `/records/<id>/save`, so CSRF coverage of a remaining Flask form is kept. A new test checks that Flask answers 404 to `/review`.
- Customer names and plate numbers are rendered as React text, so they are escaped. Toast messages use only the plate name. `error.tsx` logs the error with `console.error` in the browser only, like the other screens' error boundaries; nothing is sent to the server or shown to the user.
- `duplicates.conf` uses exact-match locations, so it can't capture other paths, and `absolute_redirect off` keeps the Location from leaking the internal host and port.
