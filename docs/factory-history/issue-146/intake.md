DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written. The dependency #145 (the orders read API, PR #249) is merged, so the `GET /api/orders/{id}` shape this endpoint returns already exists.
- The work moves the whole `POST /ingest` save flow into one `create_order` service function. The Jinja route and the new `POST /api/orders` both call it.
- Risk is high: this is the point-of-sale write path (orders, plates, prices, customers, declarations), and the Jinja form must keep working exactly as it does today.
- One rule is spelled out below: refusing to replace a delivered order becomes a `409`. Siigo numbering, update and delete stay out.

## Scope
Build what the issue asks for:
- **One service function** in the orders service, `create_order(conn, draft, *, created_by, declaration_id=None, confirm_order_duplicate=False, confirm_duplicate=False, replace=False)`. It returns the new order's id and number and the save summary. It holds today's whole `ingest_post` flow, with the same checks in the same order:
  - declaration check: it must exist, be approved and not yet be attended, and its plates are exempt from the duplicate check;
  - the customer document rule;
  - header and line rules for every line type: `placa`, `rango`, `reposicion`, `anulada_orden`, `muestra`, with city, reason, vehicle brand and unit price per line;
  - payment method required, and "at least one plate";
  - the order-number collision check before the plate duplicate check;
  - `resolve_or_create_customer`, then `process_rows` or `replace_order`.

  Everything runs in one transaction.
- **Declaration link by id.** The declaration is linked to the id of the order this call created. Today `_mark_declaration_attended` looks the number up again and takes the newest order. If someone else attended the declaration meanwhile, the whole save still rolls back.
- **Jinja `POST /ingest`** becomes a thin caller. It renders the same notices, keeps the form filled in after an interruption, and keeps the same buttons (confirm, *Reemplazar*).
- **`POST /api/orders`** (permission `orders.capture`, `X-Requested-With` required like every `/api` write):
  - The body has the header (every point-of-sale field), the customer fields, the lines, an optional `declaration_id` and the three flags.
  - Responses:
    - `201` with the order in the `GET /api/orders/{id}` shape.
    - `400` with `fields` for field errors, using a line index for line errors.
    - `409 order_number_exists` with the existing orders (id, number, date, customer).
    - `409 duplicate_plates` with the orders that hold each plate.
    - `409` for a declaration that is already attended or not approved.
    - `409` when *Reemplazar* is refused because the order was already delivered (`OrderDeliveredError`).
    - `401` and `403` as usual.
  - Errors use the standard `{"error": {"code", "message"}}` envelope.
- **Copy and logs.** Messages use tú, not voseo, for example "Agrega al menos una placa." and "Elige una forma de pago.". The Jinja form shows the reworded messages too. The log lines stay as they are today (`order created/replaced: user=... order_number=... plates=...`).
- **Contract and client.** Regenerate `openapi.json` and the front-end client.
- **Tests:**
  - every `tests/web/test_ingest.py` case named in acceptance criterion 1, ported to the API;
  - a parity test: the same input through `POST /ingest` and `POST /api/orders` gives identical database rows;
  - the declaration links to the created order's id even when another order already has that number;
  - `401`, `403` and the missing-header `403`.

Left out: Siigo number assignment (phase 8), update and delete (next task), any Next.js screen, and the `/ingest/pdf` draft upload (`POST /api/order-drafts` is a separate task).

## Why
The rules all live in `ingest_post` and its helpers in `app/orders/routes/ingest.py`: `_check_declaration`, `_rows_from_form`, `_blocking_duplicates` and `_mark_declaration_attended`. `app/orders/service.py` already provides `process_rows`, `replace_order` and `find_duplicate_plate_numbers`, so moving them into one service function is one PR that a reviewer can follow. Job 052 (#145, merged) added the orders read API, including the detail shape the `201` returns. Risk is high because this is the money and data write path. The parity test and the ported Jinja tests keep the existing form from changing behaviour without anyone noticing.
