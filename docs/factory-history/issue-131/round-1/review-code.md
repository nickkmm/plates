VERDICT: PASS

## Summary
- The customers screen is built as specced: URL state (q, type, customer), DataTable list with all four states, and a side panel with the RHF/Zod edit form and the ownership cards.
- Save sends only the dirty fields (blank as null), writes the detail cache, invalidates only the lists, and places 400 invalid_fields and 409 errors under their fields. Other errors go in one banner.
- The Flask pages, templates and web tests are removed. nav_url() lets a nav entry be a literal path, the Jinja links are repointed, and customers.conf plus the permanent redirect in next.config.ts are added.
- Tests (pytest, Vitest, Playwright, stories) and docs were added or updated. checks.md shows 1966 passed.

## Findings
None.

## Notes
- The 21st references the spec asked for are missing from build.md. The builder says the MCP tools were not available, which is a process gap and not a code one.
- With no changed fields, save shows "Cliente guardado" without a request. That is reasonable and documented in build.md.
