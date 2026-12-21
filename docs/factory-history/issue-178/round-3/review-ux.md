VERDICT: CHANGES

## Summary

- Round 2's four ux findings are fixed: the send dialog keeps its result, an unsaved line blocks sending, the import toast counts plates and the dialog's X reads "Cerrar".
- While editing a line, the customer can see an error on a plate that is correct and saved.
- Escape in the open *Tipo de placa* list closes the whole edit and drops the typed values.
- Enter on a bad value and *Continuar* without a payment method give too little feedback.

## Findings

1. Edit line (review-code.md, 1 and 2): "Guardado" can sit beside an old error under a valid plate, and a quick correction can stay unsaved under the previous value's error. Fix: the messages must describe the values on screen.
2. `frontend/src/features/portal/components/edit-line-form.tsx:62-63` Escape in the open *Tipo de placa* list also reaches the form's key handler, because React events bubble out of the select's portal. Probe: type *Cantidad* 1000, open the list, press Escape: the edit closes and the value is gone. Escape should close only the list (`keyboard`). Fix: ignore Escape that comes from the list, and add a test.
3. `frontend/src/features/portal/components/edit-line-form.tsx:64-67` Enter on an invalid value does nothing visible. Probe: *Cantidad* 1000 and Enter: no PATCH and no message until the field loses focus. Enter is one of the two ways to save, so a refused one must say why (`forms`: never a silent no-op). Fix: on Enter, mark the bad fields as touched and focus the first, as `finish` does.
4. `frontend/src/features/portal/components/submit-dialog.tsx:49` *Continuar* without a payment method shows "Elige la forma de pago." but focus stays on *Continuar* and the message is not a live region (probed), so a screen reader hears nothing. Spec requirement 10 asks for errors to be announced, and `forms` for focus on the first bad field. Fix: focus the first payment option.

## Notes

- A network error on *Enviar a INGSE* with a line in edit shows in the banner above the lines, which can be off screen on a phone. From reading the code.
- Still open from round 2: focus is lost when an edit opens or closes, and a plate typed but not added is not mentioned when sending.
- "Escribe la ciudad" would fit a free-text field better than "Elige la ciudad"; the API uses the same text.
- Judged from the code, component probes with a mocked API and direct calls to `clean_line`. The app was not started on port 5951: `factory/bin/test-user` creates a staff user, which cannot use the portal.
