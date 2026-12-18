DECISION: ACCEPT
RISK: medium
SURFACES: ui
RESCOPED: no

## Summary
- Accepted as written: *Buscar por archivo* becomes a panel on the Next.js `/orders` screen, and the last Flask `/records` route goes away.
- The backend is already in place: `POST /api/plate-lookups` runs the same `lookup_plates` as the Flask page, and `FileDropzone` already exists.
- The dependencies (#148, #153, #154) are merged, and `/records/search-pdf` is the only route left in `app/orders/routes/records.py`.
- Risk is medium because the change deletes a blueprint, its template, its nav entry and its tests across several files. No schema or money logic changes.

## Scope
Build:
- On `/orders`, the *Buscar por archivo* header button opens a panel (no full page load) holding a `FileDropzone` for a PDF or Excel (.xlsx) pedido. Dropping or choosing a file sends it to `POST /api/plate-lookups`.
- The result is a table with one row per plate of the pedido. Each row shows the plate (through `<Plate>`), its status ("Sin pedido" when no order has it, otherwise each order that holds it as a link that opens that order's panel on `/orders` via `?order=<id>`), and the production state. The file name of the lookup is shown, as the Flask page does.
- States: idle, uploading, the result (zero, one and many plates, with real plurals), and the API errors shown per the copy rules (an unreadable file says "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx)."; a missing file, a 403 and an expired session are handled too). The button and panel are shown only with the `records.view` permission the API already enforces.
- Parity with `records_search_pdf.html` and `POST /records/search-pdf`: every field and message there is either present or its removal is recorded in the PR.
- Delete the `/records/search-pdf` GET and POST routes, the `records` blueprint and its registration, `records_search_pdf.html`, the nav entry in `app/web/navigation.py`, `tests/web/test_records_search_pdf.py` and any other reference to them (docstrings, docs, `_nav.html` comment, nginx routing if any), so no Flask route under `/records` remains.
- Storybook stories for the new components, a Playwright test with the synthetic pedido (a plate with orders and a plate with none) and axe in light and dark mode, and the PR's "Review checklist" and improvements sections as the issue's acceptance criteria require.

Left out: saving anything from the lookup (as the issue says), and any change to `/api/plate-lookups` unless the parity review finds a missing field.

## Why
`app/orders/routes/records.py` now holds only the search-pdf bridge, and `app/orders/drafts_api.py` already serves the same `lookup_plates` result as JSON under the same `records.view` permission. `frontend/src/features/orders/components/orders-view.tsx` still links to the Flask page with a plain `<a href>`. So this is one front-end panel plus a contained deletion, which fits a single PR.

## Questions
