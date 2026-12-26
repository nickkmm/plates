# Domains and shared code

[← back to the index](README.md)

The business rules and SQL of each domain package, independent of the web
framework — shared between the routes and the historical Excel migration
(`app/migrate.py`). No SQL query or business rule lives in a route: routes
call a domain's `service.py` or `repository`.

This page covers `app/shared/`: code every domain needs and that
depends on no domain package — the connection pool (`app/shared/db.py`),
`email.py`, `error_reporting.py` (the Sentry options, see
[`ARCHITECTURE.md`](ARCHITECTURE.md)), `models.py`, `normalize.py`,
`timezones.py`, `tokens.py` and `uploads.py`.

It also covers the rules and SQL of `app/auth/` (the auth domain): the
permission catalog (`app/auth/permissions.py`), the users and roles admin
rules (`app/auth/service.py`), the refresh tokens
(`app/auth/refresh_tokens.py`) and the `users`/`roles`/`refresh_tokens` SQL
(`app/auth/repository/`). Its login (`app/auth/login.py`), the access-token
check (`app/shared/auth.py`) and its routes are in [`WEB.md`](WEB.md).

It also covers the SQL of the customers, pricing and inventory domains
(`app/customers/repository/`, `app/pricing/repository.py`,
`app/inventory/repository.py`), and the rules and SQL of the production
domain (`app/production/service.py`, `app/production/repository.py`) and
the cash summary domain (`app/cash_summary/service.py`); their routes and
JSON APIs are in [`WEB.md`](WEB.md).

It also covers the orders domain, `app/orders/`: the ingestion pipeline
(`app/orders/service.py`), the pedido parsers (`app/orders/pdf_extract.py`,
`app/orders/xlsx_extract.py`, `app/orders/pedido_upload.py`), the order
drafts and plate lookups (`app/orders/drafts.py`), what it offers the customer
portal and needs from it (`app/orders/customer_pedidos.py`: the
`CustomerPedidoGateway` interface, which `app/main.py` wires to
`app/portal/staff_service.py::PortalCustomerPedidoGateway` so `orders` never
imports `portal`, the customer and tariff reads, and the checks that let a
draft or a save use a customer pedido) and the
`production_orders`/`plates` SQL (`app/orders/repository/`, a package with
`orders.py` and `plates.py`). It has no HTML routes; its JSON APIs (`app/orders/api.py`,
`/api/orders`, and `app/orders/drafts_api.py`, `/api/order-drafts` and
`/api/plate-lookups`, models in `app/orders/schemas.py`) are in
[`WEB.md`](WEB.md), "Orders endpoints" and "Order draft and plate lookup
endpoints".

It also covers the declarations domain, `app/declarations/`: the submission
and review rules (`app/declarations/service.py`), the printable PDF
(`app/declarations/pdf.py`) and the `declarations`/`declaration_cards` SQL
(`app/declarations/repository.py`). Its JSON API (`api.py`, behind the
Next.js `/declarations` review) and the public form's API (`public_api.py`,
`submission.py` and `antispam.py`) are in [`WEB.md`](WEB.md).

It also covers the customer portal domain, `app/portal/`: the open pedido and
state rules of the customer pedidos (`app/portal/service.py`), the count of
a plate range (`app/portal/plate_ranges.py`) and the
`customer_pedidos`/`customer_pedido_lines` SQL
(`app/portal/repository.py`), plus INGSE's review of them
(`app/portal/staff_service.py`). Its JSON APIs (`app/portal/api.py`,
`/api/portal`, and `app/portal/staff_api.py`, `/api/customer-pedidos`,
models in `app/portal/schemas.py`) are in [`WEB.md`](WEB.md), "Portal
endpoints" and "Customer pedido staff endpoints" (see also
[`CUSTOMER_PORTAL.md`](CUSTOMER_PORTAL.md)).

## Full ingestion pipeline

```mermaid
flowchart TD
    A["3 sources: manual form / PDF / Excel migration"] --> B["ExtractedRow<br/>(app/shared/models.py)"]
    B --> C["normalize_row<br/>(app/shared/normalize.py)"]
    C --> D{"ALISTAMIENTO row?"}
    D -- yes --> E[insert_blank_preparation]
    D -- no --> F["is_real_plate?<br/>(filters MUESTRA/INGSE/S:.../None)"]
    F --> G["duplicate check:<br/>existing_plate_numbers (already in DB)<br/>+ repeats within the batch"]
    G --> H["insert_order + insert_plate<br/>(sets is_possible_duplicate)"]
    E --> I[recalc_inventory]
    H --> I
    I --> J[(commit)]
```

The whole pipeline runs in **a single transaction** per call: the
caller opens `with db.get_conn() as conn:` and passes it explicitly to
`service.process_rows(conn, rows)` / `replace_order(conn, ...)` — a
failure midway rolls back both the inserts and any deletes (in the case of
`replace_order`, see below). Before Phase 1d each of those functions opened
its own connection separately (a single `POST /ingest` ran in several
transactions that were not atomic with respect to each other); see the
"Transaction contract" note below.

## `models.py` (`app/shared/models.py`)

Pydantic schema for one ledger/order line, shared as-is by every ingestion
entry point so that `app/orders/service.py` only has to handle one data shape.

- **`ExtractedRow`** — `order_number` (str, digits only
  once normalized), `order_date`, `requested_by`, `plate_type`, `city`,
  `plate_number` (raw RANGO cell), `plate_to`, `quantity` (default 1),
  `material`, `prepared_by`, and three flags that default to `False` and
  are normally inferred later in `normalize_row`. **POS fields (Phase
  2)**, all optional with default `None` (so `app/migrate.py`, which never
  fills them, stays untouched): at order level —
  `receipt_type`/`receipt_number`/`payment_method`/`tracking_number`/
  `client_order_number`/`delivery_date`/`payment_date`/`dispatched_by`/
  `received_by`/`notes`; at line/plate level — `reason`/
  `vehicle_brand`/`unit_price`. `delivery_date`/`payment_date` have a
  `mode="before"` validator that maps `""` → `None` (an empty `<input
  type="date">` posts `""`, which pydantic would reject as is) —
  in addition to the existing `_blank_to_none` for the rest.
- **`Extraction`** — `{rows: list[ExtractedRow]}`. It is the shape that an
  image extraction step would return (mentioned in the docstring as
  "Claude reads the order image") — **today it is not wired to any real
  route**, only the tests use it. A documented but unimplemented
  integration point, not an active feature.

The validators only do defensive coercion (floats like `598.0` →
`"598"`, empty strings → `None`) — the real business normalization lives
in `normalize.py`.

## `normalize.py` (`app/shared/normalize.py`)

Pure normalization, no database access — testable in isolation.

| Function/constant | What it does |
|---|---|
| `normalize_requested_by(value)` | Cleans case/whitespace and maps ~40 hand-curated spelling variants to a canonical name; never merges genuinely distinct entities. |
| `PLATE_TYPES` | The 7 canonical plate types. |
| `INVENTORY_CATEGORIES` | The 3 inventory categories: `CARRO PARTICULAR`, `MOTO PARTICULAR`, `PÚBLICO`. |
| `inventory_category(plate_type)` | Maps a plate type to its inventory material (`ORNAMENTAL` → `None`, consumes no material). |
| `normalize_plate_type(value)` | Canonicalizes free-form labels, including the historical mapping `MOTO PÚBLICO` → `MOTO CARRO PÚBLICO`. |
| `clean_plate(value)` | Uppercase + strip (`"arn 911"` → `"ARN911"`). |
| `validate_plate(value, plate_type)` | Validates against the type's regex pattern; raises `ValueError` with a Spanish message. Only used in manual entry, not in historical migration data. |
| `find_city(value)` / `require_city(value)` (`cities.py`) | The one spelling of a city, from the list, its aliases, a department suffix (`Palmira - Valle`) or a transit office name; unknown → `None` / `ValueError` with the Spanish message. |
| `normalize_fields.py` | One function per field: order number, document number (NIT check digit included), phone, email, receipt number, client order number and vehicle codes. Each raises `ValueError` with the Spanish message for the field. |
| `is_real_plate(plate_number)` | `TypeGuard[str]` — `False` for `None` and non-identifier markers (`MUESTRA`, `INGSE`, `KWP`, `S/...` notes). It is the filter that decides what enters duplicate detection. |
| `annulment_kind(*folded_texts)` | Classifies annulment text found in SOLICITADO/RANGO/CIUDAD as `"order"` (not consumed), `"plate"` (consumed but lost) or `"bare"`/`None`. |
| `normalize_row(row)` | Main entry point — normalizes text and infers the 3 flags from the RANGO token (`REPOSICION` → `is_batch_replacement=True` + `plate_number=None`) and from the result of `annulment_kind`; never turns off a flag that already came in as `True`. |
| `RECEIPT_TYPES`/`CUSTOMER_TYPES`/`DOCUMENT_TYPES`/`DOCUMENT_RELATIONS`/`PAYMENT_METHODS`/`REASONS` | Fixed vocabularies of Phase 2 (POS) — constant names in English, *values* in Spanish (`FACTURA`/`CLIENTE`/`CÉDULA`/`DUEÑO`/`EFECTIVO`/`DETERIORO`, etc.), each one a `<select>` in `/ingest`. `CUSTOMER_TYPES` = `TRÁNSITO`/`EMPRESA`/`GESTOR`/`CLIENTE` (`CLIENTE` is the former `PERSONA NATURAL`; `OTROS` no longer exists) and `DOCUMENT_TYPES` = `NIT`/`CÉDULA`/`CÉDULA DE EXTRANJERÍA`/`OTROS`. |
| `normalize_choice(value, allowed)` | Generic helper behind the 6 vocabularies above: empty → `None`; if it matches `allowed` (comparing folded, accent-insensitive) it returns the canonical entry; if it does not match, `None` — **it never invents a value**, same spirit as `is_real_plate`/`pdf_extract`. An unrecognized value is left as a warning so the person picks it from the dropdown. |

**The hardest parts to understand:**

- Annulment is recorded inconsistently in the raw ledger (the word can
  appear in SOLICITADO, RANGO or CIUDAD) — that is why `annulment_kind`
  inspects the three fields together as a single blob, instead of looking
  at one column.
