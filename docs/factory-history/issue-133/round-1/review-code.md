VERDICT: PASS

## Summary
- Adds GET /api/inventory and POST /api/blank-preparations with a service layer, schemas and the exact validation messages from the spec.
- Deletes the Jinja inventory page, its blueprint, template and tests. The nav now uses the literal /inventory path and nginx routes it to Next.
- Adds the Next /inventory screen (stock cards, ORNAMENTAL card, recent table, side-panel form with ?registrar=1), with stories, Vitest and e2e tests.
- Docs, openapi.json and schema.d.ts are updated. checks.sh passed on this commit.

## Findings
None.

## Notes
- A non-string prepared_by answers invalid_body (the spec has no message for it). That is a reasonable choice and the build log says so.
- insert_blank_preparation now returns the row, and the /ingest caller ignores it, as the spec asked.
- The service validation, the Zod schema and the API messages match line for line, and the quantity cap and bool rejection are handled.
