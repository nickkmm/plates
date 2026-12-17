VERDICT: PASS

## Summary
- Round 2 re-review of the /declarations split-pane inbox. The only change since round 1 is the shortcut guard, plus a merge of origin/main.
- The guard in use-review-shortcuts.ts now ignores A and R inside a listbox, menu or combobox, so typing a letter in the open Motivo list no longer approves. This was a real risk and it is fixed.
- I ran frontend/test/declarations.test.tsx: 18 of 18 passed, including the two new guard tests.
- Round 1 had no findings. Nothing in the visible flow changed. I did not drive real Flask, because signing in is not allowed.

## Findings
None.

## Notes
- A still approves at once and the API cannot undo it. The spec accepts this.
- Crear pedido goes to /ingest, as the spec says.
