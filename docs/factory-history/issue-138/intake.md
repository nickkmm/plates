DECISION: ACCEPT
RISK: medium
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: a JSON API for the production board in `app/production/` (list, detail, advance/undo events).
- The rules already exist: `app/production/service.py` (transitions, stale-status check) and `_move` / `_may_advance` / `_may_undo` in `app/production/routes.py` (who may make each step).
- No schema change: `production_order_events` and the list query with `status_changed_at` and `declaration_ids` are already in `app/production/repository.py`.
- Rated medium risk with a security surface: it changes order state and enforces per-step permissions.
- The dependency #137 (roles screen) has been merged on `main`.

## Scope
Build three endpoints under `/api/production-orders` with an `APIBlueprint` and Pydantic models, following the API conventions in the issue and the existing `app/*/api.py` domains:

- **`GET /api/production-orders`** (`production.view`) returns `{"items": [...]}`. Filters:
  - `status`: one or several of `pending`, `in_progress`, `ready`, `delivered`. Unknown values give `400`.
  - `customer`
  - `delivery_from` / `delivery_to`
  - `q`: order number or plate, matched like the board does today (plate cleaned like `clean_plate`).
  
  Delivered orders are limited to those delivered today (Colombia time) unless `delivered_since` widens the window. Fully voided orders stay excluded, and the sort order stays the same as on today's board. Each item has: id, order number, customer, plates (number and type), delivery date, whether it has a declaration, status, and status-changed-at.
- **`GET /api/production-orders/{id}`** (`production.view`) returns:
  - the header
  - the plates
  - the events timeline: type (advance or undo), from status, to status, username, time
  - the ids of the linked declarations
  
  An unknown order gives `404`.
- **`POST /api/production-orders/{id}/events`** (`production.manage` or `production.deliver`, plus `X-Requested-With`) takes `{"type": "advance"|"undo", "expected_status": "..."}` and keeps today's rules:
  - `production.manage` may make every step.
  - `production.deliver` may only make `ready -> delivered` and undo it. Any other step gives `403`.
  - A stale or impossible `expected_status` gives `409` with code `status_changed`, the current status and a Spanish message.
  - An unknown order gives `404`. An invalid body gives `400`.
  - Success returns the updated order (`200`) and writes the same log line as today.
- Regenerate `openapi.json` and the frontend client. Add API tests in `tests/api/` covering the acceptance criteria.

Left out, as the issue says:
- the delivery signature rule
- the board screen

The existing Jinja `/produccion` routes stay as they are.

## Why
`advance_order` / `revert_order` in `app/production/service.py` already hold the transition and concurrency rules, and `list_production_orders` / `list_production_events` in `app/production/repository.py` already return almost every field the issue asks for. So the work is a thin API layer with new filters plus tests, which fits in one PR. The permission rules to reproduce are already written in `_may_advance` / `_may_undo` in `app/production/routes.py`, so no business decision is open. The risk is medium rather than low because these endpoints change order state and enforce role-based step permissions.

## Questions
