VERDICT: PASS

## Summary
- The Next.js /cash-summary screen matches the spec. It has the nuqs range, presets, KPI cards with the tooltip, the missing-price popover, per-day tables, the PDF download through the API client, and the 400, 403 and empty states.
- The shell nav and palette, the nginx route and its three locations, and the Flask nav and landing are updated. The Jinja page, its blueprint and its tests are removed, and the 404 and nav tests are added.
- The API, schemas, openapi.json and the generated client are untouched. Checks passed on this commit.
- The builder's two spec discrepancies are reasonable: the seeded point_of_sale role has orders.capture, and the service.py docstring is left alone because AC 9 forbids changing that file.

## Findings
None.

## Notes
- The `service.py` docstring still says "behind /cuadre". That is the spec's own conflict between requirement 26 and AC 9. It is worth a follow-up docstring touch.
- The 400 banner path hides the PDF button, and the picker gets null for a malformed range, so the controls stay usable.
- The missing-price list drops the plate type. The parity list in the PR records it, and it is a follow-up for an API change.
