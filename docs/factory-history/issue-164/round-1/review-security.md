VERDICT: PASS

## Summary
- Reviewed `GET /api/dashboard`, the new domain queries, the new home screen and the production board URL filters by reading the diff; I did not run the tests.
- Access control holds: a valid token is required (JSON 401 otherwise), and each block and KPI is queried and returned only when the token holds its permission.
- All new SQL takes its values as psycopg parameters; the f-strings splice in only module constants.
- The activity feed carries only a declaration's number, never the declarant's personal data, and responses are `no-store`.
- No new dependency, secret, public endpoint, upload path or raw HTML rendering.

## Findings
None.

## Notes
- The activity feed shows staff usernames to other staff: who saved an order (`records.view`), who moved a step (`production.view`) and who changed a price (`pricing.manage`). The spec asks for this.
- `/api/dashboard` is exempt from the CSRF token like the other JSON APIs; it has only a GET that reads.
- Cached dashboard data does not carry over to the next user: logout does a full page navigation to `/login`, which drops the in-memory query cache.
- The links from the API are built from fixed paths and integer ids, so `AppLink` receives no user-supplied URL.
- Not security: the docstring in `app/dashboard/__init__.py` describes `app.cash_summary` (domain and dependency rule), not this package. It looks like a copy left unedited and should be rewritten.
