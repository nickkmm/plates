DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: no

## Summary
- Accepted as asked: two read-only endpoints, `POST /api/order-drafts` and `POST /api/plate-lookups`.
- The behaviour already exists in `/ingest/pdf`, `GET /ingest?declaration_id=` and `/records/search-pdf`, so no new business rule is needed.
- The order save endpoint whose format the draft must match (`POST /api/orders`) is already in the code.
- Medium risk: nothing is saved, but the endpoints parse uploaded files and the work moves logic the current pages use.

## Scope
**`POST /api/order-drafts`** (permission `orders.capture`) returns a draft order and saves nothing.
- With a multipart `file` (PDF or .xlsx): the parsed header, customer and lines, the notices about what could not be read, and the orders that already use that order number. Values the document leaves unclear stay empty with a notice, never guessed.
- With JSON `{"declaration_id": n}`: the draft built from an approved declaration, with current prices where there is one, plus its plates that are exempt from the duplicate check. An unknown id answers 404. A declaration that is pending, rejected, already attended or still missing its notarized copy answers 409; when already attended, the answer identifies the order that attended it.
- The draft uses the field names and value types of `POST /api/orders`, so a completed draft can be sent there. Fields still to be filled in may be empty.

**`POST /api/plate-lookups`** (permission `records.view`) takes the same kind of file and returns, for each distinct real plate in it (including both ends of a range, as today), the orders that hold it and their status. Plates with no order are listed with an empty result. It works even when the document's header can't be read.

**Both**
- A missing, empty, unsupported or corrupt file answers 400 with a clear Spanish message, never 500. Messages and notices returned by the API use "tú", not voseo.
- Keep today's 12 MB limit and the recognition of files by their content, not their extension or declared type. A file over the limit gets the API's JSON error format.
- Nothing is written to the database and the uploaded file is not stored.
- The existing pages keep working and share the same logic as the API, rather than a copy of it.
- Follow the API conventions in the issue (`X-Requested-With`, error format, permissions), regenerate the contract and typed client, update the docs, and cover the issue's acceptance criteria with tests.

**Left out:** the point-of-sale and orders screens in Next.js, removal of the current pages, changes to how pedidos are parsed, and any schema change.

## Why
The request is clear and fits the migration plan, which lists both endpoints. The logic is in `app/orders/routes/ingest.py` (`_form_from_pedido`, `_form_from_declaration`), `app/orders/routes/records.py` (`records_search_pdf`) and `app/orders/service.py` (`check_declaration`, `orders_with_number`), so this is mostly moving and exposing tested behaviour, and it fits in one pull request.
