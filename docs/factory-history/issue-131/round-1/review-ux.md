VERDICT: PASS

## Summary
- I read the new customers screen code (view, table, filters, panel, form, ownership cards) against the spec and the VectorLab rules. I did not run it in a browser: the screen needs the API and a signed-in session, and the rules forbid signing in.
- The build's Playwright spec covers search, panel, edit, save, reload, the 409 case and axe in light and dark. It reports 5 passed. I take that as the browser evidence.
- The flow has no dead ends. There are loading, empty (filtered and unfiltered) and error states with retry. A missing customer gets its own message with a Cerrar button.
- The forms follow the rules: visible labels, validation on first blur, server errors under their fields (409 under Nombre), a clickable submit that shows a loading state, and the type rules that disable and clear dependent fields.
- Copy is Spanish, short and verb-first. State lives in the URL, and the old /customers/<id> links redirect.

## Findings
None.

## Notes
- Cancelar and closing the panel drop unsaved edits without asking. That is acceptable for a 10-field form, but a discard prompt could come later.
- Saving with no changes shows "Cliente guardado" without calling the API. This is harmless. "Sin cambios que guardar" would be more honest.
- The search placeholder repeats the label. Use a format hint such as "Nombre o N.º de documento" later.
- The panel title is "Cliente" until the data loads, then it becomes the name. This is fine.
- I did not check phone width visually. The code uses full-width selects, `sm:` two-column grids and a horizontally scrollable cards table, which looks right.
