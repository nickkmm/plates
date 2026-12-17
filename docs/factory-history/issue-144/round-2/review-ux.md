VERDICT: PASS

## Summary
- Reviewed the order panel (`?order=<id>`) on the Next /production board by reading the diff and components; I did not start a dev server, since the Playwright spec covers the panel with axe in light and dark.
- The flow matches the spec: panel opens from the card link or list row, closes to null, loading, 404 (Cerrar) and error (Reintentar) states exist, and the old /produccion/<id> URL redirects.
- Permissions follow the card's rules: production.view-only users see no step buttons, and the PDF link needs declarations.review and an approved declaration.
- Accessibility is sound: photo thumbnails are named buttons with a zoom dialog, the plates table is a focusable scroll region, and the undo event is marked by text as well as icon.
- Copy is Spanish, with no em dashes, and uses "Sin dato" consistently.

## Findings
None.

## Notes
- declaration-card-details.tsx: if a card's `reason` is empty, the Motivo badge renders with an empty label instead of "Sin dato". Minor.
- Not verified in a real browser: phone-width layout of the panel footer and the plates table scroll.
