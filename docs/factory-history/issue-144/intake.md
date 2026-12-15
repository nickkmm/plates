DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written: the order detail becomes a side panel on the Next `/production` board, and the Flask `/produccion/<id>` page and its two photo routes are deleted.
- The detail endpoint gives only `declaration_ids`, but the panel has to show what the Jinja page shows (declarant, cédula photos, ownership cards and their photos). So this PR also extends `GET /api/production-orders/{id}` with that data.
- `_production_badge.html` stays: the records and declarations pages still use it. The status labels move out of `app/production/routes.py` before that file is deleted.
- Risk is high: it deletes routes, changes production nginx routing and serves declaration files (personal documents) through a permission rule.

## Scope
Build:
- **Panel opened by URL.** Clicking a card, or a row in the list view, opens a side panel on `/production` with `?order=<id>` (nuqs URL state). Reloading the page or sharing the link reopens the same panel. Closing it removes the param. An unknown or forbidden id shows a short error inside the panel. The board, list and wall views keep working behind it.
- **Header and data.** N.º de pedido, status badge, Fecha, Cliente, Fecha de entrega, Referencia del cliente (`client_order_number`), Guía, Observaciones and who will pick the order up (`received_by`). A voided order is marked as voided, as the Jinja page does today.
- **Plates.** Every plate, voided ones included: type, the plate (or range) through `<Plate>`, quantity, city, material, reason, vehicle brand and whether the plate was annulled.
- **Timeline.** The status history from `events`, oldest first, with date and time (Bogotá), user and from → to labels. Undo steps are distinguishable. Empty state: one line.
- **State actions.** The same advance and undo rules and permissions as the card, using the existing hooks and API. *Entregar* on a ready order opens the existing `DeliveryPanel`. Undo of a delivered order uses the existing confirm flow.
- **Declaration block.** One section for each linked declaration, with the same fields as `production_detail.html`: declarant name, document and phone; cédula photos; and for each ownership card its plate, vehicle type, reason (loss is highlighted), plate quantity, transit license, engine and chassis numbers, registered in, brand, and front, back and used-plates photos. Photos are thumbnails with zoom and are loaded from `/api/declarations/{id}/files/{kind}` and `/api/declarations/{id}/cards/{card_id}/photos/{side}`. The PDF link (`/api/declarations/{id}/pdf`) appears only for users with `declarations.review`, and only on approved declarations, because `service.may_download` does not give `production.view` users the PDF. To supply these fields, extend the detail endpoint's response with the linked declarations' summaries: declarant fields, which photos exist, and the cards with their ids and fields. No file paths go in the response. Then regenerate `openapi.json` and the typed client.
- **Entrega block** on delivered orders: received by, document, date, delivered by and the signature image from `/api/production-orders/{id}/delivery/signature`. When `delivery.legacy` is true, it shows *Entregado sin firma (antes de la firma digital)* instead.
- **Routing and removal.**
  - `deploy/nginx/routes/production.conf` answers `/produccion/<id>` with a relative 301 to `/production?order=<id>`.
  - Delete `production_detail.html`, every Flask route in `app/production/routes.py` (the detail and both photo routes) and their `tests/web/` tests. After this, no Flask route under `/produccion` is left.
  - Keep `PRODUCTION_STATUS_LABELS` available to the templates that still render the badge.
  - Links to `/produccion/<id>` in Flask templates keep working through the redirect, or point straight at `/production?order=<id>`.
  - Update `docs/PRODUCTION.md`, `docs/FRONTEND.md`, `docs/WEB.md`, `docs/MIGRATION_PLAN.md`, `deploy/nginx/routes/README.md` and `CLAUDE.md` where they describe the Flask detail.
- **Tests.** API tests for the new declaration data and its permission (`production.view` sees only linked declarations). Component tests and Storybook states. The two Playwright scenarios in the acceptance criteria: a signed delivery versus a legacy delivery, and a production user opening a linked declaration photo. The issue's full review checklist goes in the PR description.

Left out: the orders domain screens and the declarations review screen. No redirect for the old `/produccion/<id>/declarations/...` photo URLs; they were only embedded in the deleted page.

## Why
Everything the panel needs already exists except the declaration data. `ProductionOrderOut` in `app/production/schemas.py` gives `events` and `delivery` (with `legacy` and `has_signature`), and `app/production/api.py` serves the signature PNG. `app/declarations/api.py` already serves the photos to `production.view` users for linked declarations. `DeliveryPanel`, the state hooks and the Playwright setup (`frontend/e2e/production.spec.ts`) are in place since #143. The one gap is that the endpoint lists only `declaration_ids`, which is why this PR extends it. That is within the issue's goal and is one coherent PR.

## Questions
