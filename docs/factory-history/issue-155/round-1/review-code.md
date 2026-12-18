VERDICT: PASS

## Summary
- *Buscar por archivo* is now a side panel on /orders (`?lookup=1`) over `POST /api/plate-lookups`, with the shared `FileDropzone`, a per-plate result table and the lookup-to-order-and-back flow.
- The Flask bridge (`app/orders/routes/`, template, nav endpoints, web tests) is deleted. nginx and `next.config.ts` redirect `/records/search-pdf` to `/orders?lookup=1`, and the nginx test covers it.
- The old lookup behaviours moved to the API tests, and the other web tests were retargeted to remaining routes. `openapi.json` and `schema.d.ts` are unchanged.
- Components are small, split between fetching (panel) and rendering (body, results, rows), with stories, vitest and e2e tests. Docs are updated.

## Findings
None.

## Notes
- The custom `parseAsFlag` instead of `parseAsBoolean` is justified: nuqs' boolean parser only reads "true", so the `?lookup=1` redirect would not open the panel.
- The 413 mapping to `FILE_TOO_BIG` goes beyond requirement 9, but it is sensible and matches the point of sale.
- The reflowed comment in `_nav.html` has one long line; cosmetic only.
- `ARCHITECTURE_AND_POS_PLAN.md` still names the bridge; leaving it as a historical record is reasonable.
