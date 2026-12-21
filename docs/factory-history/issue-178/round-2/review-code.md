VERDICT: CHANGES

## Summary

- Round 1's three code findings are fixed: quick edits are serialized and all sent, a refused or late save is shown, and a failed *Deshacer* toasts. Each has a vitest.
- The range count matches between Python and TypeScript, the API refuses mismatched quantities, and docs follow the code.
- The submit result is still lost when the dialog is closed while sending.
- An unsaved edit does not stop the pedido from being sent with the old value.
- The import toast counts lines, not plates.

## Findings

1. `frontend/src/features/portal/components/submit-dialog.tsx:37-62` `close()` runs while the submit is pending (Escape, the X, a tap outside) and calls `submit.reset()`, so the per-call `onSuccess` and the error never show. Probe with a held response: on success the pedido is sent and the editor empties with no "Enviamos tu pedido P-…" toast; on a 500 nothing is shown at all. Spec requirement 7 asks for both. Fix: ignore close requests while `submit.isPending`, or handle the outcome where it survives the close. Add a vitest for success and failure.
2. `frontend/src/features/portal/components/pedido-editor.tsx:51-55` `handleSend` ignores the line being edited. Probe: edit *Cantidad* to 1000 (refused by the client check), blur, *Enviar a INGSE*, *Continuar*, *Enviar pedido*: the submit goes out with the old quantity and no PATCH was made. The same path is open to an API-refused or still pending save. Sending can't be undone. Fix: before opening the dialog, wait for the open line's save; if it is incomplete or refused, don't open it and focus the bad field. Add a vitest.
3. `frontend/src/features/portal/components/pedido-import.tsx:31` The toast uses the number of new lines as the number of plates. Probe: importing one range of 20 toasts "Agregamos 1 placa" beside "20 placas en tu pedido". Fix: use the difference in `plateCount` (the sum of quantities, as everywhere else on this screen), with a test that imports a range.

## Notes

- `pedido-editor.tsx:28` checks `pedido.isError` without checking for data, so a failed background refetch replaces a loaded editor with the load error (probed after a successful edit). *Reintentar* recovers it. `dashboard-blocks.tsx` uses `!data && isError`.
- After Escape during a pending save, reopening the line before the refetch starts from the old values, so a later save could write them back. Narrow, from reading the code, not reproduced.
- When a range holds 500 to 999 cars, the API message offers "N o 2N" although 2N is over the 999 limit. The screen's own check prevents this; only an import could show it.
- Still open from round 1, not blocking: the fixed 50 % import progress and `bodyOf`'s fallback to quantity 1.
- Probes ran in a scratch copy of the branch. The suite, lint and build were not rerun as a gate (`checks.md`: GATE: PASS).
