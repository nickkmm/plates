VERDICT: PASS

## Summary
- /orders/new now fills from a pedido file or ?declaration_id=N, asks before replacing typed data, and shows notices under their fields.
- The drafts API returns {field, message} notices and customer_id. POST /api/orders answers 409 declaration_unusable with attended_order, and openapi.json and schema.d.ts are regenerated.
- pos.conf, next.config.ts, the nav, the palette and Crear pedido moved to /orders/new. The /ingest routes, templates and tests are deleted, and their coverage is mapped in build.md.
- factory/checks.sh passed (2672 pytest tests passed; the end of the checks output shows no failures). I read use-prefill.ts, draft-from-api.ts, and the service, api, nginx and next.config diffs and found no bugs.

## Findings
None.

## Notes
- I did not re-read every one of the 114 changed files. My review rests on the passing checks and the build.md acceptance mapping, plus a read of the core prefill logic and the server changes.
- The core prefill logic matches the spec, including the blank date for a file, the blank plate type, and removing declaration_id from the URL once the load settles.
- The merge-outside-sale-hours note for the PR text is in build.md.
