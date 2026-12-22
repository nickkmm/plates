VERDICT: CHANGES

## Summary

- The flow matches the spec: labels, Spanish copy, plurals, empty state, returned banner and the amended range and empty-pedido behaviour.
- A double click on *Continuar* sends the pedido and skips the irreversible-action confirmation.
- Closing a line right after editing it can hide a refused save, or leave "Guardando…" on screen.
- An invalid *Agregar placa* does not take the customer to the first error.

## Findings

1. `frontend/src/features/portal/components/submit-dialog.tsx:99-117` *Continuar* and *Enviar pedido* are the same DOM button (same position in the ternary, no `key`). In a vitest probe, two quick clicks on *Continuar* posted `/open/submit`. A double click or double tap therefore sends the pedido before the customer can read "Después de enviarlo ya no puedes cambiarlo.". Fix: make the confirmation a separate step that the second click can't trigger. Distinct keys give a new node, but the second tap can still land on it, so also move focus to the confirmation and ignore activation from the same double click. Add a test.
2. Edit line, `edit-line-form.tsx:26-41` (causes in review-code.md, 1 and 2): the customer sees "Guardado" when the last field was not saved, "Guardando…" that never ends after *Cerrar edición*, or nothing at all when INGSE's API refuses the plate. Fix: the status must reflect the line's real state, and a refused save must stay visible with its message under the field.
3. Undo, `line-row.tsx:34-36` (review-code.md, 3): a failed *Deshacer* says nothing, so the customer believes the plate is back. Fix: show the error toast.
4. `frontend/src/features/portal/components/new-line-form.tsx:25` An invalid submit shows the messages but moves neither focus nor scroll to the first bad field (`forms` hard rule). On a phone the button is below the whole form, so an error on *Tipo de placa* can be off screen, and nothing is announced to a screen reader. Fix: focus the first invalid field, for client errors and for `invalid_fields` from the API.

## Notes

- Closing an edit whose draft is invalid discards it without a word. Worth deciding together with finding 2.
- "Elige la ciudad" is the message of a free-text field; "Escribe la ciudad" would fit better. The API uses the same text.
- The empty-pedido alert returns by itself if the customer adds a line and then deletes them all (`triedEmpty` is never reset).
- Judged from the code and component probes. The app was not started on port 5951, so the API flows were not exercised as the test user.
