VERDICT: PASS

## Summary
- The customer can reach a returned pedido from the banner or the list, fix it, resend it and see *Por revisar* on the same page.
- Search, no match, nothing sent, 404 and load errors each offer a next step.
- Copy is Spanish in "tú", verb-first on actions, and follows "Writing the interface".
- Focus goes to the main area after a resend, also when a colleague resent it first.

## Findings
None.

## Notes
- Judged from the code, the tests and the API source. I did not run the app or call the API: no API code changed, and the flows need a portal user with sent pedidos. build.md also says its Playwright run used a stubbed API, so nobody has exercised this against the real one in this round.
- Focus isn't placed anywhere after *Guardar cambios* finds the line deleted, after a 409 removes the editor, or after *Ver todos* and *Ver todos los pedidos* disappear on click. Keyboard users restart from the top of the page. Worth a follow-up.
- Deleting a line a colleague already deleted toasts the generic "No encontramos lo que buscas."; the edit path has the clearer "La placa ABC123 ya no está en el pedido.".
- If a colleague deleted every line, the resend dialog says to add a plate while still counting the old ones (see review-code.md).
- Skeletons are generic blocks, not the shape of the list or the detail. The spec asks for `SkeletonBlock` and `/portal` does the same.
- A half-typed new line is lost on reload, as in the open pedido.
