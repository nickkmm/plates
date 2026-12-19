VERDICT: PASS

## Summary
- Adds the portal open-pedido API (6 operations under /api/portal/pedidos/open), all behind @portal_required, with ids taken only from the token.
- Rules live in app/portal/service.py and the SQL in app/portal/repository.py. Line ownership is checked against the caller's open pedido, so other customers, other users and sent pedidos all get the same 404.
- Covers the spec: required city (per the user's correction), duplicate warnings from the customer's own data only, the 300 lines/hour limit, the 5 MB Excel-only import (all or nothing) and the submit with the P- number.
- Contract, typed client, EXPECTED_OPERATIONS and docs are updated, with 73 new DB tests. checks.sh passed (2588 tests, mypy, ruff).

## Findings
None.

## Notes
- The import route declares 413 in the contract, which comes from the global MAX_CONTENT_LENGTH. The 5 MB rule itself answers 400 file_too_large as specified.
- The rate limit is count-then-insert, so two parallel requests can overshoot it slightly. That is acceptable for an abuse limit.
