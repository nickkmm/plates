VERDICT: CHANGES

## Summary
- The flows match the spec: read, return with a note, create the order, and each role sees only what it may use. Focus is handled after every action.
- Copy is Spanish, uses "tú", has real plurals and one term throughout.
- One problem: changing tabs can say there are no pedidos when there are.
- Judged from the code and the API; no browser was used.

## Findings
1. `frontend/src/features/customer-pedidos/api/use-customer-pedidos.ts:23` with `components/pedido-list.tsx:34`: the first time a tab is opened, the list shows the previous tab's rows until the answer arrives, under the new tab's name.
   - **Effect:** with nothing *Por atender* (the normal state once staff are up to date), clicking *Atendidos* says "No hay pedidos atendidos" beside a count of, say, 5. With pedidos waiting, they appear under *Devueltos* or *Atendidos* and can be opened. It lasts one request, or several seconds while a failed request is retried twice.
   - **Cause:** `placeholderData: keepPreviousData` keeps the other tab's `items`, and `PedidoList` picks its message from the new `tab`. Confirmed with the installed TanStack Query: after the key changes, `data` is the previous list, with `status: "success"` and `isPlaceholderData: true`.
   - **Fix:** keep the previous data for the tab counts only, and pass `items={undefined}` while `isPlaceholderData`, so the skeleton shows (requirement 5 asks for one). Add a test that changes tab with a pending answer.

## Notes
- The wrong times on this screen are finding 1 of `review-code.md`; staff see them in the list and in the detail.
- `return-dialog.tsx`: opening the dialog and cancelling without typing can leave the "Escribe qué debe corregir..." error showing when it is opened again, because the form outlives the dialog. `RejectDialog` is built the same way.
- The empty tabs offer no action. That is right here: pedidos come from customers.
- The dialog promises that the customer will see the note and can fix the pedido, which needs #298. The PR body already asks to merge #298 first.
- `/declarations` has the same tab behaviour, with a generic message. It predates this branch.
