VERDICT: PASS

## Summary
- Reviewed the new Next /declarations split-pane inbox, the retired Jinja pages and the nginx redirects.
- Ran the job's Playwright spec (e2e/declarations.spec.ts): 6 of 6 passed. It covers A to approve and advance, R with a blank-reason error, Crear pedido, no sideways scroll at 375 px, and axe in light and dark.
- Read the review bar and reject dialog: visible labels, a field-level error with aria-describedby, focus in the reason field, Cancelar and Esc, and Spanish verb-first buttons. Keyboard shortcuts are exposed with aria-keyshortcuts.
- I did not drive the page against real Flask. Signing in is not allowed, so I relied on the stubbed-API e2e run.

## Findings
None.

## Notes
- A approves at once and the API cannot undo it. The spec accepts this. A confirmation or undo toast could be considered later.
- Crear pedido goes to /ingest, as the spec says, because /orders/new does not exist yet.
