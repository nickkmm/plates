# Production

The **Producción** board (`/production`) is where the production team sees
all the orders created by the point of sale and takes them through to
delivery. The board is the Next.js screen `frontend/src/app/(app)/production`
(see [`FRONTEND.md`](FRONTEND.md), "Production (`/production`)"), which
moves orders through the JSON API `app/production/api.py`; the old URL
`/produccion` answers a 301 to `/production` (`deploy/nginx/nginx.conf`).
The business rules are in `app/production/service.py` (no Flask) and the data
layer in `app/production/repository.py`. An order's detail is the order
panel of the same screen, `/production?order=<order_id>`; the old Flask
detail `/produccion/<order_id>` is gone and nginx answers it with a 301 to
the panel.

## The full flow

1. **Declaration.** The customer fills in the public form `/declaracion`
   (declarant, ownership cards, photos and signature). It starts as *Por revisar* (to review).
2. **Point-of-sale review.** In `/declarations` the point of sale reviews the
   declaration and approves or rejects it. If it has cards reported lost, it
   must also arrive notarized (authenticated by the notary's office).
3. **Order.** With the declaration approved, the point of sale creates the
   order at the point of sale, `/orders/new` («Crear pedido»). The order starts in the state *Por realizar* (to be made) and
   the declaration becomes *Atendida* (handled).
4. **Production.** Production advances the order on the board, with the
   card's button or by dragging the card: *En realización* (in progress) and
   then *Lista para entregar* (ready for delivery). The order's number (or a
   row of the list view) opens the order panel at
   `/production?order=<order_id>`: the order data, the plates, the history,
   the linked declarations (with the photos of the ID card and of the
   ownership cards), the delivery and the same steps as the card.
5. **Delivery.** When the customer picks up the plates, production or the
   point of sale delivers it from the board («Entregar», or a drag to
   *Entregada*), which opens the delivery panel: the recipient's name and
   signature (`POST /api/production-orders/<order_id>/delivery`, stored in
   `order_deliveries`). The signature file is saved through the storage
   module (`app/shared/storage.py`) under its key, kept in
   `order_deliveries.signature_key`. Every delivery is signed.

The production screen **does not show** prices, payment method, payment date,
receipt, the declarant's signature or the notarized PDF.

## States

```mermaid
stateDiagram-v2
    [*] --> pending: the point of sale creates the order
    pending --> in_progress: Empezar realización
    in_progress --> ready: Marcar lista para entregar
    ready --> delivered: Entregar (signed)
    delivered --> ready: Devolver a Lista para entregar (voids the delivery)
    ready --> in_progress: Devolver a En realización
    in_progress --> pending: Devolver a Por realizar
```

| Stored value | Label on screen |
|---|---|
| `pending` | Por realizar |
| `in_progress` | En realización |
| `ready` | Lista para entregar |
| `delivered` | Entregada |

Each change saves a row in `production_order_events` (from, to, user and
time), which the order shows in its **Historial** (history). Orders that have been fully
voided do not appear on the board.

The state is also shown as text in the list and detail of `/declarations`
(handled declarations) and, as four stops with the current one drawn as a
road sign, in the `/orders` list and its
order panel (`/orders?order=<order_id>`, whose «Producción» timeline links to
Production with «Ver en Producción»). A ready order's panel also offers
*Entregar*, which opens the same delivery panel as the board.

## Who can do each step

| Permission | Roles | What it allows |
|---|---|---|
| `production.view` | admin, production, point_of_sale | View the board, the detail and the photos |
| `production.manage` | admin, production | Perform any step, forward or backward |
| `production.deliver` | admin, production, point_of_sale | Mark a ready order as delivered and undo that delivery |

