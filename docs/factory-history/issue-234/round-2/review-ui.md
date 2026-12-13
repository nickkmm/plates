VERDICT: PASS

## Summary
- Round 2 review of the customer document type and number requirement: the /ingest form, the customers table and the customer panel summary.
- Round-1 notes were addressed: the /ingest messages now use tú ("Completa", "Escribe", "complétalos"), and the first invalid field gets focus after a refusal.
- No screen was rendered: /ingest and /customers sit behind login, and I was not to sign in. The review is from the diff, the existing tokens and the neighbouring markup, not from screenshots at 375 or 1280 px.
- The new field errors reuse the template's existing red (#900) and the `--red` border already used by the `.error` banner, so no new colour was introduced.
- No visible inconsistency found, so PASS. The points below are non-blocking.

## Findings
None.

## Notes
- `app/web/templates/ingest.html`: the `.field-error` span sits inside its `<label>`, so the error text joins the field's accessible name, and `aria-describedby` points at it too. Moving the span after `</label>` would keep the name to "Tipo de documento *". Not visual, but worth a fix while the template is open.
- `ingest.html`: `#900` is hard-coded for the error text. It matches the existing `.error` rule on the same page, so it is acceptable here; the "no one-off colours" rule in `docs/FRONTEND.md` covers `frontend/src` only.
- Customers table: "Documento" becomes two columns, "Tipo doc." and "N° documento", so the table is wider at 375 px. The DataTable's horizontal scroll should contain it; this was not checked on a phone-width browser, so please confirm it when the screen is looked at logged in.
- Required markers: "Tipo de documento *" and "N° de documento *" are explained once in the Cliente help text. That is enough for this form.
- `ux-audit` on the logged-in screens (light and dark, 375 and 1280 px) is still to be run by someone with a session; this review could not do it.
