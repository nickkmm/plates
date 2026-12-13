VERDICT: PASS

## Summary
- Round 1 review of the customer document type and number requirement: the /ingest form, the customers table and panel, and the migration's page-visible effects.
- Screens could not be screenshotted: /ingest and the customers screen sit behind login, I was not to sign in, and the /login route returned 404 in this worktree, so the review is from source and the existing styling.
- The new field errors reuse the existing red (#900) and the .error banner pattern; the `aria-invalid` and `aria-describedby` wiring is in place.
- The customers table goes from one "Documento" column to two ("Tipo doc.", "N° documento"); the phone-width behaviour of that table was not checked.
- No visible inconsistency found, so PASS, with the notes below.

## Findings
None.

## Notes
- `app/web/templates/ingest.html`: the new error copy is voseo ("Elegí", "Completá", "Escribí"), which matches the rest of /ingest, but the new `MSG_DOCUMENT_TYPE_REQUIRED` in `app/customers/service.py` uses tuteo ("Elige"), like the other customer messages. Each screen is consistent with itself; keep it that way.
- `ingest.html`: the new `.field-error` and the `[aria-invalid]` rule add a hard-coded `#900` text colour, the same value the existing `.error` rule uses. Acceptable here, but a theme token would be better if one exists.
- `ingest.html`: the error `<span>` sits inside its `<label>`, so its text becomes part of the field's accessible name; `aria-describedby` also points at it. Moving the span after the `</label>` would keep the name to "Tipo de documento *".
- Customers table at 375 px: two columns now sit where one was. Confirm the DataTable scrolls horizontally instead of overflowing the page when the change is checked on a phone-width browser.
- The new "N° de documento *" and "Tipo de documento *" labels rely on the help-text sentence to explain the asterisk; that is enough for this form.
