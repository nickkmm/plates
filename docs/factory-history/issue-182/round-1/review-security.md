VERDICT: PASS

## Summary
- The one new route, `GET /api/orders/settings`, requires `orders.capture` and answers only a boolean. Checked live: 401 without a session, 200 with `no-store` when signed in; the 403 is covered by a test.
- `POST /api/orders` keeps its permission and CSRF check: without `X-Requested-With` it answered 403 live.
- The counter's SQL is constant or uses placeholders.
- The client can't choose or influence the assigned number: the typed one is ignored with the flag on.
- No personal data in new logs or errors; no new dependency, secret, portal or public endpoint.

## Findings
None.

## Notes
- The cutover command prints a stored order number when it refuses, to the operator's terminal only.
