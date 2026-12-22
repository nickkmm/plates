VERDICT: PASS

## Summary

- Round 3's four ux findings are fixed: messages match the values on screen after a save, Escape closes only the open *Tipo de placa* list, Enter shows the error and focuses the field, and *Continuar* without a payment method focuses the first option and announces why.
- Checked in Chromium with a stubbed API at 375 px and 1280 px, besides the two portal e2e specs (13 passed).
- Three small rough edges remain in the edit form, all recoverable and with no data lost.

## Findings
None.

## Notes

- After a failed save (500 or network), Escape closes the edit but its banner stays above the list until the next write (probed). Clearing it on close would finish the user's fix 1.
- At 1280 px, with that banner showing, correcting *Ciudad* and clicking *Cerrar edición* saves but doesn't close: leaving the field removes the banner, the button moves up and the click is lost. A second click closes it. *Enviar a INGSE* worked in one click in the same case. The banner was already cleared at the start of a save before this round.
- After a plate format error caused by the type, choosing a valid type keeps the old message until the customer leaves the field; then the line saves, the message goes and "Guardado" shows (probed).
- An empty *Placa* in the new-line form shows its message only on *Agregar placa*. This departs from the `forms` blur rule, but `docs/FRONTEND.md` documents it and focus lands there by itself after each added plate.
- Still open from earlier rounds: focus is lost when an edit opens or closes, and a plate typed but not added is not mentioned when sending.
- The API was stubbed, not signed in to: `factory/bin/test-user` creates a staff user, which cannot use the portal.
