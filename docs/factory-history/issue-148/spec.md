# Order draft and plate lookup endpoints

> Issue #148: Add the pedido upload and plate lookup endpoints

## Summary
- Two read-only API endpoints: `POST /api/order-drafts` (a pedido file or an approved declaration becomes a draft order) and `POST /api/plate-lookups` (which orders hold each plate of a pedido).
- The logic already exists inside the Jinja routes; it moves to the orders domain so the pages and the API share it.
- The draft uses the field names and types of `POST /api/orders`, with `null` for what is still missing.
- Shared parser messages and notices change from voseo to "tú", so the current pages show the new wording too.
- Files over 12 MB get a JSON 413 under `/api`, which today falls through to Flask's HTML page.

## Context
**Logic to share (today in Jinja routes)**
- `app/orders/routes/ingest.py`: `_form_from_pedido` (header, lines, notices), `_form_from_declaration` and `_declaration_customer`; `ingest_pdf` adds `service.orders_with_number`. They return form dicts: `""` for blanks, customer fields flattened as `customer_*`.
- `app/orders/routes/records.py`: `records_search_pdf` collects the distinct real plates (`is_real_plate`, `clean_plate`, both `plate_number` and `plate_to`) and calls `orders_repository.find_orders_for_plate`.
- `app/orders/pedido_upload.py`: `parse_uploaded_pedido(data)` recognises the file by content and raises `PdfExtractError` with a Spanish message. Both routes repeat the same catch-all for unexpected parser failures.

**Already in `app/orders/service.py`**
- `check_declaration` (with `attended_order`), `orders_with_number`, `MAX_DECLARATION_ID`, `MSG_DECLARATION_NOT_FOUND`, `pesos`, and the `OrderDraft` / `DraftCustomer` / `DraftLine` dataclasses.
- `create_order` builds `exempt_plates` as the cleaned plates of the declaration's cards.

**API patterns to follow**
- `app/orders/api.py` and `app/orders/schemas.py` (`OrderCreate`, `OrderCustomerIn`, `OrderLineIn`, `ExistingOrderOut`): hand-validated bodies, `declaration_unusable` for the 409, `Cache-Control: no-store`.
- `app/inventory/api.py`: one `APIBlueprint` with `url_prefix="/api"` serving two resources. `app/auth/users_api.py` and `roles_api.py`: a second API module in one domain.
- `app/production/api.py`: a multipart request body declared in the contract.
- `app/web/app.py`: each API blueprint is registered with `register_api` and `csrf.exempt`; `MAX_CONTENT_LENGTH` is 12 MB.
- `app/shared/api.py`: `HTTP_ERRORS` has no 413 entry, so an oversized API request gets HTML.

**Tests**: `tests/pdf_fixtures.py` (`build_pedido_pdf`, `build_pedido_xlsx`, `build_pdf_without_table`), `tests/api/test_orders_create_api.py`, `_two_card_declaration` in `tests/web/test_ingest.py`, and `EXPECTED_OPERATIONS` in `tests/api/test_openapi.py`.

## Requirements

### Shared logic
1. Building a draft from a parsed pedido, building one from a declaration, and looking up a pedido's plates live in the orders domain outside `routes/` (a new module such as `app/orders/drafts.py`, or `service.py`). They import nothing from `app.web` or Flask. The Jinja routes and the API both call them; the routes keep only the conversion to form dicts. A new module joins the `disallow_untyped_defs` list in `pyproject.toml`.
2. Reading an upload, including turning an unexpected parser exception into a logged failure with a Spanish message, is also one shared helper.
3. `/ingest/pdf`, `GET /ingest?declaration_id=` and `/records/search-pdf` keep their behaviour, status codes and pre-filled values (including the legacy `pdf` field name). Only message wording changes.

### `POST /api/order-drafts`
4. Needs `orders.capture` and `X-Requested-With: XMLHttpRequest`. The request type decides the source: `multipart/form-data` with a `file` part, or JSON `{"declaration_id": <integer>}`. Any other body, or a `declaration_id` that is missing or not an integer (booleans and strings included), answers **400** `invalid_body`.
5. Success is **200** (nothing is created) with every key always present:
   - `header`: exactly the fields of `service.DRAFT_HEADER_FIELDS`.
   - `customer`: exactly the fields of `OrderCustomerIn`.
   - `lines`: exactly the fields of `OrderLineIn`.
   - `notices`: Spanish strings.
   - `existing_orders`: `ExistingOrderOut` items.
   - `declaration_id`: integer, or `null` for a file.
   - `exempt_plates`: cleaned plate numbers, `[]` for a file.
