VERDICT: CHANGES

## Summary

- Round 2's three code findings are fixed, each with a vitest: the send dialog waits for the answer, *Enviar a INGSE* saves or refuses the open line first, and the import toast counts plates.
- An API error on an edited line stays on screen after the line is saved, next to "Guardado".
- A correction typed while the refused save is still running is dropped.
- The API range check, shared constants, shell and docs match spec.md and the user amendments.

## Findings

1. `frontend/src/features/portal/context/portal-pedido-context.tsx:40-44` with `hooks/use-line-autosave.ts:55`: a server error is removed only when its own field changes, never when a save succeeds. A plate format error depends on the type but arrives under `plate_number`. Probe: edit ABC123, choose MOTO PARTICULAR (refused under *Placa*), go back to CARRO PARTICULAR, change *Ciudad*. The PATCH succeeds and the screen shows "Guardado" with "no tiene el formato de MOTO PARTICULAR" still under a valid plate. `clean_line` was run to confirm it refuses that pair under `plate_number`. Going back to the stored values sends nothing (`save` returns early), so the error stays there too. Fix: clear the line's server errors when a save succeeds and when the draft equals the stored line. Add a vitest that fixes the error through another field.
2. `frontend/src/features/portal/hooks/use-line-autosave.ts:57-62`: when a save is refused, `waiting.current = null` drops the newer draft. Probe with a held response: type ABC12, blur, correct to DEF456, blur, then the first PATCH answers 400. Only one PATCH is ever sent, the field shows DEF456 with the error for ABC12, and the stored line is still ABC123. Escape then loses the correction. Fix: if a newer draft is waiting, send it and report only the last draft's outcome. Add a vitest.

## Notes

- Opening another line drops an incomplete edit without a word, while *Cerrar edición* toasts it (`MSG_DISCARDED`). From reading the code.
- The city hint is written twice in `line-fields.tsx` (116 and 131); one constant would do.
- Still open from earlier rounds, not blocking: the fixed 50 % import progress and `bodyOf`'s fallback to quantity 1.
- Findings 1 and 2 were probed with vitest in a scratch copy of the branch and a mocked API. The suite, lint and build were not rerun (`checks.md`: GATE: PASS).
