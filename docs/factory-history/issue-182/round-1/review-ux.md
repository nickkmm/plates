VERDICT: PASS

## Summary
- With the flag on the field says "Se asigna al guardar", is not required or validated, and a file's number appears as one line of help.
- After a save the toast names the assigned number and the focus goes to Fecha; Reemplazar is never offered.
- The form waits with the existing skeleton; a failed read shows a message with "Reintentar", and an open form survives a failed refetch.
- Copy is Spanish, uses "tú" and says how to recover. The `replace` refusal has no field, so it goes to the banner; the ALISTAMIENTO one goes under the customer.
- Users without `orders.capture` still get the no-permission screen before any settings request.

## Findings
None.

## Notes
- Judged from the code, the tests and API calls for the settings and the two refusals; no browser.
- `use-save-order.ts`, `refuse`: if the flag is turned off while a tab is open, the error focuses the read-only field, then the refetch swaps it for the typed one (a different component), so the keyboard focus is probably lost. Not confirmed in a browser. The message stays under the field, and it can only happen once per flag change.
- The read-only field is skipped by Tab (`tabIndex={-1}` in `text-field.tsx`). That is the existing rule for locked values, but build.md's audit calls it "focusable", which is true only by click or script.
