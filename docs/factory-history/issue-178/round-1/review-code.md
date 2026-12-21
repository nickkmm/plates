VERDICT: CHANGES

## Summary

- The structure, shared constants, shell move, range count (API and front end) and docs match spec.md and the user amendments.
- The edit flow loses data: a change made while the previous save is pending is never sent, and the screen says "Guardado".
- Per-call mutation callbacks sit in components that unmount, so results and errors are swallowed after *Cerrar edición* and after *Deshacer*.
- All three findings were reproduced with throwaway vitest probes on a scratch copy of the branch, using the test file's own API mock.

## Findings

1. `frontend/src/features/portal/components/edit-line-form.tsx:26` `save()` returns when `update.isPending`, and nothing retries. Probe: change *Ciudad*, blur, change *Cantidad* to 5, blur before the first PATCH and its refetch end. Only one PATCH goes out (`quantity: 1`), and the status reads "Guardado". The customer can then send INGSE the old quantity. Fix: keep the latest unsaved draft and send it when the pending save ends (serialized, last draft wins), and show "Guardado" only when the stored line equals the draft. Add a vitest for two quick edits.
2. `frontend/src/features/portal/components/edit-line-form.tsx:29-41` The `onSuccess`/`onError` passed to `update.mutate` do not run once the form unmounts. *Cerrar edición*, Escape or *Editar* on another line unmounts it right after the blur started the save. Probes: a successful save leaves "Guardando…" on screen until another write; a PATCH refused with `invalid_fields` shows no message, and the line silently keeps its old value. Fix: handle the outcome where it survives the form (the hook's own `useMutation` callbacks, or a mutation owned by the editor), or close only after the pending save succeeds and stay open on an error. Cover close-after-success and close-after-refusal with vitest.
3. `frontend/src/features/portal/components/line-row.tsx:34-36` The undo's `onError` has the same problem: the row is gone when *Deshacer* is pressed. Probe: DELETE succeeds, the undo's POST answers 429, and no message appears, so the line is lost without notice. Fix: own the restore mutation above the row, or put its error handling in the hook. Add a vitest for delete, undo and a failed undo; the branch has none for this requirement (5).

## Notes

- `pedido-import.tsx` passes a made-up `progress={50}`, so the zone always reads "50 %" while importing.
- `schemas.ts` `bodyOf` falls back to quantity 1 when a range can't be counted. With today's plate formats the API refuses those ends first, so no wrong line was found, but it is a hidden default.
- `countRange` is written twice (Python and TypeScript) by design; both sides have tests.
- The suite, lint and build were not rerun (`checks.md`: GATE: PASS).