6. Value types are those of `OrderCreate`: dates `YYYY-MM-DD`, `quantity` an integer, `unit_price` whole pesos (through `service.pesos`). An unknown value is `null`, never `""` and never a guess. After the blanks are filled in, `{...header, customer, lines, declaration_id}` is a valid `POST /api/orders` body.
7. From a file: the same values and the same notice conditions as `_form_from_pedido` today. `unit_price` stays `null`. `existing_orders` lists the orders with exactly that order number, `[]` when the number could not be read.
8. From a declaration: the same values and notice conditions as `_form_from_declaration` today, with the current tariff as `unit_price` when there is one. `existing_orders` is `[]`. `exempt_plates` uses the same rule as `create_order`, from one shared definition.
9. An unknown declaration id, including one that is zero, negative or above `MAX_DECLARATION_ID`, answers **404** `not_found`.
10. A declaration that `check_declaration` refuses (pending, rejected, attended, or waiting for the notarized copy) answers **409** `{"error": {"code": "declaration_unusable", "message", "attended_order"}}`. `attended_order` is `{"id", "order_number"}` when attended, otherwise `null`.

### `POST /api/plate-lookups`
11. Needs `records.view` and the same header. It takes a multipart `file` and answers **200** `{"items": [{"plate_number", "orders": [...]}]}`. A request that is not multipart is treated as having no file (requirement 14).
12. There is one item per distinct real plate, cleaned, in document order, with both ends of a range. A plate with no order has `"orders": []`; a pedido with no real plates gives `"items": []`. It works when the header is unreadable.
13. Each order has the `ExistingOrderOut` fields plus `production_status`. Matching keeps the rule of `find_orders_for_plate` (voided plates don't count). An order holding the plate on several rows appears once.

### Files, errors and safety
14. On both endpoints a missing, empty, unsupported, corrupt or non-pedido file answers **400** `invalid_file`, with the parser's specific message when there is one. An unexpected parser failure is logged and answers 400 `invalid_file` with "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx)."
15. Text in a file that PostgreSQL can't store (a NUL character) must not cause a 500 in either endpoint.
16. Add 413 to `HTTP_ERRORS`: code `payload_too_large`, with a "tú" message that gives the 12 MB limit. Outside `/api` a 413 behaves as today, including the one on `/declaracion`.
17. Files are recognised by content only; the filename and declared type are ignored. Neither endpoint writes to the database or stores the file.
18. Every message or notice these endpoints can return uses "tú" and says what to do. Reword the shared strings at their source: `pedido_upload.py`, `pdf_extract.py`, `xlsx_extract.py` and the notices. Notices that say "El PDF" say "El archivo", since the source may be an Excel. Update the existing tests that assert the old wording.

### Contract and docs
19. The blueprint is registered in `app/web/app.py`, exempt from Flask-WTF CSRF, and sends `Cache-Control: no-store`. Models are in `app/orders/schemas.py`. The contract describes both bodies of `order-drafts` (multipart and JSON), the multipart body of `plate-lookups`, and every status above, 413 included. Regenerate `openapi.json` and `frontend/src/lib/api/schema.d.ts`.
20. Update the docs:
    - `docs/WEB.md`: the orders endpoints, the 413 error code, and the rows and text of the three Jinja routes that name the moved functions.
    - `docs/DOMAINS.md`: where the draft logic lives (it names `_form_from_pedido`).
    - `docs/MIGRATION_PLAN.md`: `order-drafts` also takes a declaration.
    - `CLAUDE.md` and the docstrings of `app/orders/__init__.py`, `app/web/app.py` and `app/web/helpers.py` where they list these modules or functions.
21. The build record lists the improvements made over the issue, each with its reason, or says there were none, so the PR description can carry them.

## Acceptance criteria
API tests go in `tests/api/` (for example `test_order_drafts_api.py` and `test_plate_lookups_api.py`) and run with `pytest tests/api` against the local Postgres.

1. **File draft.** A test uploads `build_pedido_pdf(...)` and `build_pedido_xlsx(...)` with the same data. Both answer 200 with the expected `header`, `customer` and `lines`, `null` for blanks, `declaration_id` `null` and `exempt_plates` `[]`.
2. **Notices.** A test with an unreadable date, no payment method and a line without a type gets `null` in those fields and one notice for each.
3. **Existing orders.** With an order already saved under the document's number, `existing_orders` contains it; otherwise it is `[]`.
4. **Round trip.** A test completes a file draft and a declaration draft, posts each to `POST /api/orders`, and gets 201. The declaration draft includes a plate that already exists in another order and needs no `confirm_duplicate`.
5. **Declaration draft.** For an approved two-card declaration the test checks customer, lines, integer `unit_price` for the type with a tariff, `null` for the one without, `declaration_id` and `exempt_plates`.
6. **Refused declarations.** Tests cover 404 for unknown, zero and above-maximum ids, and 409 `declaration_unusable` for pending, rejected, attended and not-notarized ones. Only the attended case has a non-null `attended_order`, with the right id and number.
7. **Bad bodies.** `order-drafts` answers 400 `invalid_body` for a JSON list, `{}`, `{"declaration_id": "5"}` and `{"declaration_id": true}`.
8. **Plate lookups.** One upload with plates held by zero, one and several orders returns each plate with the right orders and `production_status`. Tests also cover a range (both ends), a repeated plate, an order holding a plate twice (listed once), a voided plate (not matched), a file with only `MUESTRA` (`items` is `[]`), an unreadable header, and an Excel file.
9. **Bad files, both endpoints.** Missing part, empty file, plain text, legacy `.xls`, truncated PDF, a zip that isn't Excel and `build_pdf_without_table()` each answer 400 `invalid_file` with a Spanish message. A parser patched to raise `RuntimeError` answers 400 with the message in requirement 14, and a parsed pedido containing a NUL character does not answer 500.
10. **Content over name.** A valid PDF uploaded as `pedido.txt` with type `text/plain` works on both endpoints.
11. **Too large.** A body over 12 MB answers 413 with JSON code `payload_too_large` on both endpoints, and the existing `/declaracion` 413 tests still pass.
12. **Access.** Both endpoints answer 401 without a token, 403 `forbidden` without their permission, and 403 `missing_requested_with` without the header.
13. **Nothing written.** For successful file, declaration and lookup requests, row counts of `production_orders`, `plates`, `customers` and `declarations` are unchanged, the declaration is still unattended, and `UPLOADS_DIR` gets no new file.
14. **No voseo.** A test checks that the parser messages and all draft notices contain none of the old forms ("Subí", "Verificá", "Ingresá", "Completá", "completalo", "elegilo", "revisá").
15. **Pages unchanged.** `pytest tests/web tests/core` passes, with edits only to wording assertions and to imports or calls of moved helpers. `rg "parse_uploaded_pedido|is_real_plate" app/orders/routes` finds no duplicated parsing or plate-collection logic.
16. **Contract.** `python -m app.openapi_export` and `npm run gen:api` (in `frontend/`) leave no diff, and `EXPECTED_OPERATIONS` includes both paths.
17. **Docs.** `rg "order-drafts|plate-lookups" docs/WEB.md docs/MIGRATION_PLAN.md` shows both endpoints documented, and no doc still places `_form_from_pedido` or `_form_from_declaration` where it no longer is.

## Out of scope
- The Next.js point-of-sale and orders screens, or any other front-end change beyond the generated `schema.d.ts`.
- Removing or redesigning the Jinja pages. Voseo in their templates and in route-only messages the API never returns can stay.
- Changing how pedidos are parsed: labels, columns, dates, quantities. Dropping characters PostgreSQL can't store is the only exception.
- Schema changes or migrations, and changes to `POST /api/orders` or its responses.
- Checking a draft's plates for duplicates in `order-drafts`, rate limiting, or storing uploads.

## Assumptions
- **`header` stays nested while `OrderCreate` is flat.** The issue gives that response shape, and intake asks for the same field names and types, not the same nesting.
- **Success is 200, not 201.** Nothing is created.
- **The exempt plates are returned as `exempt_plates`.** The issue asks for them but its response shape doesn't name a key.
- **"Status" in a plate lookup is `production_status`.** It is the only status an order has.
- **Lookups return `{"items": [...]}`.** This is the API convention for lists.
- **All file problems share the code `invalid_file`.** The client reacts the same way to each, and the message carries the detail.
- **The 409 reuses `declaration_unusable` and adds `attended_order`.** `POST /api/orders` already uses that code for the same refusal.
- **Shared messages are reworded at the source.** Keeping two wordings would mean duplicating them, and "tú" is the project's copy rule.
- **The 413 applies to all of `/api`.** The handler is shared, and every API error is documented as JSON.
