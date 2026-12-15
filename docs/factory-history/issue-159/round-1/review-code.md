VERDICT: PASS

## Summary
- Adds GET list, GET detail and PATCH (approve, reject, notarized mark and undo) on /api/declarations behind declarations.review only.
- The flag explanations, card summary, reason filter and notarized rule moved to service.py, and routes.py calls them. The Jinja pages keep the same behaviour, and tests/web/test_declarations.py is untouched.
- The stage counts run in one SQL query, and the list resolves attended orders with one batch lookup (production_order_refs).
- The contract (openapi.json, schema.d.ts), docs/WEB.md, ARCHITECTURE.md and CLAUDE.md are updated, with API, service and db tests added.

## Findings
None.

## Notes
- The detail builder runs a couple of single-row lookups per card (customer, ownership card, flag details). That is fine with MAX_CARDS at 30 on a detail screen.
- The PATCH does the 404 check, the write and the re-read in three separate connections. This is harmless, since the write is committed before the re-read.
