VERDICT: CHANGES

## Summary
- Reviewed by reading the diff and docs/FRONTEND.md. I did not run the dev server or drive the browser.
- The flow matches the spec: /ingest keeps the form and shows an error under each missing field. The customers list and panel show the document type and number separately.
- The new /ingest error copy uses voseo, which docs/FRONTEND.md forbids ("Colombian users expect tú (or usted); never voseo").

## Findings
1. app/orders/routes/ingest.py (`_missing_customer_document` and the banner message): the new strings are "Elegí el tipo de documento del cliente.", "Escribí el número de documento del cliente." and "Completá el tipo y el número de documento del cliente antes de guardar.". These are voseo, and docs/FRONTEND.md ("Writing the interface") says never to use it. Rewrite them in tú: "Elige el tipo de documento del cliente.", "Escribe el número de documento del cliente.", "Completa el tipo y el número de documento del cliente antes de guardar." Update the matching tests. The new helper text in app/web/templates/ingest.html uses "completalos", which was already there. Fix that sentence too, since you are editing it.

## Notes
- The error banner is at the top of /ingest and the field errors are far down the page. After a refused save, nothing moves focus or scrolls to the first invalid field. Consider `autofocus` on the first invalid control, or a banner link to it.
- The two new list columns, "Tipo doc." and "N° documento", make the customers table wider at phone width. Confirm it scrolls inside its container and not the page.
- The customer-form message "Elige el tipo de documento para este número." is in tú, so the screen and /ingest will disagree until finding 1 is fixed.
