DECISION: ACCEPT
RISK: high
SURFACES: ui
RESCOPED: no

## Summary
- Accepted as written, now including the order upload (/ingest). The issue body adds it as part 3, and the owner confirmed it: no order is saved without the document type and number, even when both are missing.
- Four parts in one PR: the "number needs a type" rule for customers, a one-off data migration for the ~10 customers with a number and no type, the /ingest save block, and separate type and number columns on the customers screen.
- Rated high risk: the migration rewrites production customer data on deploy, and the /ingest change can stop order capture if it is wrong.
- Left out: customers that have a type and no number (left as they are), and order paths other than the /ingest form.

## Scope
1. **Customer rule.** The customer rules in `app/customers/service.py` (used by the customers screen and `PATCH /api/customers/<id>`) reject a customer that would end up with a `document_number` and no `document_type`. The error goes on `document_type`, in Spanish (e.g. "Elige el tipo de documento para este número."), and uses the existing validation error shape. A type without a number is still allowed, and so is a customer with neither. The front end shows the error under the type field like the other field errors.
2. **Data migration.** A new migration sets `document_type` only on rows where `document_type` is NULL or blank and `document_number` is not blank:
   - `NIT` when the number has a check digit after a dash (`900123456-7`, `800.123.456-1`), or is 9 digits starting with 8 or 9 once dots and spaces are removed (`900123456`);
   - `CÉDULA` otherwise (`1012345678`).
   It changes no number and no other row, and running it again changes nothing. The stored values must be spelled exactly as in `normalize.DOCUMENT_TYPES`. Update `docs/DATABASE.md` and the `schema_migrations` row in `init.sql` as usual. Tests cover each format case and the rows that must not change.
3. **Order upload (/ingest).** `POST /ingest` refuses to save the order, on both the normal path and the "Reemplazar" path (and also when the order comes from a sworn declaration), unless both `customer_document_type` and `customer_document_number` are filled in. It checks this before any duplicate check or write. On a refusal, a Spanish error shows under each missing field and the form comes back exactly as typed: header, customer fields and plate lines. This covers both fields missing, only one missing, and an existing customer whose stored document is incomplete. Pre-filling stays as it is today (from the pedido, the declaration or the matched customer), and nothing is guessed. For an existing customer, a field the customer already has a value for is still locked, and the missing one stays editable. Today a locked `documentNumber` is `disabled` and so is not submitted. The check must treat a value the customer already has as present (for example, submit it through a hidden mirror the way `documentType` already does), so a customer whose stored number is complete is not wrongly refused. Whatever the person types fills the customer's empty fields through the existing `resolve_or_create_customer` behaviour (it never overwrites a stored value).
4. **Customers screen.** The list's single "Documento" column becomes two short Spanish columns (e.g. "Tipo doc." and "N° documento"), each showing its own value or the usual empty marker. The side-panel summary shows type and number as separate values, so a type without a number is visible. Search by number keeps working.

Left out: customers that have a type and no number (the owner wants them left as they are); order creation outside the /ingest form (`records.py` and `orders/service.py` resolve the customer by name only); the declaration screens, which already show type and number separately.

## Why
The owner set the business rules in the issue and confirmed in their reply that /ingest must block even when both fields are missing, so nothing is left to decide. `_validate` in `app/customers/service.py` only checks the name and the closed vocabularies today, so the rule fits there. `ingest_post` in `app/orders/routes/ingest.py` already has a refuse-and-keep-the-form pattern (`_sticky_header_from_form` and `_sticky_lines_from_form`) that the new check can reuse. The screen joins the two values through `formatDocument` in `frontend/src/features/customers/schemas.ts`. In this environment, a new file in `app/migrations/` needs the owner's approval, so the builder may have to ask for it.
