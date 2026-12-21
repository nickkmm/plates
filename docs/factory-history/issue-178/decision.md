ESCALATE

## Summary

- Round 4 fixes the six findings of round 3 the user listed; CI is green and the three reviews are PASS.
- The portal e2e specs, which CI doesn't run, passed twice in Chromium (build and review, 13 of 13).
- One change was not in the feedback: an empty *Placa* in the new-line form is asked for only on *Agregar placa*.
- The user asked to try the PR before it is merged.

## Why
Every review passes and the gate is green, but the user tests this PR first, one change departs from spec requirement 5, and the review noted small rough edges in the failure banner that the user should judge.

## Acceptance criteria
1. Route group `(portal)`: met. Checked: `layout.tsx`, `page.tsx`, `loading.tsx`, `error.tsx` are there and no file is tracked in `(account)/portal`.
2. Shell and staff redirect: met (vitest "PortalShell", e2e "staff who open /portal ... end on /").
3. Add with every key, edit on blur, "Guardado", field errors: met (vitest, and the e2e edit with Enter).
4. Three lines survive a reload and are sent: met (e2e).
5. Confirmation plural and singular: met (vitest).
6. Returned banner: met (vitest and e2e).
7. Excel import: met (vitest with a mocked client).
8. axe at 375 px, light and dark: met (e2e).
9. Shared constants and boundaries: met. Checked: `features/portal` imports no other feature; lint is clean.
10. Stories for each component: met (files).
11. `docs/FRONTEND.md` describes the screen: met, updated this round.

## For the human
Recommendation: don't merge yet

Try the screen first, as you asked. Decide on:

- **The empty *Placa*.** Its message used to appear on leaving the field and moved *Enviar a INGSE* under the click, so the first click after adding a plate was lost. It now appears only on *Agregar placa*. This departs from spec requirement 5. See `frontend/src/features/portal/components/new-line-form.tsx`.
- **The banner of a failed save (server or network error).** It stays after Escape closes the edit, until the next write. With it showing on a wide screen, *Cerrar edición* can need a second click after a correction. No data is lost. See `edit-line-form.tsx`.
- **A plate format error caused by the type.** After choosing a valid type the old message stays until the customer leaves the field, then the line saves and it goes.

The e2e specs stub the API: a real portal session is what your test adds.
