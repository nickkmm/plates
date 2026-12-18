VERDICT: PASS

## Summary
- Adds an exact `customer_id` filter to `GET /api/production-orders` and a *Listos para entregar* section on the point of sale that reuses the existing `DeliveryPanel`.
- The endpoint keeps its `production.view` check; the new filter only narrows what that role could already list, so no new data is exposed.
- SQL stays parameterized (`o.customer_id = %s` with a parsed int); input is validated in the service and a bad value is a 400 `invalid_filter`.
- The front end gates the section behind `production.view` and `production.deliver`; delivery still goes through the server-checked delivery endpoint, with no new delivery rule.
- No new dependencies, secrets, migrations or data files in the diff.

## Findings
None.

## Notes
- app/production/service.py:291 `_parse_customer_id`: a digits-only value longer than Python's 4300-digit int conversion limit raises `ValueError` and gives a 500, not a 400. Only logged-in `production.view` users can reach this and it leaks nothing, so it does not block. A length cap (for example `len(text) > 18` raising `InvalidFilterError`) would make it a clean 400. Very large values that still parse are bound as numeric by psycopg and compare correctly.
- The `Can` wrappers in `order-summary-panel.tsx` only hide the UI. Authorization is enforced server-side by `permission_required` on the list, detail and delivery endpoints, which this branch does not change.
- React renders order numbers and plates as text (no `dangerouslySetInnerHTML`), and the error state shows a fixed Spanish string, not server error details.