The point of sale only has `production.deliver`: on an order that is *Lista para
entregar* it sees «Entregar», and on an *Entregada* order the card's menu offers
«Devolver a Lista para entregar» (after a confirmation, since it voids the
signed delivery). Any other step returns 403 and changes nothing. The board
mirrors these rules (`mayAdvance` / `mayUndo` in
`frontend/src/features/production/steps.ts`) to hide what a user can't do.

Undoing a delivery (through the API, which the board uses) voids its signed
delivery row, if it has one, and keeps the signature file; the order can then
be delivered again. An order that was ever delivered with a signature (an
active or voided row) can't be deleted from its `/orders` panel (`DELETE /api/orders/{id}`) nor replaced at
the point of sale: both answer «Este pedido ya se entregó con firma; no se puede
eliminar.» and change nothing.

## Stale state

Each step sends the state the person was looking at (`expected_status`).
The change is only made if the order is still in that state; if someone moved
it in the meantime, nothing is saved and the board puts the card back,
shows the message «El estado de la orden cambió mientras tanto. Revisa el
estado actual e inténtalo de nuevo.» (the order's state changed in the
meantime; check the current state and try again) and reloads the orders. This way two people clicking at the same time
never move the order two steps.

The JSON API (`POST /api/production-orders/<order_id>/events`) applies the same
check and answers **409** `status_changed` with the service's message and the
order's `current_status`, so the screen can show the state it really is in.
Advancing a delivered order, undoing a pending one and an unknown
`expected_status` answer the same 409.

## Routes

| Method | Route | Permission | What it does |
|---|---|---|---|
| GET | `/production` | `production.view` | The Next.js board (nginx), with the order panel in `?order=<order_id>`; `/produccion` answers a 301 to it and `/produccion/<order_id>` a 301 to `/production?order=<order_id>` (the old Flask detail and its photo URLs are gone) |
| GET | `/api/production-orders` | `production.view` | JSON list of the board: filters `status` (one or several, comma-separated), `customer`, `customer_id` (the exact `production_orders.customer_id`, a whole number of 1 or more, otherwise **400** `invalid_filter`), `delivery_from` / `delivery_to`, `q` and `delivered_since` (delivered orders only from today in Colombia by default) |
| GET | `/api/production-orders/<order_id>` | `production.view` | JSON detail: header, every plate with its `material`, the history (`advance` / `undo` events), the linked declaration ids and `declarations` (declarant, cards and which photos exist, no file names) and the delivery, without prices |
| POST | `/api/production-orders/<order_id>/events` | `production.manage` or `production.deliver` | JSON step: `{"type": "advance" \| "undo", "expected_status"}`, the step rules of `may_advance` / `may_undo`; 409 `status_changed` on a stale state; 409 `signature_required` for an advance from `ready` |
| POST | `/api/production-orders/<order_id>/delivery` | `production.manage` or `production.deliver` | Signed delivery (multipart): recipient name, optional document, signature PNG and `expected_status` |
| GET | `/api/production-orders/<order_id>/delivery/signature` | `production.view` or `records.view` | The active delivery's signature PNG |
| GET | `/api/declarations/<declaration_id>/files/<kind>` | `production.view` (or `declarations.review`) | ID card photo (`id_front`, `id_back`) of a declaration linked to an order; any other kind, or a declaration without an order, answers 404 `not_found` to production staff |
| GET | `/api/declarations/<declaration_id>/cards/<card_id>/photos/<side>` | `production.view` (or `declarations.review`) | Photo of an ownership card (`front`, `back`, `used_plates`) of a declaration linked to an order; 404 `not_found` for an unlinked one |

The JSON API (`app/production/api.py`) is described in full in
[`WEB.md`](WEB.md), "Production endpoints"; the declaration photo endpoints
(`app/declarations/api.py`, shared with the declarations staff, who also get
the signature, the PDFs and the photos ZIP there) in "Declaration file
endpoints". The API decides who may make each step with `may_advance` /
`may_undo` in `app/production/service.py`; the board mirrors them only to
hide the steps a user can't make.
