ESCALATE

## Summary
- `POST /api/order-drafts` turns a pedido file or an approved declaration into a draft order, and `POST /api/plate-lookups` tells which orders hold each plate. Neither saves anything.
- The logic moved out of the Jinja routes into `app/orders/drafts.py`, so the current pages and the API run the same code.
- All 17 acceptance criteria are met. The gate, both reviews and CI passed, and I found no bug.
- The recommendation is to hold for a person's check, because the change adds permission-gated endpoints that return customer data and moves the code that pre-fills tariffs.

## Why
The code matches the spec, stays inside intake's Scope, and adds no migration, dependency or config change. The project rules ask for a person's check when a change touches route permissions or prices. The hold comes from those rules, not from a defect.

## Acceptance criteria
I read the application diff and ran five test files on the PR commit (`test_order_drafts_api.py`, `test_plate_lookups_api.py`, `test_openapi.py`, `test_orders_create_api.py`, `test_ingest_pdf.py`): 159 passed, none skipped. Where I name no other source, the evidence is that run.

1. File draft: met. Covered for PDF and Excel.
2. Notices: met. Unknown fields are `null`, with one notice each; I compared the notice conditions with the spec in `draft_from_pedido`.
3. Existing orders: met. Only orders with exactly that number are listed.
4. Round trip: met. I read both tests: a completed file draft and a completed declaration draft each get 201 from `POST /api/orders`, the second with a plate that another order already holds and no confirmation.
5. Declaration draft: met. `test_two_cards`; the values match the removed `_form_from_declaration`.
6. Refused declarations: met. 404 and 409 cases are tested, and only an attended declaration returns its order.
7. Bad bodies: met. `TestBadBodies`; the code also rejects booleans explicitly.
8. Plate lookups: met. Zero, one and several orders, ranges, repeated and voided plates, samples only, an unreadable header and Excel are tested.
9. Bad files: met. Each answers 400 on both endpoints, including a parser crash and a NUL character.
10. Content over name: met. The code ignores the file name and declared type.
11. Too large: met. JSON 413 on both endpoints; the `/declaracion` tests passed in the gate's full run.
12. Access: met. 401 and both 403 cases are tested.
13. Nothing written: met. Row counts and the uploads folder are unchanged in the test, and the code only reads.
14. No voseo: met. A test scans the parser messages and draft notices.
15. Pages unchanged: met. The gate's full suite passed. The edits to existing web tests are only wording and calls to moved helpers.
16. Contract: met. `test_openapi.py` passed in my run. I did not re-run `gen:api:check`; the builder reports it passing and CI's frontend job is green.
17. Docs: met. Both endpoints are documented, and my search found the old function names nowhere in `docs/` outside the factory history, `app/` or `CLAUDE.md`.

## For the human
Recommendation: don't merge yet. Merge once you have checked the two points below; I have no code change to ask for.

**Check before merging**
1. **The three current pages.** No one opened them in a browser; only tests cover them. On a local copy:
   - In `/ingest/pdf`, upload a real pedido in PDF and one in Excel, and compare the pre-filled form with the document.
   - Open `/ingest?declaration_id=<id>` for an approved declaration and check the customer, the plates and the suggested price of each line.
   - In `/records`, search with a pedido file and check the orders listed for each plate.

   Code: `app/orders/drafts.py` and `_form_from_draft` in `app/orders/routes/ingest.py`.
2. **Permissions.** Confirm `orders.capture` for drafts and `records.view` for plate lookups. They match the current pages. A declaration draft returns the customer's document, phone, email and address, which the page already shows with the same permission. Code: `app/orders/drafts_api.py`.

**Good to know, not blocking**
- The message for a rejected or already attended declaration now also says what to do. `POST /api/orders` and the `/ingest` page share that text, so it changes there too. The spec left `POST /api/orders` responses out of scope but also asked to reword shared messages at their source; the error code and shape are the same.
- The current pages now mix tú (shared messages) with voseo (their own titles and buttons) until the Next.js screens replace them.
- `main` has moved since the gate ran (PR #259, customer pedidos). GitHub reports no conflicts, but the two have not been tested together.
- The security review noted an existing risk, not caused by this PR: a parser crash sent to Sentry could include customer data from the file. It suggests turning off `include_local_variables` in a separate issue.
