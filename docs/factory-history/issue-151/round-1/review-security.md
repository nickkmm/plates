VERDICT: PASS

## Summary
- /orders/new now prefills from a pedido file or an approved declaration through the existing POST /api/order-drafts. That endpoint keeps its orders.capture check and its upload path (read_uploaded_pedido, 12 MB Flask limit), and the browser does nothing new that bypasses them.
- The drafts API gains a structured notices list and customer_id. The save's 409 declaration_unusable now carries attended_order, the same body the drafts endpoint already returned to the same permission.
- /ingest and /ingest/pdf, with their templates and routes, are deleted. nginx and next.config answer them with relative 301 redirects to /orders/new. No new route, permission or role.
- Tests that used /ingest as a sample page moved to /records and /review. CSRF, deactivation, role change and admin permission coverage is kept.
- No migration, no new dependency and no secrets or business data in the diff.

## Findings
None.

## Notes
- draft_from_declaration now falls back to the canonical-name match of the declarant's name. That fills the draft with the stored customer's document, phone and email. The caller already has orders.capture, which can read /api/customers, and the save already resolves the customer by that name. Staff see the banner and review before saving. So this exposes nothing new, but a declarant who types an existing customer's name is shown as that customer. That is the same outcome the save had before.
- The 409 on POST /api/orders now returns the attending order's id and number to an orders.capture user who may lack records.view. The drafts endpoint already disclosed the same thing, and the front end links the number only with records.view. It is acceptable.
- _link_declaration now raises DeclarationNotFoundError (400 field error) for a declaration that disappeared mid-save, where it used to answer 409. The transaction still rolls back, so this is not a security change.
- The front end renders every API message as React text, and the banner's links are built only from numeric ids. There is no raw HTML. ?declaration_id= is checked as a positive integer on the client and again by check_declaration on the server (range-bounded).
- The nginx redirect keeps $args for /ingest. The target is a fixed relative path with absolute_redirect off, so it can't be used as an open redirect.
