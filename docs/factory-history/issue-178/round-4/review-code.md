VERDICT: PASS

## Summary

- Both code findings of round 3 are fixed: a successful save, or going back to the stored values, clears the line's server errors, and a newer draft is sent after a refusal, with only the last outcome shown.
- Each of the user's fixes 1 to 5 has a vitest; the e2e also covers 3, 4, 5 and the tooltips.
- No file in `app/` changed this round, so the range count, plates per car, 99 per moto series and the API check are as approved.
- origin/main (#290) is merged; the branch has no dependency changes of its own.

## Findings
None.

## Notes

- The failure banner of a refused save stays after Escape closes the edit, until the next write (probed at 375 and 1280 px). It is a leftover of the user's fix 1 that is not next to "Guardado": `handleEscape` in `edit-line-form.tsx` calls `stop()` without `onFailure(null)`. `handleClose` on an incomplete line takes the same path (from reading).
- Deviation from spec requirement 5: an empty *Placa* in the new-line form is no longer an error on blur, only on submit. build.md gives the reason (the message moved *Enviar a INGSE* under the click), `docs/FRONTEND.md` says it and a test covers it. The user should know, since it was not in the feedback.
- Still open from earlier rounds, not blocking: the city hint written twice in `line-fields.tsx`, the fixed import progress, and `bodyOf`'s fallback to quantity 1.
- Ran `portal-pedido.spec.ts` and `portal-access.spec.ts` on port 5951 (13 passed), because CI doesn't run them, plus a Chromium probe with a stubbed API. The vitest suite, lint and build were not rerun (`checks.md`: GATE: PASS).