- `is_plate_annulled` vs. `is_voided` encodes a real business distinction:
  **order** annulment = the blank was never spent (does not count against
  inventory); **plate** annulment = the blank was physically spent
  (still counts as consumed, but is flagged as waste). See the full
  comparison table in [`DATABASE.md`](DATABASE.md#the-4-boolean-flags-of-plates--easy-to-confuse).
- The city default is evaluated last and is order-dependent: only
  `CARRO PARTICULAR`/`CARRO PÚBLICO` are really city-specific;
  the rest get `"COLOMBIA"` if left blank — this same step also
  fills in the city of rows whose CIUDAD cell was blanked by the
  "ANULAD" detection just before.
- The `requested_by` curation map is a living record of one-off human
  decisions (there are comments with dates of real data-cleaning
  sessions), not a generic algorithm — several near-duplicates are
  deliberately left unmerged, pending confirmation.

## `pdf_extract.py` (`app/orders/pdf_extract.py`)

Parses INGSE's fixed-format "pedido" (order) PDF into the same
`ExtractedRow` shape the manual form produces, so a person can upload a PDF
instead of typing each plate by hand, and review/correct it before it
reaches `process_rows`.

| Function/class | What it does |
|---|---|
| `PdfExtractError` | Exception with a Spanish message ("this is not a readable order") — never lets a bad PDF bring the app down with a 500. |
| `ParsedLine` | One line of the plate table: `line_type` (`"placa"`/`"rango"`), `plate_type`, `plate_number`, `plate_to`, `quantity`, `city`. |
| `ParsedPedido` | Header (`order_number`, `order_date`, `requested_by`) + `lines`; `.to_rows()` converts to `ExtractedRow`, warning in Spanish which header field is missing if it is incomplete — the plate lines are never held hostage by a bad header. **Phase 4** added 10 more fields, all raw text with no business interpretation (`customer_document_number`, `tracking_number`, `client_order_number`, `delivery_date`, `payment_date`, `dispatched_by`, `customer_phone`, `received_by`, `payment_method`, `notes`) — mapping vocabularies (`normalize_choice`) and deciding what is required is the job of `app/orders/drafts.py::draft_from_pedido`, not of this module. |
| `parse_order_date(value)` | Tries ISO, then numeric day-first (Colombian convention), then Spanish month names; returns `None` instead of guessing. |
| `parse_pedido_pdf(source)` | Main parser: extracts tables from all pages, locates the `ITEM \| PLACA \| ...` header row, reads the fields above (`_find_header_value`), and parses the lines below up to the `TOTAL PEDIDO` row. |
| `extract_rows_from_pdf(source)` | Shortcut: `parse_pedido_pdf(source).to_rows()` for non-interactive callers. The web flow uses `parse_pedido_pdf` directly so it can tolerate a partial header and let the person fill in what is missing. |

### Excel order (`xlsx_extract.py`) and dispatch (`pedido_upload.py`)

The customer can also send the **order Excel** (`.xlsx`, the `FORMATO_PEDIDOS_INGSE_2026_v2/v3` template) as is. The sheet is the same
grid of cells the parser sees in the PDF tables, so **there is no second parser**: `parse_pedido_xlsx` only converts the sheet rows
to text and passes them to `pdf_extract.parse_pedido_rows` (the same label logic and the same `ITEM | PLACA` row logic).

| Function | What it does |
|---|---|
| `parse_pedido_rows(rows)` (in `pdf_extract.py`) | Shared core: finds the header, the header and footer fields, and the lines. `parse_pedido_pdf` = PDF tables + this core. |
| `parse_pedido_xlsx(source)` | Validates that it is a real `.xlsx` (zip with `xl/workbook.xml`, cap of 50 MB uncompressed and 1000 entries: the file comes from outsiders), opens it with `openpyxl` read-only (`data_only`, max. 500 rows × 40 columns) and uses the first sheet that has the plate table (ignores auxiliary sheets such as the template v3's hidden `LISTAS`). Dates → ISO, `1117521679.0` → `"1117521679"`. |
| `parse_uploaded_pedido(data)` | Decides by content (`%PDF` → PDF; `PK` zip → xlsx; old `.xls` → "save it as .xlsx"; anything else → error). `PdfExtractError` with a Spanish message. |
| `read_uploaded_pedido(data, logger)` | Single entry point for the pages and the JSON API: `parse_uploaded_pedido`, with an unexpected parser failure logged and raised as a `PdfExtractError`, and the characters PostgreSQL can't store (NUL, lone surrogates) dropped from every text. |

### Order drafts and plate lookups (`drafts.py`)

What a pedido or a declaration says, before anything is saved. Shared by the
Jinja pages and the JSON API; everything takes `conn` and only reads.

| Function | What it does |
|---|---|
| `draft_from_pedido(conn, pedido)` | A `ParsedPedido` as a `PrefilledOrder`: header, customer, lines, the Spanish notices for what is missing or ambiguous (left `None`, never guessed) and `existing_orders`, the orders already using its number. |
| `draft_from_declaration(conn, declaration_id)` | An approved declaration as a `PrefilledOrder`, one line per card with the current tariff, plus its `exempt_plates` (`service.declaration_plates`, the rule `create_order` uses). Raises `DeclarationNotFoundError` / `DeclarationUnusableError`. |
| `lookup_plates(conn, pedido)` | One `PlateLookup` per distinct real plate, in document order and with both ends of a range: `matches` are the rows of `find_orders_for_plate`, `orders` the same with each order once. |

**The hardest parts to understand:**

- **Why `extract_tables()` and never `extract_text()`**: a decision
  documented and enforced by a comment in the code. `extract_text()`
  walks the raw character stream and was observed to mix up
  static labels character by character in a real document;
  `extract_tables()` rebuilds cells from the PDF's line geometry
  and is immune to that. **Never revert this decision.**
- **Real order number vs. decoy field**: the production order is
  labeled `ORDEN DE PRODUCCION` in the current templates or `NT` in the
  old ones; `PEDIDO #` is a customer-facing claim number,
  **deliberately excluded** from that list. `_find_header_value` compares
  exact labels (not by substring) precisely so that `FECHA PEDIDO`
  does not accidentally match `PEDIDO #`.

  This was not just theoretical: in production an order literally
  numbered `"PEDIDO #"` showed up because a PDF row had that label without a
  colon, packed in the same row as the real order value — the internal
  scan mistook it for the value it was looking for. The fix added a
  constant `_LABEL_PEDIDO_HASH_BARE` so the scan recognizes that
  "bare" label (without `:`) and treats it as a boundary, not as a value.
- Column positions are read dynamically from the document's own header
  row, not hardcoded by index — so a template change that moves/inserts
  columns keeps working.
- A row counts as a plate line only if it carries a plate value or a
  range-start value (`_parse_lines`) — this single rule handles both
  pre-printed blank rows (skipped, even if they have an ITEM number) and
  rows with a plate but no ITEM (kept). The parser is explicitly
  "faithful, not smart": it never validates plate formats or business
  rules, that is the job of `normalize.py` and of the human reviewing.
- **The page footer (Phase 4)**: six new labels (`RESPONSABLE
  DESPACHO (INGSE SAS):`, `TELÉFONO:`, `NOMBRE QUIEN RECIBE EL PEDIDO:`,
  `FORMA DE PAGO:`, `OBSERVACIONES:`) are physically BELOW the
  `TOTAL PEDIDO` row, invisible to `header_rows`. `parse_pedido_pdf` adds
  a second slice, `footer_rows` (from the `TOTAL PEDIDO` row
  onward), and calls `_find_header_value` against that slice too —
  the function itself **was not touched**, the `_LABEL_PEDIDO_HASH_BARE` guard
  still applies for free. The labels remain exact text, never
  abbreviated. `PEDIDO #:` (with a colon, in the header's declarative
  table) deliberately uses the same folded text as
  `_LABEL_PEDIDO_HASH_BARE` (the guard for the bare `PEDIDO #` without a colon)
  — they are distinct cases that `_split_label` tells apart safely
  because one has `:` and the other does not; keeping them as a single constant
  prevents the two concepts from drifting out of sync.
- **NIT / CÉDULA may legitimately come back as `""`** when the value cell
  falls in a different row than the label (a merged-cell artifact) —
  the "same row only" scan of `_find_header_value`
  already handles it that way; **never** add a "look at the next row"
  heuristic, it risks pulling in the value of another field.
- **The money fields of the PDF are ignored on purpose**: the header's `VALOR:`,
  the lines' `VALOR PLACA`/`VALOR TOTAL`, and the footer's `TOTAL PEDIDO:`
  (its row still marks the end of the plate table and now also
  the start of the footer block, but its *value* is not read) — `unit_price`
  always comes from the current rate (`plate_type_prices`), never from the PDF.

## `service.py` (`app/orders/service.py`)

Formerly `ingestion.py` in the old core package (and before Phase 1d, `process.py`).

The single ingestion backend that all entry points converge on. Given a
batch of `ExtractedRow`: normalizes, detects duplicates, groups by order,
inserts, recalculates inventory — all in one transaction.

**Takes `conn` as an explicit first parameter** in its three public
functions (`process_rows(conn, rows)`, `replace_order(conn, order_number,
rows)`, `find_duplicate_plate_numbers(conn, rows)`) and never commits or
rolls back — the same contract followed by every repository (see
below). Before Phase 1d each one opened its own `db.get_conn()`
internally, so a single `POST /ingest` ran in 3-4 separate
transactions (the duplicate check and the insert it is supposed to protect
were not atomic with respect to each other); the caller (the Flask route) now opens **a
single** `with db.get_conn() as conn:` that wraps the check and the insert
together. See the atomicity test in `tests/core/test_ingestion.py` (an
exception midway through `process_rows` rolls back the entire batch) for the
concrete case this closes.

- **`Summary`** — counts returned to the caller: `orders_inserted`,
  `plates_inserted`, `blank_preparations`, `possible_duplicates`,
  `voided`, `plate_annulled`, `batch_replacements`, `review_notes`, plus
  `orders_replaced`/`plates_deleted`, which only `replace_order` sets (never
  `process_rows`, which never deletes anything), and `order_ids`, the ids of
  the orders the call inserted.
- **`find_duplicate_plate_numbers(conn, rows)`** — read-only dry run:
  returns the set of plate numbers that *would* be flagged as possible
  duplicates if inserted now. Used by the order save to warn before
  saving, in the same transaction as the actual save.
- **`process_rows(conn, rows, created_by=None) -> Summary`** — normalizes
  each row → separates ALISTAMIENTO from real plates → counts repeats
  within the batch → inserts each preparation row (mapping
  `plate_type` to material via `normalize.inventory_category()` — before
  Phase 2 it passed `plate_type` directly as `category`, a real bug,
  dead code in practice because the Alistamiento form (then
  `/inventory/alistado`, now `POST /api/blank-preparations`) does not go
  through here, fixed while at it), computes which plates already exist
  live, takes a single snapshot of `pricing_repository.current_prices(conn)` for the whole
  batch, groups the plates by `order_number` (resolves/creates the group's
  customer via `customers_repository.resolve_or_create_customer` and does one
  `insert_order` per group, using the group's *head* row), inserts
  each plate (applying the price snapshot as a fallback only if the
  row does not already carry its own `unit_price`) setting `is_possible_duplicate`
  → `recalc_inventory`. It does not commit: the `with db.get_conn()` of
  the caller does that on clean exit. `created_by` (Phase 2, optional) is the
  `users.id` of whoever saved, going to `production_orders.created_by`.
  **It generalizes to `_ORDER_LEVEL_FIELDS`** (10 fields: `requested_by` +
  the 9 POS order columns, excluding `reason`/`vehicle_brand`/
  `unit_price`, which are genuinely per line) the "do all
  rows of the group agree?" check that previously existed only for
  `requested_by` — any disagreement within the same `order_number` generates a
  `review_notes` per field.
- **`replace_order(conn, order_number, rows, created_by=None) -> Summary`**
  — explicit, opt-in action (*Reemplazar* at the point of sale): deletes
  **all** existing orders matching `order_number` (there can be
  2+, there is no `UNIQUE`) along with their plates, and then inserts a
  single new order from `rows`. It requires all `rows`
  to share the same `order_number` (otherwise `ValueError`) and at
  least one row. **The new plates take the rate in effect AT THE TIME
  OF THE REPLACEMENT**, not the one in effect on the order's original date —
  documented, not a bug.
- **`is_alistado(row)`** (public since Phase 1d, formerly the private
  `_is_alistado` — `app/migrate.py` imports it across the module boundary) —
  detects an ALISTAMIENTO row by looking at both `requested_by` and
  `prepared_by`.
- The `is_real_plate(...) and not is_voided` filter and the per-row counting
  block were duplicated 8-9 times between `process_rows`/
  `replace_order` (and a ninth, divergent copy, directly in
  the old Flask app module, which violated this very file's rule of having no
  business logic outside `core/`) — factored into the private helpers
  `_dedup_candidates(rows)` and `_count_row(summary, row, is_dup)`,
  used by both functions; the web route now goes through here too.

**The hardest parts to understand:**

- `replace_order` exists to fix a class of real bug: a replacement
  row has no plate identity to compare against, so
  if its real numbers are recovered later (e.g. by re-uploading the original
  PDF) and simply reprocessed with `process_rows`, a **second**
  order is silently created under the same `order_number` instead of being
  detected as a duplicate. This really happened — real case
  `WCY449`/order 1030, documented in
  `data/duplicados_revision_2026-08-15.md` — and it is exactly the gap that
  `replace_order` closes.
- Duplicate detection is **by plate number only**, computed
  independently in `process_rows` and in `replace_order`: already-present-
  in-DB (`existing_plate_numbers`) OR repeated-within-the-batch, and it only
  applies to rows where `is_real_plate(...)` is true and `is_voided` is
  false. A replacement (with no `plate_number`) can by design never be
  flagged as a duplicate — hence the need for `replace_order` as a separate
  mechanism based on `order_number`, not on `plate_number`.
- `process_rows` can insert several orders in a single call (it groups
  a multi-order batch); `replace_order` is deliberately limited to
  a single `order_number` and cannot span several orders.

**`create_order`, the one save flow of a point-of-sale order**, of
`POST /api/orders`:
`create_order(conn, draft, *, created_by, declaration_id=None,
confirm_order_duplicate=False, confirm_duplicate=False, replace=False) ->
CreatedOrder`. `draft` is an `OrderDraft` (the header, a `DraftCustomer` and
`DraftLine`s, as typed). It runs on the caller's `conn`, never commits, and
stops at the first failing check with nothing written: the declaration
(`usable_declaration`, also used by the declaration drafts), the customer's
company (`parent_customer_id`, only for a new one) and its
document type and number (not needed when the company has one, and the
company's is never copied to the member), the header (`_header_values`, also used by
`update_order`), the payment method and each line's rules, at least one line; then
either `replace_order` (with `replace`) or the order-number collision check,
the plate duplicate check (the declaration's own plates exempt) and
`process_rows`; finally the declaration is linked to the id this call
inserted (`Summary.order_ids`, which `process_rows` and `replace_order` fill
in). Each refusal is its own exception (`OrderValidationError` with
`fields`, `OrderNumberExistsError`, `DuplicatePlatesError`,
`DeclarationNotFoundError`/`DeclarationUnusableError`,
`OrderDeliveredError`), which each door maps to its own answer;
`log_created_order` writes the one log line both doors share. The
customer fields go through `customer_fields` (`normalize_choice` and
`app.customers.service.apply_type_rules`).

With `assigns_order_number()` (the `SIIGO_TRANSFERS_ENABLED` flag of
`app/siigo/config.py`) `create_order` ignores the typed number and first
refuses `replace` and an ALISTAMIENTO order. The number-collision check
doesn't run. After every other check, right before `process_rows`, it takes
the next number (`orders_repository.take_next_order_number`) and stamps it on
the rows: the counter's row lock is held until the caller commits, and a
rollback gives the number back. Without the counter it raises
`OrderNumberNotConfiguredError`. The drafts read the same flag.

**`app/orders/cutover.py`**, `python -m app.orders.cutover`, creates that
counter (`--last-number N`, once) or moves it forward (`--advance-to N`, only
with the flag off). Both refuse an N below the highest number found in
`production_orders.order_number`, naming the value. It lives in `orders`
because `siigo` can't read orders.

**`update_order` and `delete_order`, the only ways to edit or delete a
saved order**, run by `PUT` and `DELETE /api/orders/{order_id}` (the
`/orders` panel's *Editar* and *Eliminar pedido*). Both run on the caller's
`conn`, never commit, and raise `OrderNotFoundError` for an unknown order
before any other check:

- `update_order(conn, order_id, edit) -> UpdatedOrder` takes an `OrderEdit`
  (the header, `is_voided` and `OrderEditLine`s with an optional plate `id`,
  as typed). Every check runs before the first write and the first failure
  raises `OrderValidationError`: the header (`payment_method` is optional
  here), then each line: an `id` that is not a plate of this order, a repeated
  `id`, a blank type on a line with an `id` (a new line with a blank type is
  skipped) and the plate formats. Then it resolves the customer by name only,
  writes the header, deletes the plates missing from the lines, updates or
  inserts each line after `normalize_row` and recalculates the inventory. An
  existing plate's price follows only the re-snapshot rule of
  `update_plate_full`; a new plate keeps the price sent or takes the current
  tariff, and is flagged when it is a possible duplicate, never blocked.
  Saving a reposición row without a real number still clears its
  `is_batch_replacement`, because no line carries that mark.
  `log_updated_order` writes the one log line both doors share.
- `delete_order(conn, order_id)` raises `OrderDeliveredError` when
  `production_service.has_delivery` is true; otherwise it deletes the order
  with its plates (its production events cascade, its declaration is unlinked)
  and recalculates the inventory.

**`update_plate`, `mark_plate` and `delete_plate`, the writes of a single
plate**, behind `PATCH` and `DELETE /api/plates/{plate_id}` (the Next.js
`/orders/duplicates` screen). Each runs on the caller's `conn`, never commits,
and raises `PlateNotFoundError` for an unknown plate:

- `update_plate(conn, plate_id, *, plate_type, plate_number, quantity,
  is_voided)` writes the four values as given through
  `orders_repository.update_plate` and recalculates the inventory. It is the
  one edit write, with no checks of its own.
- `edit_plate(conn, plate_id, changes)` is the PATCH's edit: it locks the
  plate (`lock_plate`), checks the changes (every bad field at once, as
  `OrderValidationError`), fills in the stored values and calls
  `update_plate`. A stored number sent again is kept as it is, so an old one
  that doesn't fit its type never blocks an edit.
- `mark_plate(conn, plate_id, *, is_possible_duplicate)` only sets or clears
  the review flag; it doesn't touch the inventory.
- `delete_plate(conn, plate_id)` runs `orders_repository.delete_plate` and
  recalculates the inventory.

**Doubtful data** (`app/orders/review_cases.py`, SQL in
`app/orders/repository/review_cases.py`), behind `/api/review-cases`:
`list_cases(conn)` finds invalid and repeated order numbers, cities outside the
list, documents shared by customers of different companies, invalid phones and
the plate quantities that have a hint. `decide` accepts or postpones a case and
`correct` writes the right value; both lock the case and refuse one that
changed since it was read. Every write goes through
`app/shared/change_log.py::log_change`.

`review_plates(conn)` and `review_plate(conn, plate_id)` are the reads of
`/api/plates`: each `ReviewPlate` is a plate with its order and its
`collisions`, read in one query for the whole list.

**The orders JSON API's reads** (`app/orders/api.py`, see [`WEB.md`](WEB.md),
"Orders endpoints") also live here, each taking `conn` like the rest:

- `search_orders(conn, *, date_from, date_to, customer, payment_method,
  production_status, q, plate_number, order_number, limit)` parses the list's
  raw query parameters (blank = absent; dates `YYYY-MM-DD`, `payment_method`
  canonicalized with `normalize_choice` against `PAYMENT_METHODS`,
  `production_status` one of `PRODUCTION_STATUSES`, `limit` 1 to 500, default
  50, `plate_number` cleaned with `clean_plate`), calls
  `orders_repository.list_orders` and returns `OrderListItem`s with `total` in
  whole pesos; with `plate_number` each carries the plates
  `plates_with_number` matched. A bad filter raises `InvalidFilterError` with
  its Spanish message.
- `get_order_detail(conn, order_id)` gathers `order_detail`, the order's
  `get_order_list_row` (count, total, status), `production_service.timeline`,
  `production_service.order_delivery` and
  `declarations_service.order_declarations` in an `OrderDetail`, or `None`.
- `export_orders(conn, ...)` takes the same filters (no limit) and returns an
  `OrderExport` (the openpyxl workbook bytes and its file name
  `pedidos_<from>_<to>.xlsx`), with the status labels from
  `production_service.PRODUCTION_STATUS_LABELS`.
- `pesos(value)` rounds money to whole pesos, half up.
- `order_progress(conn, order_ids)` gives the customer portal
  (`app/portal/service.py`) an `OrderProgress` per existing order: its
  `order_number` and `production_status` (`orders_repository.order_statuses`,
  one query) and, for a delivered order, `received_by_name` and
  `delivered_at` from `production_service.order_delivery` (`None` for a
  legacy delivery). The receiver's document, the signature and
  `delivered_by` are left out.

## Data layer (each domain's repository)

The raw SQL (psycopg 3, no ORM) was a single flat `db.py`, split by table in
Phase 1d and then moved, table by table, into the domain packages.

The SQL for `users`, `user_roles`, `roles`, `role_permissions` and
`permissions` lives in the auth domain, `app/auth/repository/` (`users.py`
and `roles.py`, re-exported by its `__init__.py`), and is called as
`repository.<function>(conn, ...)`; see the `app/auth/` sections below.

The SQL for `production_orders`, `plates`, `customers`, `ownership_cards`, `plate_type_prices`,
`blank_preparations`, `inventory_categories`,
`production_orders.production_status`, `production_order_events`,
`declarations`, `declaration_cards`, `customer_pedidos` and `customer_pedido_lines` lives in
the orders, customers, pricing, inventory, production, declarations and portal domains (`app/orders/`,
`app/customers/`, `app/pricing/`, `app/inventory/`, `app/production/`,
`app/declarations/` and `app/portal/`, each with its routes). Code outside a domain calls it through the module, as
`orders_repository.<function>(conn, ...)`, `customers_repository.<function>(conn, ...)`,
`pricing_repository.<function>(...)`, `inventory_repository.<function>(...)`,
`production_repository.<function>(...)` and
`declarations_repository.<function>(...)`; a domain's own `routes.py` and
`service.py` call `repository.<function>(...)`.
`app/orders/repository/` (`orders.py`, `order_number_counter.py`,
`plates.py` and `review_cases.py`) and
`app/customers/repository/` (`customers.py` and `ownership_cards.py`) are
packages, each re-exported by its `__init__.py`.

| Module | What it contains |
|---|---|
| `app/orders/repository/orders.py` | CRUD of `production_orders` + `OrderSummary` (typed dataclass, `class_row`) — the row shape shared by `recent_orders`/`find_orders_by_number`/`search_orders_by_number` — and `OrderListRow`, the orders API's row (`list_orders`, `get_order_list_row`), and `order_statuses` for the portal. |
| `app/orders/repository/order_number_counter.py` | The one row of `order_number_counter`: take the next number, read, create and advance it. |
| `app/orders/repository/plates.py` | CRUD of `plates`, including `distinct_cities` (grouped here for symmetry with `distinct_requested_by` in `orders.py`, although both read `plates`). |
| `app/customers/repository/customers.py` (Phase 2) | CRUD of `customers` — see details below. |
| `app/customers/repository/ownership_cards.py` (Phase 2 declarations) | CRUD of `ownership_cards` (ownership card) and `find_card_conflicts` — see details below. |
| `app/pricing/repository.py` (Phase 2) | CRUD of `plate_type_prices` — see details below. |
| `app/inventory/repository.py` | `blank_preparations`/`inventory_categories`: `insert_blank_preparation`, `recent_blank_preparations`, `recalc_inventory`, `inventory_view`, `ornamental_count`. Its rules (the stock overview and what a valid Alistamiento is) are in `app/inventory/service.py`, which the JSON API (`app/inventory/api.py`, see [`WEB.md`](WEB.md), "Inventory endpoints") calls. |
| `app/production/repository.py` | `production_orders.production_status`/`production_order_events` — see details below. |
| `app/declarations/repository.py` (Phase 3 declarations) | Read/write of `declarations` and `declaration_cards` — see details below. |
| `app/portal/repository.py` | Read/write of `customer_pedidos`, `customer_pedido_lines` and `customer_pedido_line_photos` — see details below. |

Connection config from environment variables (`DB_HOST` default `"db"` —
**never use that default in Docker Compose**, see
[`ARCHITECTURE.md`](ARCHITECTURE.md)) plus `DB_POOL_MIN_SIZE`/
`DB_POOL_MAX_SIZE` (default `1`/`5`, see "Connection pool" below).
Every connection is opened with `row_factory=dict_row` — every row returned by
a query is a dict by column name, never a positional tuple.

**Transaction contract**: every function here receives an already
open connection (`conn`) and **never commits or rolls back** — the caller is
always the owner of the transaction (`with db.get_conn() as conn: ...`).
This is deliberate (Phase 1d): passing `conn` explicitly instead of hiding it
behind an interface keeps visible in the signature who controls the
commit, which is precisely the point that a real bug (several functions of
`app/orders/service.py` (then `ingestion.py`) each opening its own connection, see below) brought
to light.

**Connection pool (Phase 1d)**: the pool lives in `app/shared/db.py`
(`_conninfo_kwargs`, `_get_pool`, `get_conn`); call sites import the module
(`from app.shared import db`) and use `db.get_conn()`.
`get_conn()` no longer opens a new socket
on every call — it is a `@contextmanager` that wraps a
`psycopg_pool.ConnectionPool`, built lazily (only on the
first real call, never on module import, because
`tests/conftest.py` imports it even without `POSTGRES_PASSWORD`
set). `with db.get_conn() as conn:` behaves exactly as
before at the ~21 existing call sites (commit on clean exit, rollback
on exception) — except that it now reuses a connection from the pool instead of opening
a new one. Gunicorn runs without `--preload`, so each worker builds its
own pool on its first request (if `--preload` is ever added, that
reasoning breaks and the pool construction must move to a
`post_fork` hook).

**Writes — orders/plates** (`app/orders/repository/`)

| Function | What it does |
|---|---|
| `insert_order(conn, *, row, customer_id, created_by)` | Inserts `production_orders` from the full `ExtractedRow` (Phase 2 — like `insert_plate`, instead of listing each POS field as a loose kwarg) + `customer_id`/`created_by`, both required (no default) so every caller chooses explicitly. `row.plate_type`/etc. are ignored (irrelevant for the header). |
| `update_order(conn, order_id, *, ..., customer_id=_UNSET, receipt_type=None, ...)` | Edits the header + the 10 POS fields. `customer_id` uses a private sentinel `_UNSET` (not `None`) as default — passing it explicitly (an int, or `None` to really clear it) changes it; omitting it leaves it untouched. This is deliberate: if the default meant "set `NULL`", any Registro save that does not yet resolve a customer would wipe it by accident. |
| `delete_order` | Deletes plates first (there is no `ON DELETE CASCADE` on the FK), then the order. |
| `insert_plate` | Inserts a plate with its `is_possible_duplicate` flag (+ `unit_price`/`reason`/`vehicle_brand`, Phase 2/3). It also sets `ownership_card_id`: it does not come from the row, it is computed from the order's customer type (`customers_repository.card_id_for_order_plate`, see `resolve_card_id_for_plate`). |
| `update_plate(plate_id, ..., plate_type)` | Narrow edit used by the duplicate review queue — always clears `is_possible_duplicate` (editing = reviewed). Applies the `unit_price` re-snapshot rule (see below), because it also allows changing `plate_type`. Recomputes `ownership_card_id` (cleared if the plate becomes annulled). |
| `update_plate_full(plate_id, ..., plate_type, reason=None, vehicle_brand=None)` | Full edit from the Registro detail. **`is_batch_replacement` must be passed explicitly** — this way, correcting the `plate_number` of a replacement can also turn that flag off (a bug already fixed: before, it stayed marked as a replacement forever). `unit_price` is **not a parameter** — the re-snapshot rule below is the only path that sets it, never a direct caller. |
| `set_possible_duplicate(conn, plate_id, is_possible_duplicate)` | Only sets or clears `is_possible_duplicate` (cleared: "not a duplicate", the reviewer's action); returns `False` when the plate does not exist. |
| `lock_plate(conn, plate_id)` | `SELECT ... FOR UPDATE` of a plate's `plate_type`, `plate_number`, `quantity` and `is_voided`, or `None`: two concurrent partial edits can't overwrite each other. |
| `delete_plate` | Deletes the plate; if that leaves exactly **one** other row flagged with the same `plate_number`, it also clears its flag (there is nothing left to compare it with); if 2+ remain, it leaves them (still ambiguous). |

**`unit_price` re-snapshot rule** (Phase 2, `app/orders/repository/plates.py::_resnapshot_unit_price`, shared by `update_plate`/`update_plate_full`): reads the plate's current `plate_type`/`unit_price` in the same cursor, before the `UPDATE` —
if the `plate_type` **does not change**, the old `unit_price` is kept as is (regardless of whether `quantity` changes); if the `plate_type` **does change**, it takes `pricing_repository.current_prices(conn).get(new_type)` again (it can end up `None` if that type has no configured rate — never a silent `0`). New plate (`/ingest`, PDF, "+ agregar placa"): `app/orders/service.py::_snapshot_unit_price` applies the same principle but as a fallback — only if the row does not already carry its own `unit_price` (the `/ingest` form always sends one, pre-filled by JS but editable).

**Writes — inventory** (`app/inventory/repository.py`)

| Function | What it does |
|---|---|
| `insert_blank_preparation` | Records an ALISTAMIENTO event and returns the stored row (`RETURNING id, prep_date, category, quantity, prepared_by, created_at`). Called by `process_rows` (which ignores the row) and by `app/inventory/service.py::create_blank_preparation` (`POST /api/blank-preparations`, which runs `recalc_inventory` in the same transaction). |
| `recalc_inventory(conn)` | Recomputes `prepared` (sum of `blank_preparations` per category) and `consumed` (sum of non-annulled plates, mapped from `plate_type` to material via `inventory_category`) — **explicitly iterates over the fixed list of categories**, not only over those returned by the `GROUP BY`, so that a category that ran out of live plates also has its `consumed` set to 0 instead of keeping the last value (a real bug, already fixed). |

**Reads (selection — see the file for the full list)**

| Function | What it does |
|---|---|
| `existing_plate_numbers` | Subset of candidate numbers already live (`is_voided=false`) — base primitive of duplicate detection. |
| `find_orders_for_plate` | Live orders that already used a given plate number. |
| `recent_blank_preparations(conn, limit)` | The `limit` newest `blank_preparations` rows, `ORDER BY created_at DESC, id DESC`, whoever recorded them (the API or /ingest). `GET /api/inventory` asks for 20. |
| `inventory_view` | `prepared`, `consumed`, `available = prepared - consumed` (**does not add `initial_stock`**, see [`DATABASE.md`](DATABASE.md#initial_stock-is-a-dead-column)) and `wasted` (recomputed live from `is_plate_annulled`). |
| `recent_orders(limit=50)` | Ordered by `order_date DESC`, not by `created_at` — deliberate, so that a correction to an old order does not bury today's real activity. |
| `find_orders_by_number(order_number)` | **Exact** match (not `ILIKE`), no limit — can return 0/1/2+ rows. Consumed directly by `replace_order`. |
| `search_plates_by_number` / `search_orders_by_number` | Partial search (`ILIKE`) across the whole database, not only in the `recent_orders` window. |
| `order_detail(conn, order_id)` | `(order, plates)` — the order comes with a `LEFT JOIN customers` (`customer_*` columns, `LEFT` because `customer_id` is nullable) to bring the attributes of the resolved customer in a single round trip; the plates include `unit_price`/`reason`/`vehicle_brand` (Phase 2/3) and `is_possible_duplicate`. |
| `review_rows` | Queue of plates with `is_possible_duplicate = true`, each with its order, by plate number, order date and id. |
| `review_row(conn, plate_id)` | One plate in the same shape, flagged or not, or `None`. |
| `colliding_plates(conn, plate_numbers)` | The non-voided plates with exactly one of those numbers (`find_orders_for_plate`'s rule), flagged or not, in the same shape, by order date and id. |
| `list_orders(conn, *, date_from, date_to, customer, payment_method, production_status, query, plate_number, order_number, company_id, limit)` | `OrderListRow`s for the orders API, filters combined with AND, newest first like `recent_orders`, `limit=None` for every one. `query` matches like /records (order number, or a plate's `plate_number`/`plate_to`); `plate_number` and `order_number` match exactly, like `find_orders_for_plate` and `find_orders_by_number`; `company_id` keeps the orders of that customer and of its members. The one home of the API's totals rule: `total` = `SUM(unit_price * quantity)` over plates neither voided nor annulled (a NULL `unit_price` is skipped), `plate_count` the sum of every plate's `quantity`. |
| `get_order_list_row(conn, order_id)` | The same row for one order, or `None`; the detail's count and total. |
| `order_statuses(conn, order_ids)` | `OrderStatusRow` (`id`, `order_number`, `production_status`) of each existing order of the ids, in one query; for `order_progress`. |
| `plates_with_number(conn, order_ids, plate_number)` (`plates.py`) | The non-voided plates of those orders with exactly that number, as `MatchedPlate`s by id: the list's `matched_plates`. |

### `app/customers/repository/customers.py` (Phase 2)

| Function | What it does |
|---|---|
| `resolve_or_create_customer(conn, name, *, type=None, document_type=None, ...)` | Looks up by canonical `name` (`normalize_requested_by`); if it exists, `ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name, type = COALESCE(customers.type, EXCLUDED.type), ...` for each attribute — it never overwrites an attribute the customer ALREADY has, but it does fill in any that is still NULL (so the customers from the historical backfill, all with NULL attributes, fill themselves in through normal use instead of staying blank forever). The attributes of a genuinely new customer are written in the INSERT branch as usual. `app/orders/service.py` (`process_rows`/`replace_order`/`update_order`) calls this function with the name only (everything `None`), so for them `COALESCE(existing, NULL) = existing` — a no-op, same as before; `create_order` calls it with the attributes of the order's customer. The attributes are `type`/`document_type`/`document_number`/`document_relation`/`phone`/`email` plus the person data `address`/`neighborhood`/`municipality` (also with `COALESCE`: never overwritten). |
| `get_customer(conn, customer_id)` / `get_customer_by_name(conn, name)` | Point lookups. |
| `find_customer(conn, name, document_number)` | The customer of a name, or of an old name in `customer_aliases` unless the document is another one. |
| `set_parent(conn, customer_id, parent_customer_id)` / `list_members(conn, customer_id)` / `list_parents(conn)` | The company a customer belongs to, the customers of a company and the companies with customers. `service.parent_problem` checks the link first; `resolve_or_create_customer(parent_customer_id=...)` sets it only on a new customer. |
| `merge_customers(conn, *, kept_id, merged_id, user_id)` (`app/customers/merge.py`) | Moves every row that points at the merged customer (`CUSTOMER_REFERENCES`, checked by a test against the foreign keys) to the kept one, fills only its empty fields, keeps the old name as an alias, logs the removed data and deletes it. Refuses a merged customer with portal users and a merge that would nest companies. |
| `list_customers(conn)` | All customers, alphabetical; used by `GET /api/customers` (through `service.search_customers`), which the point of sale's customer search calls. |
| `update_customer(conn, customer_id, *, name, type, document_type, ...)` | REAL overwrite, no `COALESCE` — unlike `resolve_or_create_customer`, this one does replace (or delete, if `None` is passed) an attribute the customer already had. It is the only function that can do so (including `address`/`neighborhood`/`municipality`; `transit_license` no longer exists in `customers`); it is used exclusively by `PATCH /api/customers/<id>` (the Next.js `/customers` screen), the admin screen for manually correcting a mistyped value or completing one of the 191 customers from the historical backfill. No uniqueness pre-check on `name` — a rename that collides with another existing customer raises `psycopg.errors.UniqueViolation`, which the service turns into a 409 `customer_name_exists` with a Spanish message instead of a 500. The service (`app/customers/service.py::update_customer`) validates the merged customer first: a `document_number` with no `document_type` is refused (`CustomerValidationError` on `document_type`, "Elige el tipo de documento para este número."); a type with no number is allowed. |

### `app/customers/repository/ownership_cards.py` (Phase 2 declarations)

Normalizes inputs inside the layer: license with `strip` + uppercase,
plate with `normalize.clean_plate`, free text with `strip` (empty →
`None`). It does not pre-check uniqueness: `UniqueViolation`/`ForeignKeyViolation`
propagate as is (the DB is the source of truth). See
[`DATABASE.md`](DATABASE.md) for the columns and the conflict states.

| Function | What it does |
|---|---|
| `create_ownership_card(conn, customer_id, *, transit_license, plate_number, engine_number=None, chassis_number=None, vehicle_type=None, registered_in=None, vehicle_brand=None)` | Inserts a card and returns its `id`. |
| `get_ownership_card(conn, card_id)` | `OwnershipCardRecord` or `None`. |
| `get_ownership_card_by_transit_license(conn, transit_license)` / `get_ownership_card_by_plate_number(conn, plate_number)` | Exact lookup by the normalized form; `OwnershipCardRecord` or `None`. |
| `list_ownership_cards_for_customer(conn, customer_id)` | A customer's cards, ordered by `id`. |
| `reassign_ownership_card(conn, card_id, new_customer_id)` | Changes the card's owner (simple `UPDATE`; admin action of the review flow). |
| `resolve_card_id_for_plate(conn, plate_number, customer_type, *, plate_to=None, is_voided=False, is_plate_annulled=False, is_batch_replacement=False)` | Read-only. Returns the `id` of the card a manufactured plate must be linked to (`plates.ownership_card_id`) or `None`. Never links if the customer is `EMPRESA`/`TRÁNSITO` (`CARD_LINK_EXCLUDED_CUSTOMER_TYPES`), if it is a range, replacement, annulled or has no real plate; with a `NULL` type it does try. Compares with `clean_plate(plate_number)`. |
| `card_id_for_order_plate(cur, *, order_id, plate_number, plate_to, is_voided, is_plate_annulled, is_batch_replacement)` | Read-only, on the caller's cursor. Looks up the customer type of the plate's order and delegates to `resolve_card_id_for_plate`. Used by `insert_plate`, `update_plate`, `update_plate_full` and `relink_plates`. |
| `relink_plates(conn, *, order_id=None, customer_id=None)` | Recomputes `plates.ownership_card_id` for all plates of an order or of all orders of a customer (exactly one parameter). Called by `update_order` (if `customer_id` is passed) and `update_customer` (`customers.py`), because changing the customer or their type changes which plates can have a card. |
| `find_card_conflicts(conn, *, customer_id, transit_license, plate_number)` | Read-only. Returns `CardLookup(by_transit_license, by_plate_number, status)` with `status` in `new` / `same_card` / `other_owner` / `data_mismatch` (`CARD_STATUS_*` constants). The pure decision is in `classify_card_lookup`. |

`card_id_for_order_plate` and `relink_plates` read and write the orders
domain's `production_orders` and `plates` tables, but they live here so the
dependency only points `app.orders` → `app.customers`: `update_customer` has
to relink a customer's plates, and importing `app.orders` from
`app.customers` would make a cycle. A `TODO(phase 4)` marks them.

### `app/declarations/repository.py` (Phase 3 declarations)

Data layer only; the decision rules are in `app/declarations/service.py`
(below). A declaration has one declarant and several ownership cards
(`declaration_cards`). Columns, states and alerts: [`DATABASE.md`](DATABASE.md).
Constants: `STATUS_PENDING_REVIEW` / `STATUS_APPROVED` / `STATUS_REJECTED` and
`FLAG_PLATE_MADE_RECENTLY` / `FLAG_CARD_OTHER_OWNER` / `FLAG_CARD_DATA_MISMATCH` /
`FLAG_CUSTOMER_TYPE_MISMATCH`, `FLAG_CUSTOMER_DOCUMENT_MISMATCH`. Records:
`DeclarationRecord` (row of `declarations`) and `DeclarationCardRecord` (row of
`declaration_cards`).

| Function | What it does |
|---|---|
| `insert_declaration(conn, *, acting_as, status, submitted_data, review_flags=None, gestor_id=None, declarant_signature_path=None, notarized_pdf_path=None, submitter_ip=None, user_agent=None, accepted_terms_at=None, declarant_id_front_path=None, declarant_id_back_path=None, accepted_data_policy_at=None, accepts_marketing=None)` | Inserts the header and returns the `id`. |
| `insert_declaration_card(conn, declaration_id, *, position, reason, plate_quantity, plate_number, transit_license, owner_data, engine_number=None, ..., owner_relation=None, review_flags=None, customer_id=None, ownership_card_id=None)` | Inserts a card of the declaration and returns the `id`. |
| `get_declaration(conn, declaration_id)` | `DeclarationRecord` or `None`. |
| `list_declaration_cards(conn, declaration_id)` | The cards of a declaration, ordered by `position`. |
| `list_cards_for_declarations(conn, declaration_ids)` | The cards of several declarations in a single query: `{declaration_id: [DeclarationCardRecord, ...]}` (for list screens, no N+1). |
| `list_declarations(conn, *, status=None, query=None)` | `pending_review` first, then the newest. `query` searches (case-insensitive, with `%`/`_`/`\` literal) the declarant's name and document (and the linked gestor's) and, in **any** of the cards, plate, license, declared owner's name and document, and the linked customers/cards. |
| `count_recent_by_ip(conn, ip, *, since)` | Declarations from that IP with `created_at >= since` (the form's per-IP limit). |
| `set_declaration_review(conn, declaration_id, *, status, reviewed_by, note=None, gestor_id=None)` | Records the decision (`reviewed_at = now()`) and the `gestor_id`. It does not validate the previous state. |
| `set_declaration_card_links(conn, declaration_card_id, *, customer_id, ownership_card_id)` | Links a card of the declaration to the owner and the ownership card created/linked on approval. |
| `set_declaration_production_order(conn, declaration_id, production_order_id)` | Marks the declaration as served by an order (or `None` to clear it). It does not check the state: the caller does (`/ingest`). |
| `list_declarations_by_production_order(conn, order_id)` | The declarations served by that order (`production_order_id`), ordered by `id`; `[]` if it has none. |

`app/orders/repository/plates.py` adds `last_fabrication_date(conn, plate_number)`: read-only,
the most recent `order_date` of a plate with that exact number, **ignoring**
`is_voided` or `is_plate_annulled` plates; `None` if it was never manufactured.

### `app/declarations/service.py` (Phase 3 declarations)

Business logic without Flask; receives `conn` and never commits/rolls back.

Input model: `DeclarationInput(acting_as, declarant: PersonInput, cards:
list[OwnershipCardInput], signature_file, ...)`, which also carries
`accepted_data_policy: bool = False` and `accepts_marketing: bool | None = None`
(authorization for personal data processing under Law 1581 and YES/NO to
commercial information; `submit_declaration` stores `accepted_data_policy_at` and
`accepts_marketing`). The legal text of that authorization lives **only once**
in constants of this module (`DATA_POLICY_TITLE`, `DATA_POLICY_PARAGRAPH_1`,
`DATA_POLICY_PARAGRAPH_2` and `_PARTS`, `DATA_POLICY_EMAIL`, `DATA_POLICY_URL`,
`MARKETING_STATEMENT`, `MARKETING_LINE`), which the form and the PDF read;
`parse_marketing_choice` converts the form's `SI`/`NO` into `True`/`False` and
everything else into `None`. There is **a
single declarant** (the owner/holder themself, or a gestor) and **a single
signature**, which covers all the cards. **No PDF is uploaded with the
declaration**: for a loss, staff hand over the declaration as a PDF,
the customer has it authenticated at a notary office and brings it back (a flow outside the
form), so no reason requires a file. Each `OwnershipCardInput` carries its
card fields, its `reason` (`DETERIORO` / `PÉRDIDA`), its `plate_quantity`
(1..`normalize.max_plates_per_card`: 2 for cars, 1 for the rest; the total is
derived by summing) and, only if the declarant is `GESTOR`, its own `owner`
(`PersonInput`) and `owner_relation` (`DUEÑO` / `POSEEDOR`). If the declarant is
the owner or holder, all the cards are theirs. Maximum `MAX_CARDS` = 30
cards per declaration.

| Function | What it does |
|---|---|
| `declaration_errors(inp)` | Every validation error as a `DeclarationError(field, message, card)`: the form field it is about (without `card_<i>_`), the Spanish message and the card's 0-based position (`None` when it is not about one card). The only copy of the rules; `submission.py` turns them into the field keys of the public API. |
| `validate_declaration(inp)` | The messages of `declaration_errors`, in order: a list of errors in Spanish (empty = valid): declarant (the name, of declarant or owner, cannot contain digits, same as "Solicitado por" in `/ingest`), single signature, terms, authorization for personal data processing («Debe autorizar el tratamiento de datos personales.») and YES/NO answer to commercial information («Indique si autoriza el envío de información comercial.») always; 1..`MAX_CARDS` cards; per card (prefixed with `Tarjeta N: `): required fields (including «Matriculado en» and the front/back photos of the card and that of the plate(s) used, whether the reason is `DETERIORO` or `PÉRDIDA`, unless the card carries `plates_lost` («Perdí mis placas»); at declaration level, those of the ID document), vocabulary with `normalize_choice`, plate with `validate_plate`, plate quantity within the type's range, owner and relation if gestor; plate or license repeated within the submission. A loss does not require any additional file (notary authentication happens outside). |
| `submit_declaration(conn, inp, *, today=None)` | Computes the alerts of each card, stores the declaration **always** as `pending_review` (with or without alerts) and **creates nothing** (no customers, no gestor, no ownership cards). Returns `SubmitResult(declaration_id, status, flags)`. `today` defaults to the Bogotá date. |
| `approve_declaration(conn, id, reviewer_user_id, *, reassign_card_ids=(), note=None, customer_choices=())` | Only from `pending_review` (the point of sale reviews it). This is where the gestor (if any) and, for **each** card, its owner and its ownership card are created/linked; it works the same with or without alerts. `reassign_card_ids` are ids of `declaration_cards` whose existing card belongs to another customer and can be moved. An existing customer with `NULL` type is switched to the expected type; with another type, `ValueError`. A card of another owner not in `reassign_card_ids`: `ValueError`; license/plate that do not match: always `ValueError`. A conflict that appeared **after** submission (the declaration was saved without alerts) is detected here: a clear `ValueError` and nothing changes. Everything is verified **before** writing (all or nothing); the messages name the card and its plate. Each person is looked up with `find_customer` (name, then old name unless the document is another one). A person who would be created with a document another customer has, or that another name of the same declaration has, raises `RepeatedDocumentError` (one person at a time, with the customers to choose from) until `customer_choices` answers it: a `CustomerChoice` with the declared name and document and the `customer_name` to use, or `None` to create a new one. A name that isn't one of the options asks again, and the chosen customer still has to pass the type rule. |
| `reject_declaration(conn, id, reviewer_user_id, note)` | Marks `rejected` (note required); creates nothing. |

Flow: **all declarations arrive as «Por revisar» (pending review)**; the point of sale approves them and only then are the customer and the ownership cards created. The alerts (evaluated **per card**) only tell the reviewer what to look at:

| Situation on submission | Result |
|---|---|
| Any alert (`plate_made_recently`, `card_other_owner`, `card_data_mismatch`, `customer_type_mismatch`, `customer_document_mismatch`) on **any** card | The whole declaration stays `pending_review`; **nothing is created** (no customers, no gestor, no cards); the links stay `NULL`. Each card stores its alerts and `declarations.review_flags` is the union. |
| No alerts | Also `pending_review`, with empty `review_flags`; nothing is created either. **There is no automatic approval.** |
| On approval: new owners + new cards | `approved`; in the same transaction the GESTOR (if any), the CUSTOMERS and the cards are created. |
| On approval: the same owner repeated across several cards (or several declarations) | A **single** customer (identified by canonical name). |
| On approval: existing customer (type `CLIENTE`) with another card | `approved`; the customer is linked without modifying it and the new card is created. |
| On approval: same customer, same license and plate, after 6 months | `approved`; the existing card is linked **without modifying it** (the differing secondary data stays only in `submitted_data`). |
| On approval: existing customer/gestor | They are only linked, never modified. |

`submitted_data` ends up with the canonical shape `{"acting_as", "declarant",
"cards": [{..., "owner", "owner_relation"}], "raw"}` (see
[`DATABASE.md`](DATABASE.md)).

**Privacy:** `SubmitResult.flags` is for staff and logs only. The web layer
must **never** show them to the anonymous person submitting (nor anything about the previous owner or
the manufacturing date); only "Recibimos tu declaración" (We received your declaration).

### `app/portal/repository.py` (customer pedidos)

Data layer only. Every customer-side function takes the caller's
`customer_id` (and `user_id`, except `list_sent_pedidos`) and applies them in the SQL: an `open`
pedido exists only for the user who created it, the rest for every user of
the customer, and a pedido the caller may not see behaves like one that
doesn't exist. Only `return_pedido`, `attend_pedido` and the staff reads
below take no `customer_id`. Every write returns whether it changed something and
sets `updated_at`. Columns: [`DATABASE.md`](DATABASE.md).

| Function | What it does |
|---|---|
| `create_open_pedido(conn, *, customer_id, user_id)` | Creates the user's open pedido and returns its `id`. `UniqueViolation` when they already have one. |
| `get_open_pedido(conn, *, customer_id, user_id)` / `get_pedido(conn, pedido_id, *, customer_id, user_id)` | `CustomerPedidoRecord` or `None`. |
| `list_sent_pedidos(conn, *, customer_id, plate=None)` | Every pedido of the customer except the open ones, last sent first; with `plate` (cleaned), only those with a line holding it as `plate_number` or `plate_to`. |
| `update_payment_method(...)` | Only while `open` or `returned`. |
| `delete_open_pedido(...)` | Deletes the user's open pedido and its lines. |
| `list_lines(...)`, `add_lines(..., lines)`, `update_line(conn, line_id, ..., line)`, `delete_line(conn, line_id, ...)` | The lines, from `ParsedLine` values. The writes work only while `open` or `returned`, and lock the pedido first, so a submit at the same time can't let a late edit through. |
| `lock_line(...)`, `lock_plate_line(...)`, `insert_line_photo(...)`, `delete_line_photos(..., sides)` | The ownership card photos of a line, written under the same lock and only while `open` or `returned`. `delete_line_photos` returns the names of the files to delete after the commit. |
| `get_line_photo_file(...)` / `get_staff_line_photo_file(...)` | The stored name of one photo, for the customer and for the staff (never of an open pedido), or `None`. |
| `submit_pedido(conn, pedido_id, *, customer_id, user_id)` | `open`/`returned` → `submitted`. The first submit assigns the number; a resend keeps it. |
| `find_plate_matches(conn, plates, *, customer_id, user_id)` | The lines holding any of the plates (as `plate_number` or `plate_to`) in the pedidos the user may see: the customer's sent ones and the user's own open one. Feeds the duplicate warnings. |
| `count_lines_added_since(conn, *, customer_id, user_id, window)` | How many stored lines were added within `window` to the pedidos the user created: the line limit. |
| `return_pedido(conn, pedido_id, *, returned_by, return_note)` | `submitted` with no order → `returned`. |
| `attend_pedido(conn, pedido_id, *, production_order_id, attended_by)` | Links a `submitted` pedido with no order to its production order. |
| `list_staff_pedidos(conn, tab)` / `count_staff_pedidos(conn)` | The pedidos of one staff tab (`STAFF_TABS`: `to_attend`, `returned`, `attended`) as `StaffPedidoRecord` (with the usernames of who sent, returned and attended, read from `users`, and the line count), and the count of every tab. Never an open pedido. |
| `get_staff_pedido(conn, pedido_id)` / `lock_sent_pedido(conn, pedido_id)` / `list_staff_lines(conn, pedido_id)` | One sent pedido (`lock_sent_pedido` takes it `FOR UPDATE`, for a return or an order save) and its lines; `None` / `[]` for an open or unknown one. |

### `app/portal/service.py` (customer pedido rules)

The state rules are pure, no Flask or database. `pedido_state(status, production_order_id)`
derives the state (`open`, `submitted`, `returned` or `attended`), and
`check_transition(from_state, to_state)` raises `InvalidTransitionError` (a
`ValueError` with a Spanish message) for anything but `open` → `submitted`,
`submitted` → `returned`, `returned` → `submitted` and `submitted` →
`attended`. Deleting the linked order makes an attended pedido `submitted`
again (`ON DELETE SET NULL`).

The open pedido rules of the portal API take a `conn` and the caller's
`customer_id`/`user_id` and never commit: `get_open_pedido`, `add_line`,
`update_line`, `delete_line`, `read_import` + `import_lines` and
`submit_open_pedido`. `clean_line` checks and normalizes a line
(`PedidoValidationError` with the field messages), every returned line
carries its duplicate warnings, and `LINE_LIMIT`/`LINE_WINDOW` and
`MAX_IMPORT_BYTES` are the limits; see [`WEB.md`](WEB.md), "Portal
endpoints".

The sent pedidos rules take the same arguments: `list_sent_pedidos` (its
`status` and `plate` filters, `InvalidFilterError` for an unknown status),
`get_sent_pedido`, and for a returned pedido `update_returned_payment_method`,
`add_returned_line` (the line limit counts for the pedido's `created_by`),
`update_returned_line`, `delete_returned_line` and `resubmit_returned_pedido`.
An unknown, foreign or open pedido raises `PedidoNotFoundError`, a sent one
not returned `PedidoNotEditableError`. The state the customer sees is the pure
`customer_state(status, production_order_id, progress)`: one of
`CUSTOMER_STATES` with its Spanish label (`CUSTOMER_STATE_LABELS`), from
`pedido_state` and the order's `OrderProgress`, read in one batch through
`app/orders/service.py::order_progress`.

The photo rules serve both: `pedido_id` is `None` for the user's open pedido.
`check_photo_line` (`PhotoOnRangeError`), `save_line_photo`,
`delete_line_photo` and `line_photo_file` (`PhotoNotFoundError`). They, and
the line updates and deletes, hand back the files no row uses any more; the
API deletes them with `delete_stored_files` once the transaction committed.

### `app/portal/staff_service.py` (INGSE's review)

`list_pedidos(conn, tab)` (`InvalidFilterError` for an unknown tab),
`get_pedido(conn, pedido_id)` (each line with its tariff, estimated value,
the other live orders holding its plates and its format warnings),
`line_photo_file(conn, pedido_id, line_id, side)` and
`return_pedido(conn, pedido_id, *, status, note, user_id)`
(`PedidoValidationError`, `PedidoNotFoundError`, `InvalidTransitionError`)
serve `/api/customer-pedidos`. `PortalCustomerPedidoGateway` implements
`app/orders/customer_pedidos.py::CustomerPedidoGateway`: it reads a sent
pedido for `POST /api/order-drafts` and `POST /api/orders`, attends it
with the new order, and counts and lists the newest ones waiting to be attended
(`waiting`, which `app/dashboard/` reads through
`app/orders/customer_pedidos.py::waiting_customer_pedidos`).

`app/portal/` imports only `app/orders/` and `app/shared/`, and only
`app/main.py` imports it, to register its blueprint.

### `app/auth/repository/users.py` (Phase 2)

Real backend of the login — replaces the `AUTH_USERS`/`AUTH_ROLES` env vars.

| Function | What it does |
|---|---|
| `get_user_by_username(conn, username)` | Used by `app/auth/login.py::authenticate` on every login. Returns the row even if `active=False` — it is `authenticate` that decides that an inactive user cannot log in, not this lookup. |
| `get_user_by_id(conn, user_id)` | For a refresh (`app/auth/login.py::refresh`), which reloads the user behind a refresh token, and the users admin screen. |
| `create_user(conn, *, username, password_hash, roles, active=True, assigned_by=None, customer_id=None, must_change_password=False)` | Inserts the user and one `user_roles` row for each distinct role (repeats are ignored). A nonexistent role is rejected by the `user_roles_role_fkey` FK (`ForeignKeyViolation`). `customer_id` makes it a portal user (`app/auth/portal_accounts.py`); staff users keep the defaults. |
| `list_users(conn)` | All users, by `id`. |
| `list_users_for_customer(conn, customer_id)` | The portal users of one customer (active or not), by `id`. |
| `list_users_with_role(conn, role)` | The users (active or not) that have that role, by `id`. |
| `update_user(conn, user_id, *, active)` | Changes only the active state. `False` if the user does not exist. |
| `set_user_roles(conn, user_id, roles, *, assigned_by=None)` | **Replaces** the set of roles: deletes those not in `roles` and inserts the missing ones with `assigned_by`; those that stay keep their `assigned_at`. `False` without writing anything if the user does not exist. |
| `assign_role(conn, user_id, role, *, assigned_by=None)` | Adds a role. `True` if it added the row, `False` if the user already had it. |
| `unassign_role(conn, user_id, role)` | Removes a role. `True` if it deleted the row. |
| `get_user_permissions(conn, user_id)` | The union of the codes stored in `role_permissions` for all the user's roles, in a single query (`frozenset`). It does not apply `effective_permissions`: the caller does (`current_user()`). |
| `set_user_password(conn, user_id, password_hash)` | Replaces the hash (werkzeug format, computed by the caller). `False` if the user does not exist. |
| `count_active_users_with_role(conn, role)` | How many **active** users have that role in `user_roles` — so that a future management screen does not leave the system without any active admin. |

`UserRecord` carries `roles`, the names of the user's roles in alphabetical
order (empty list if none), and `created_at` (default
`None`, so as not to break anyone constructing it by hand). The role write
functions are not yet used by any route: they are for the future
user management screen.

### `app/auth/permissions.py` (permission catalog)

Pure Python, no Flask or database. `PERMISSIONS` is the ordered tuple
of the 14 `(code, label)` pairs: the code is an English identifier
(`orders.capture`, `records.view`, `users.manage`, ...) stored
in `role_permissions.permission`, and the label is the Spanish text
that staff will see. `PERMISSION_CODES` is the `frozenset` of those codes and
`ADMIN_ROLE = "admin"`. The catalog has a mirror in the `permissions`
table (same codes, labels and order; see
[`DATABASE.md`](DATABASE.md)) and a test requires them to be identical: adding a
code requires a new migration and an entry in the tuple.

`effective_permissions(roles, stored)` returns the real permissions of a
user with those roles: if `ADMIN_ROLE` is among them, always all 14
codes (regardless of what is stored, so no admin is left without
access to a new permission); otherwise, the stored codes that still
exist in the catalog (unknown ones are discarded). `stored` is the
union of the `role_permissions` codes of all the user's roles
(`repository.get_user_permissions`). `app/auth/login.py` applies it at every
login and refresh and puts the result in the access token's `perms`; each
protected route asks for a code with `@permission_required`
(`app/shared/auth.py`, see [`WEB.md`](WEB.md)).

### `app/auth/repository/roles.py`

Read/write of `roles` and `role_permissions`, and read of
`permissions` (see [`DATABASE.md`](DATABASE.md)). `get_role_permissions` reads
the codes of a single role (for the access token's permissions, `app/auth/login.py`
uses `repository.get_user_permissions`, the union of all the user's roles); the
writes and `list_permissions` are for a future role management
screen. The `permissions.PERMISSIONS` catalog has a mirror in the `permissions`
table. Permission codes are validated against
`permissions.PERMISSION_CODES` in Python before writing, which gives a clear
`ValueError`, and are also enforced by the FK
`role_permissions_permission_fkey` (migration `0017`). It does not protect the system roles
nor the last active admin: the management screen will decide that
with `is_system` and `count_active_users_with_role`.

`RoleRecord(name, label, is_system, permissions, user_count)`:
`permissions` are the stored codes in alphabetical order and `user_count`
counts all users that have that role in `user_roles`, active or not.
`PermissionRecord(code, label)`: a row of `permissions`, a code of the
catalog and its Spanish label.

| Function | What it does |
|---|---|
| `list_roles(conn)` | All roles: system ones first, then by `label`. |
| `list_permissions(conn)` | The whole `permissions` catalog as `PermissionRecord`, in `sort_order` order (that of `PERMISSIONS`). |
| `get_role(conn, name)` | `RoleRecord` or `None`. |
| `get_role_permissions(conn, name)` | The stored codes (`frozenset`, empty if the role does not exist). It does not apply `effective_permissions`: the caller does. |
| `create_role(conn, *, name, label, permissions)` | Inserts a non-system role and its permissions. `ValueError` before writing if any code is not in the catalog; a repeated `name` or `label` raises `UniqueViolation` (no pre-check). |
| `update_role(conn, name, *, label, permissions)` | Changes the label and **replaces** (does not merge) the permissions. Same `ValueError` validation; `False` without writing anything if the role does not exist. |
| `delete_role(conn, name)` | Deletes the role and, in cascade, its permissions. `False` if it did not exist. If any user still has it, the FK `user_roles_role_fkey` raises `ForeignKeyViolation` (no pre-check). |

### `app/auth/refresh_tokens.py` (refresh tokens)

Opaque refresh tokens of the JWT authentication (docs/MIGRATION_PLAN.md,
"Phase 2"). **No route uses it yet**: the login, refresh and logout endpoints
come in a later task. Takes an open `conn` and never commits. The raw token
(`secrets.token_urlsafe(32)`) is only returned to the caller; only its SHA-256
hex is stored (see `refresh_tokens` in [`DATABASE.md`](DATABASE.md)).

| Function | What it does |
|---|---|
| `issue(conn, user_id)` | A new token in a new family, valid for `REFRESH_TOKEN_LIFETIME` (30 days, from `app/shared/tokens.py`). Returns the raw value. |
| `rotate(conn, raw)` | `(user_id, new_raw)`: revokes the token and issues its successor in the same family. `None` for an unknown or expired token (an expired one does not revoke its family), and for a revoked one, after revoking every token of its family (reuse detection). The lookup is `SELECT ... FOR UPDATE`, so two concurrent rotations of the same token serialize and the second one takes the reuse path. |
| `revoke(conn, raw)` | Revokes that one token; unknown or already revoked is a no-op. |
| `revoke_user(conn, user_id)` | Revokes every token of the user, in every family. Nothing calls it yet. |

### `app/auth/account_links.py` (invitation and reset links)

The single-use links of the portal users, over `account_tokens`
(`app/auth/repository/account_tokens.py`). The raw token is only in the link,
`<PUBLIC_BASE_URL>/set-password#<token>`; the table holds its SHA-256.

| Function | What it does |
|---|---|
| `issue_invitation(conn, user_id, *, created_by)` | A 7-day link; ends the user's earlier unused links by setting `expires_at` to now. |
| `check_invitation_limit(conn, created_by)` | `TooManyInvitationsError` after 30 invitations by that staff user in an hour. |
| `pending_user_ids(conn, user_ids)` | Those with an invitation and none used. |
| `send_invitation(to, customer_name, link)` | Sends the email; `False` when it fails. Called after the commit. |
| `request_password_reset(address)` | A 1-hour link by background email for an active, accepted portal user, at most 3 an hour; does nothing for anyone else. Opens and commits its own connection. |
| `set_password(raw, new_password)` | Locks the token row, stores the password, clears `must_change_password`, uses up the link, ends the others and revokes the user's refresh tokens. Returns the message of a short password without touching the link; `InvalidLinkError` for any link that no longer works. |

### `app/auth/portal_accounts.py` (portal users)

The portal users of a customer, behind `/api/customers/{id}/users`
(`app/customers/portal_users_api.py`). It writes through
`app/auth/repository/` and never commits: the caller does. `PortalUser` is
what staff see of one (`id`, `username`, `active`, `created_at`,
`must_change_password`, `last_login_at`, `invitation_pending`), never the hash.

| Function | What it does |
|---|---|
| `list_portal_users(conn, customer_id)` | The customer's portal users by `id`, each with its latest successful login (`repository.last_successful_logins`, over `login_attempts`; `None` if none). |
| `create_portal_user(conn, *, customer_id, email, temporary_password, created_by)` | Checks the email (`normalize_email`) and the password length (`PASSWORD_MIN_LENGTH`) (`PortalUserValidationError` with every bad field), then creates an active user whose username is the lowercase email, with only the `customer` role, `customer_id`, `must_change_password = true` and the werkzeug hash. A repeated email raises `PortalEmailExistsError`. |
| `invite_portal_user(conn, *, customer_id, email, created_by)` | The same with a random password nobody knows; returns the user and the invitation link. `TooManyInvitationsError` past the hourly limit. |
| `invite_portal_user_again(conn, *, customer_id, user_id, created_by)` | A new link for a pending user; `None` for a user who isn't this customer's, `InvitationNotPendingError` for an inactive or accepted one. |
| `set_portal_user_active(conn, *, customer_id, user_id, active)` | `None`, writing nothing, for an unknown user or one that isn't a portal user of this customer (staff included). Sets `active`; turning an active user off revokes its refresh tokens and ends its unused links. |

Whether a customer may get portal users is a customers rule,
`app/customers/service.py::portal_ineligibility`: `None` for a `GESTOR`,
`EMPRESA` or `TRÁNSITO` customer with document type and number, otherwise
the Spanish reason (the type is checked first).

### `app/auth/repository/refresh_tokens.py`

The `refresh_tokens` SQL behind `app/auth/refresh_tokens.py`; no route uses it
yet. It only ever writes and compares `token_hash`. `RefreshTokenRecord` is one
row. `insert_refresh_token`, `get_refresh_token_for_update` (the row by hash,
locked `FOR UPDATE`), `revoke_refresh_token` (one row by id),
`revoke_refresh_token_family` and `revoke_user_refresh_tokens`. Revoking sets
`revoked_at` to `utc_now()` and never touches an already revoked row.

### `app/production/repository.py` (production status)

Data layer only for the production status of orders
(`production_orders.production_status`, `production_order_events` and
`order_deliveries`, see
[`DATABASE.md`](DATABASE.md)); the transition rules are in
`app/production/service.py` (below). It never commits. Constants: `STATUS_PENDING`,
`STATUS_IN_PROGRESS`, `STATUS_READY`, `STATUS_DELIVERED`,
`PRODUCTION_STATUSES` (all four, in that order) and `ACTIVE_STATUSES` (the first
three: what is still in the workshop). Records: `ProductionOrderSummary` (an
order as the board lists it: `plate_count` sums `quantity` of the
non-annulled plates, `plates` is built the same as `OrderSummary.plates`,
`declaration_ids` are the declarations served by the order and
`status_changed_at` is the last event or, if there is none, the order's
`created_at`), `ProductionEvent` (`from_status`, `to_status`, `username`,
`created_at`), `ProductionOrderCard` (an order as the JSON API lists it:
`plates` is the list of its non-voided plates by id, each
`{"plate_number", "plate_type"}`, and `has_declaration` whether any
declaration is linked to it), `ProductionOrderRecord` (an order's header for
the API detail, with `production_status`, `status_changed_at` and
`declaration_ids`, without prices, payment or receipt) and `ProductionPlate`
(one plate of the detail, without price; the flags `COALESCE`d to `false`).

| Function | What it does |
|---|---|
| `list_production_orders(conn, *, status, query=None, limit=200)` | Orders for the board, excluding those whose plates are **all** `is_voided` (an order with no plates does appear). `status=None` = all. `query` (if not blank) searches partially, case-insensitive, in `order_number` or in any plate of the order, cleaned with `normalize.clean_plate` (`"abc 123"` finds `ABC123`). Active statuses come out oldest to newest (`order_date`, `id`); `delivered` and "all", newest to oldest. |
| `search_production_orders(conn, *, statuses, customer, delivery_from, delivery_to, query, delivered_since, limit=200)` | `ProductionOrderCard`s for the JSON API, with the same fully-voided exclusion and `query` search as `list_production_orders`. `statuses=None` = all, otherwise `production_status = ANY(...)`; `customer` (if not blank) a case-insensitive part of `requested_by`; `delivery_from` / `delivery_to` inclusive bounds on `delivery_date` (either one leaves out orders without one); a `delivered` order is kept only when its `status_changed_at` is at or after `delivered_since` (naive UTC). Oldest first when `statuses` holds only active statuses, newest first otherwise. |
| `get_production_order(conn, order_id)` | The `ProductionOrderRecord`, or `None` if the order does not exist (a fully voided order is returned). |
| `list_production_plates(conn, order_id)` | Every plate of the order as `ProductionPlate`, by id, voided ones included. |
| `count_by_production_status(conn)` | `{status: count}` with all four keys always (0 if none), with the same exclusion of fully annulled orders. |
| `get_production_status(conn, order_id)` | The status, or `None` if the order does not exist. |
| `set_production_status(conn, order_id, *, from_status, to_status, user_id)` | `UPDATE ... WHERE id = %s AND production_status = from_status`: only if exactly one row changed it inserts the event and returns `True`; otherwise it writes nothing and returns `False`. |
| `list_production_events(conn, order_id)` | The order's history, oldest to newest; `username` is `None` if the event has no user. |
| `production_statuses_for_orders(conn, order_ids)` | `{order_id: status}` in a single query; `{}` without querying if the list is empty. |
| `insert_delivery(conn, order_id, *, received_by_name, received_by_document, signature_key, user_id)` | Inserts the `order_deliveries` row of a signed delivery; raises `UniqueViolation` when the order already has an active one (`order_deliveries_active_order_idx`). |
| `get_active_delivery(conn, order_id)` | The non-voided delivery as `OrderDelivery` (`received_by_name`, `received_by_document`, `signature_key`, `delivered_by` the username from `users`, `delivered_at`), or `None`. |
| `void_active_delivery(conn, order_id, *, user_id)` | Sets `voided_at = now()` and `voided_by` on the active delivery; `False` when there was none. Never touches the file. |
| `has_any_delivery(conn, order_id)` | Whether the order has any delivery row, active or voided. |

### `app/production/service.py` (production status rules)

Business logic without Flask; receives `conn` and never commits/rolls back. An
order advances one step at a time: `pending` → `in_progress` → `ready` →
`delivered`. `next_status(status)` / `previous_status(status)` follow
`PRODUCTION_STATUSES` and return `None` past either end or
for an unknown status.

`advance_order(conn, order_id, user_id, *, expected_status)` advances one step and
returns the new status; `revert_order(...)`, with the same signature, goes back one
step (undo), also from `delivered` to `ready` to correct a delivery
marked by mistake. Both raise `ValueError` with the message for staff,
in this order, and without changing anything:

1. The order does not exist: `"La orden no existe."`
2. Only `advance_order`, with `expected_status == "delivered"`: `"La orden ya fue entregada."`
   Only `revert_order`, with `expected_status == "pending"`: `"La orden todavía no ha empezado."`
3. The current status is no longer `expected_status`, or the conditional update
   changed no row: `"El estado de la orden cambió mientras tanto. Revisa el estado actual e inténtalo de nuevo."`

**Optimistic concurrency**: `expected_status` is the status the person
saw on screen. The change only happens if the order is still in that status (it is
checked on read and enforced again in the conditional `UPDATE` of
`set_production_status`), so two people clicking at the same time never
move the order two steps: the second one gets the "cambió mientras
tanto" (changed in the meantime) message. The transition functions take no
role or permission.

**Step permissions**: `may_advance(status, permissions)` /
`may_undo(status, permissions)` decide who may make each step from a
collection of permission codes (the access token's `perms`), and are used by
the JSON API (`api.py`) and mirrored by the Next.js board
(`frontend/src/features/production/steps.ts`):
`production.manage` allows every step; otherwise `production.deliver` allows
only advancing from `ready` and undoing from `delivered`; anything else is
denied. The API judges the posted `expected_status`, before the
transition runs.

**JSON API helpers**: `event_type(from_status, to_status)` is `"advance"` when
`to_status == next_status(from_status)` and `"undo"` otherwise;
`timeline(conn, order_id)` is `list_production_events` with that type on
each event (`TimelineEvent`). `search_orders(conn, *, status, customer,
delivery_from, delivery_to, q, delivered_since)` parses the list's raw query
parameters (blank = absent; `status` comma-separated, each in
`PRODUCTION_STATUSES`; the dates `YYYY-MM-DD`), defaults `delivered_since` to
today in Colombia, turns it into 00:00 Colombia time as naive UTC
(`bogota_day_start`) and calls `search_production_orders`. An unknown status
or an invalid date raises `InvalidFilterError` with the Spanish message
(`MSG_INVALID_STATUS_FILTER`, `MSG_INVALID_DATE_FILTER`).
`order_delivery(conn, order_id, production_status)` is the one home of the
delivery block both the production and the orders API answer: `None` unless
`delivered`, then a `DeliveryInfo` from the active signed delivery, or
`legacy=True` with every other field `None` when it was delivered without
one. `PRODUCTION_STATUS_LABELS` (moved here from `routes.py`) holds the
Spanish label of each status: the orders export writes it.

**Signed delivery**: `deliver_order(conn, order_id, user_id, *,
expected_status, received_by_name, received_by_document, signature_key)`
moves a `ready` order to `delivered` through `_move_order` and then inserts
its `order_deliveries` row (`insert_delivery`) on the same `conn`, so both
land in one transaction. `expected_status` must be `ready`: otherwise, or
when the order moved, it raises `ValueError` (`MSG_ALREADY_DELIVERED` /
`MSG_STATUS_CHANGED`); a second active row raises `UniqueViolation`. The
signature PNG is stored before it by `app/shared/uploads.py::save_signature_file`
(multipart file, at most 200 KB, an 8-bit non-interlaced PNG up to 2000×2000
decoded with the stdlib to refuse a blank one: every pixel transparent or the
same colour; `UploadError` with a Spanish message otherwise).
`revert_order` from `delivered` voids the active delivery
(`void_active_delivery`, `voided_by` = the user) and keeps the file;
`advance_order` is unchanged; it no longer reaches `delivered` from any
screen, since the Jinja board that delivered unsigned is retired and the API's
`/events` answers `signature_required` for an advance from `ready`. `has_delivery(conn, order_id)` (any row, active or voided) is
what `app/orders/service.py` calls before deleting an order: `delete_order` and
`replace_order` refuse such an order by raising `OrderDeliveredError`
with `MSG_DELIVERED_WITH_SIGNATURE` («Este pedido ya se entregó con firma; no
se puede eliminar.»).

### `app/pricing/repository.py` (Phase 2)

Suggested rates per plate type (`plate_type_prices`) — see
[`DATABASE.md`](DATABASE.md) for the namespace warning
(`plate_type`, 7 values, never `inventory_categories.category`, 3
values).

| Function | What it does |
|---|---|
| `current_prices(conn) -> dict[str, Decimal]` | `{plate_type: unit_price}` only for the types that ALREADY have a row — a type with no configured rate simply does not appear (never a `0`). Consumed by `app/orders/service.py` (snapshot on insert) and `app/orders/repository/plates.py` (re-snapshot on edit). |
| `price_list(conn) -> list[PriceRow]` | One row for each `normalize.PLATE_TYPES`, in that order — a type with no rate appears anyway, with `unit_price=None` ("sin tarifa", no rate). Consumed by `/api/plate-type-prices` (`app/pricing/service.py`). |
| `set_price(conn, plate_type, unit_price, updated_by)` | Validates `plate_type` against `normalize.PLATE_TYPES` in Python (message in Spanish before reaching the real FK of Phase 1b) and does `INSERT ... ON CONFLICT (plate_type) DO UPDATE` — it works the same whether the row exists or not, because the table starts empty on purpose. |

### `app/cash_summary/service.py` (Phase 5b)

The cash summary domain's business logic — it has its own rules beyond CRUD
(grouping, exclusions, "never turn a missing price into 0"), enough to
justify its own module, per the plan. It follows the same connection
contract as the repositories (receives an open `conn`, never commits). It
holds no SQL: its two queries live in the orders domain
(`app/orders/repository/plates.py`: `cash_summary_buckets` and
`unpriced_plates`) and are reached through the thin wrappers of the same
names in `app/orders/service.py`. The JSON API (`app/cash_summary/api.py`,
`/api/cash-summary`, see [`WEB.md`](WEB.md)) uses the helpers below; the
Next.js `/cash-summary` screen reads that API (the Jinja `/cuadre` is gone).

| Function | What it does |
|---|---|
| `build_cash_summary(conn, *, desde, hasta) -> CashSummary` | Aggregates `plates JOIN production_orders` in `[desde, hasta]` (both inclusive), always grouped by `order_date` and then by `payment_method` (`COALESCE(..., 'SIN FORMA DE PAGO')` — almost every historical order has this as `NULL`; without the explicit bucket a `GROUP BY` would hide them). Excludes `is_voided`/`is_plate_annulled` from every total. A plate with `unit_price IS NULL` is **never** counted as `0` — Postgres `SUM()` already skips it in the total, and in addition it is returned in full (order + plate type) in `CashSummary.missing_price`, so that it shows up as an explicit warning, never as silently lost money. |
| `parse_date_range(raw_from, raw_to) -> tuple[date, date]` | The API's `from`/`to` query params: a blank or missing one is today in Bogota; anything but exactly `YYYY-MM-DD` that `date.fromisoformat` accepts, or `from` after `to`, raises `InvalidDateRangeError` (a `ValueError`) with its Spanish message. |
| `totals_by_payment_method(summary) -> list[tuple[str, Decimal]]` | The total of each payment method over every day of the summary (`SIN FORMA DE PAGO` included), ordered by name. |
| `missing_price_orders(summary) -> list[tuple[int, str]]` | The distinct `(order_id, order_number)` behind `missing_price`, in first-appearance order. |
| `render_cash_summary_pdf(summary, *, desde, hasta) -> bytes` | The same `reportlab` (`SimpleDocTemplate`/`Table`/`TableStyle`, `letter` size) already used by `tests/pdf_fixtures.py` for the synthetic test PDFs — a simple totals table, no logos or charts, so that PTO.V can print it and take it to the admin. |

Money (`Decimal`) from end to end, never mixed with `float` — see
[`DATABASE.md`](DATABASE.md) for the `NUMERIC` columns involved.

### `timezones.py` (Colombian time, `app/shared/timezones.py`)

The containers and PostgreSQL run in UTC and the columns are `TIMESTAMP` without
time zone, so **every stored timestamp is UTC**. It is stored in UTC and
converted only when displayed: `to_bogota` (PDF) and `format_bogota`. `utc_now()` gives the time as it is stored.
Business dates (`order_date` and other `DATE` columns) are not converted.

### `tokens.py` (JWT access tokens, `app/shared/tokens.py`)

Pure, no Flask or database. `issue_access_token(user_id, username, perms, now)`
signs an HS256 JWT with the claims `sub` (the user id as a string),
`username`, `perms` (sorted, deduplicated), `iat` and `exp` (integer Unix
seconds, `exp = iat + 5 minutes`). `decode_access_token(token, now)` returns
the frozen `AccessClaims` dataclass; it accepts only HS256, requires all five
claims and checks expiry against `now` (`now >= exp` is expired), not the wall
clock. Errors are typed: `ExpiredTokenError` and `InvalidTokenError` (bad
signature, malformed, wrong algorithm, missing or ill-typed claim), both
`TokenError`; no `jwt.*` exception escapes. `now` is naive UTC like
`utc_now()`. The key is `JWT_SECRET`, read on every call (`RuntimeError` when
missing, never `SECRET_KEY`). `ACCESS_TOKEN_LIFETIME` and
`REFRESH_TOKEN_LIFETIME` are defined only here. **No route uses it yet.**

### `email.py` (sending email, `app/shared/email.py`)

Pure, no Flask or database, standard library only. Callers depend on the
`EmailSender` Protocol (`send(to, subject, text, html=None)`) and get one from
`get_email_sender()`, which always returns an `SmtpEmailSender` and never
raises. `SmtpEmailSender` builds an `EmailMessage` (`From` = `MAIL_FROM`, a
plain-text body and, when `html` is given, an HTML alternative) and sends it
with `smtplib`: port 465 connects with `SMTP_SSL` (implicit TLS), any other
port with `SMTP` plus `starttls()`, then `login` and `send_message`, closing
the connection in a `with` block. The timeout is `SMTP_TIMEOUT_SECONDS` (10).
The settings (`SMTP_HOST`, `SMTP_PORT` (default 587), `SMTP_USERNAME`,
`SMTP_PASSWORD`, `MAIL_FROM`) are read from the environment on every send,
never at import or startup: a missing or blank one, or a `SMTP_PORT` that is
not a positive integer, raises `EmailError` naming the variable before any
connection. `EmailError` is the only exception callers see: SMTP errors,
`OSError` (sockets, TLS, timeouts) and a malformed address or header are wrapped in it.
A send logs one INFO record with the subject; a failure logs `host:port` and
the exception class. The recipient, a customer's address, is never logged. The password and the bodies
(they will carry invitation and reset tokens) never reach a log or an error
message. `FakeEmailSender` records each message as a frozen `SentEmail` in
`sent` and never touches the network; the autouse `fake_email_sender` fixture
in `tests/conftest.py` makes `get_email_sender()` return one in every test,
and conftest also clears the five SMTP variables. `send_in_background(to, subject, text)` sends on a thread
and logs a failure; tests run it inline. The portal invitations and password
resets (`app/auth/account_links.py`) send email.

### `app/siigo/` (Siigo client)

The connection to Siigo Nube, INGSE's accounting system. It imports no
package but `shared` (`tests/test_import_boundaries.py`). `orders` reads
`transfers_enabled()`, but **nothing calls the client yet**: the tasks that
will are in
[`SIIGO_INTEGRATION.md`](SIIGO_INTEGRATION.md) §11, and the client's rules in
its §4.2.

- `client.py` — the REST client, standard library only: `create_journal`,
  `create_voucher`, `create_invoice`, `create_customer`, `find_journal`,
  `find_customer`, `get_product` and `get_document_types`. It keeps one token
  per process. Callers handle `SiigoNotConfigured`, `SiigoError` (Siigo
  refused the request) and `SiigoUnavailable` (outage or timeout: a write may
  have reached Siigo), all `SiigoFailure`.
- `config.py` — the ids of Siigo's documents, accounts, warehouses, products,
  payments and sellers, and the flags `transfers_enabled()` and
  `billing_enabled()`, off by default.
- `smoke.py` — `python -m app.siigo.smoke`, a manual read-only check of the
  credentials and the transfer document type.

There is no sandbox: every write goes to the company books. In tests the
autouse `siigo_offline` fixture (`tests/conftest.py`) clears the variables and
the token, and fails any test that reaches `client._request` unpatched.

### `app/declarations/pdf.py` (sworn declaration as PDF)

Pure function (no Flask or DB) that generates, with `reportlab`, the sworn
declaration as the customer submitted it, so that —when any reason is
PÉRDIDA— staff hand it over and the customer takes it to be authenticated at a
notary office. The download route calls it; this module does not touch the database.

| Function | What it does |
|---|---|
| `build_declaration_pdf(*, declaration, cards, signature_png, issued_at) -> bytes` | Letter-size PDF: INGSE header, number and date, capacity in which the person acts (PROPIETARIO / POSEEDOR / GESTOR), declarant data (from `submitted_data["declarant"]`), one block per ownership card (with each one's owner if GESTOR), the legal texts, section 7 «Autorización de tratamiento de datos personales» (text from `app/declarations/service.py`, acceptance date and `[X] SÍ / [ ] NO` according to `accepts_marketing`; **only** if `accepted_data_policy_at` is not NULL), the declarant's signature (section 8, or «7. FIRMA» with no recorded authorization: earlier declarations are printed the same as before) with their name and document, and a blank box for the notarial authentication. Footer "Declaración N° X — página i de n" on every page; the signature block is not split across pages. If `signature_png` is `None` or cannot be read, the image is omitted and the space is left for signing by hand. |

Notes: all user text is escaped (reportlab's `Paragraph`
interprets markup) and reduced to characters the standard fonts can
print. The legal texts are a copy of the public form's
`frontend/src/features/declarations/legal-text.json` (same numbering, because clause
4(b) cites "la sección 3"); `tests/core/test_declaration_pdf.py` fails if
either one is modified without the other. The output is deterministic
(`invariant=True`).
