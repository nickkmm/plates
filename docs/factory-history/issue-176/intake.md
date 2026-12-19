DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: the customer-portal API for sent pedidos (list with status and plate filters, detail), the state customers see, and editing and resending a returned pedido.
- #175 is merged. The repository it added already supports most of this (`list_sent_pedidos`, `get_pedido`, line writes allowed on open and returned pedidos, `submit_pedido`, `return_pedido`). This PR mostly adds service functions, schemas and routes.
- Rated high risk because these endpoints expose and change one customer's data to the outside world. Every query must be scoped to the customer id in the token, and tests must prove it.
- No UI and no staff side in this PR.

## Scope
Build under `/api/portal`. Every route uses `@portal_required`, and the customer id comes only from the access token:

- **`GET /api/portal/pedidos`**: `{"items": [...]}` with every pedido of the token's customer that is not open (submitted, returned, attended), sent by any of the customer's users, newest first. Optional filters:
  - `status`: one of the customer-facing states. A bad value answers 400 with a Spanish message.
  - `plate`: matches a plate in any line of the pedido, including the first and last plate of a range, after the usual plate normalization.
- **`GET /api/portal/pedidos/{id}`**: the header (number, payment method, submitted/returned dates, `return_note` when returned), the derived state, and the lines.
- **Customer-facing state**, derived only through the `orders`/`production` services, never by querying their tables from `app/portal`:
  - *Por revisar*: submitted, no order linked.
  - *Devuelto para corregir*: returned, with `return_note`.
  - Once an order is linked, the production status maps to *Recibido · pedido <n.º>*, *En producción*, *Listo* and *Entregado*. *Entregado* carries only `received_by_name` and `delivered_at` from the active delivery. Never expose the document number, the signature or any other delivery field.
  - The state carries a stable English code plus the Spanish label. A linked order that is later deleted makes the pedido *Por revisar* again, as `pedido_state` already does.
- **Returned pedidos only**:
  - `PATCH /api/portal/pedidos/{id}` sets the payment method.
  - `POST /api/portal/pedidos/{id}/lines`, `PATCH` and `DELETE /api/portal/pedidos/{id}/lines/{line_id}`: same validation as the open pedido's lines (`clean_line`), the same line limit (429), and the same duplicate warnings.
  - `POST /api/portal/pedidos/{id}/submit` moves it back to submitted with the same number. It refuses an empty pedido.
  - Any user of the customer may do these, as the issue says.
  - On a pedido that is not returned (submitted or attended), these answer 409 with a Spanish message.
  - These endpoints never touch the user's open pedido, and the open-pedido endpoints never touch a returned one.
- **Errors**:
  - A pedido or line of another customer, an open pedido, or an id that doesn't exist answers the same 404.
  - Writes require `X-Requested-With`.
  - Responses are `Cache-Control: no-store`.
- **Housekeeping**: regenerate `openapi.json` and the frontend client. Update `docs/CUSTOMER_PORTAL.md` and `docs/WEB.md` ("Portal endpoints").
- **Tests**:
  - State mapping for every production status.
  - A delivered order exposes the receiver and date and no signature data.
  - Plate search, including a range.
  - Returned edit and resubmit keep the number.
  - Editing a submitted pedido answers 409.
  - 401 without a token, and 403 for a staff token.
  - Cross-customer 404 on every endpoint.

Left out:
- The staff side (`/api/customer-pedidos`, returning a pedido, *Crear pedido*). That is the next task.
- Invoices in the portal.
- Any front-end screen.

## Why
The issue matches `docs/CUSTOMER_PORTAL.md` ("History and tracking", "API (sketch)", "Security"), and its dependency #175 has landed. `app/portal/repository.py` already has the customer-scoped reads and returned-pedido writes, and `app/production/service.py` already gives `order_delivery` and the production statuses, so this fits one PR. The risk is high because the endpoints face customers directly and each one must stay inside its own customer's data.

## Questions
