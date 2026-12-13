VERDICT: PASS

## Summary
- Adds GET /api/plate-type-prices and PUT /api/plate-type-prices/{plate_type} in app/pricing (schemas, service, api), following the customers pattern.
- Builds the Next /prices screen with inline MoneyInput editing, Enter/Esc keys, field errors and a toast with Undo only when a previous price existed.
- Routes /prices to Next and 301s /precios in nginx; removes the Flask route, template and old tests. The remaining tests were moved to other permission checks.
- checks.sh passed (1998 tests). The API, service and nginx tests, the OpenAPI regeneration and the front-end unit and e2e tests were added.

## Findings
None.

## Notes
- CLAUDE.md still says app/pricing/ holds "routes (routes.py)" and that templates stay in app/web/templates. After this change app/pricing/ has no routes.py. Consider listing it like app/customers/.
- The Undo path for "Sin tarifa" is correctly omitted, since the API cannot clear a price.
