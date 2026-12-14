VERDICT: PASS

## Summary
- Adds read-only GET /api/roles (users.manage, no-store, CSRF-exempt, registered) with tests, openapi.json and the regenerated typed client.
- Builds /users in Next following the customers pattern: URL state in nuqs, filters, table, create and edit panels, field-level API error placement, and the Zod rules that mirror service.py.
- nginx routes /users to Next and 301s the old /usuarios URLs, leaving /usuarios/roles on Flask. The Flask user routes, templates and their tests are removed and the other tests are repointed.
- FormField moved to shared components, a Switch was added, and the docs and nav are updated. No stale references to the removed routes are left in app, frontend or deploy.
- checks.sh passed (2107 tests).

## Findings
None.

## Notes
- The debounced-search hook is a third copy of the customers one. The spec accepted this, but it is worth moving to src/hooks if a fourth screen needs it.
