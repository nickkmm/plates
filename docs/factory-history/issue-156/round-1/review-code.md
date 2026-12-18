VERDICT: PASS

## Summary
- New Next.js split-pane screen /orders/duplicates (feature `duplicates`) with the list, comparison against every match, inline edit, *No es duplicado* with *Deshacer*, and *Eliminar* with a confirmation.
- nginx routes the new URL and 301s /review; nav, dashboard, navigation.py and ingest.html point to it. The Jinja page, its route and its tests are removed, and the tests that used /review were moved.
- `activeNavEntry` makes only the most specific menu entry active and decide `legacy`.
- No API, schema or migration change. The gate passed, and tests, e2e, stories and docs are present.

## Findings
None.

## Notes
- CLAUDE.md still lists review.py and /review under app/orders. The builder recorded this as a follow-up because the file is protected.
- The list, row and focus logic now exists in both declarations and duplicates. This is a reasonable follow-up, and the spec put the refactor out of scope.
- The edit toPatch logic (is_voided plus only the changed fields, cleared number as null) and nextPlateId match the spec.
