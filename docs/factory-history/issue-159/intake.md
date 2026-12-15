DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted: a JSON API for the staff declarations review (list, detail, approve/reject/notarized), the data layer for the coming Next.js screen.
- The rules already exist (`approve_declaration` / `reject_declaration` in `app/declarations/service.py`, the notarized flow in `routes.py`), so this is mostly exposing them. The detail's flag explanations have to move out of `routes.py` so the API and the Jinja page share them.
- Two gaps filled from the code: approval needs the "reassign card" choice the Jinja form sends, and the list filter follows today's stage tabs, not the raw status.
- Risk is high because approval creates and reassigns customers and ownership cards, and the endpoints handle identity documents behind `declarations.review`.

## Scope
Build, in `app/declarations/`, behind `@permission_required("declarations.review")` (production staff get 403, as today):

- **`GET /api/declarations`**: `{"items": [...], "counts": {...}}`. Filters as query parameters, matching today's `/declaraciones` screen. `stage` takes the tab values (`to_review`, `awaiting_notarization`, `ready`, `attended`, `rejected`, `all`) and defaults to the work queue, as `STAGE_FILTERS` does. Also `reason` (loss/deterioration) and `q`. `counts` gives the number of declarations per stage, for the tab badges. Each item has: id, the derived stage, declarant (name, document), acting as (gestor or not), created at, the card summary (cards count, plate total, the first plates, reasons, which cards are flagged, whether it has a PÉRDIDA card), and the attending production order (id, number, production status) when there is one.
- **`GET /api/declarations/{id}`**: everything `declaration_detail.html` shows. That covers the declarant and gestor, the stage and status, the review note, reviewer and date, and each card: reason, plate, quantity, owner, the linked customer and ownership card, flags, whether "plates lost" was declared, and whether it can be reassigned. While the declaration is pending, each card also carries its per-flag explanations (title + lines, today's `_flag_details`). Photo and file URLs point at the existing `/api/declarations/.../files|cards/.../photos|pdf|photos.zip` endpoints, and only for files that exist. It also returns the notarization state (needed, received, by whom and when) and the attending order. 404 for an unknown id.
- **`PATCH /api/declarations/{id}`**, needs `X-Requested-With`, takes exactly one of:
  - `{"status": "approved", "note"?: str, "reassign_card_ids"?: [int]}`, which calls `approve_declaration`. Without the reassign ids, a card on another owner can't be approved, the same as the Jinja form's `reassign_<id>` checkboxes.
  - `{"status": "rejected", "note": str}`, which calls `reject_declaration`. A blank note is a 400.
  - `{"notarized": true|false}`, with the rules of today's `_set_notarized`: the declaration must be approved and have a PÉRDIDA card; the undo is refused once an order attended it; marking an already-marked declaration again keeps the first stamp.
  - It answers 200 with the updated detail. A refused transition is a 409 with the service's Spanish message: not pending, card owned by someone else without reassignment, type conflicts, not eligible for notarization. An unknown id is a 404, and a malformed body (both kinds of change or neither, unknown status) is a 400. The reviewer comes from the access token, and every action is logged as the Jinja routes log it.
- Share, don't duplicate. The flag-explanation and list-summary logic moves out of `routes.py` so the Jinja pages and the API use the same code, and the Jinja pages keep working unchanged. A domain still reaches other domains only through their modules, as `routes.py` does today.
- Regenerate `openapi.json` and the frontend client, and update `docs/WEB.md` (API section). Add API tests in `tests/api/` that port the approve, reject, reassign, notarized, undo and invalid-transition (409) cases of `tests/web/test_declarations.py`, plus 400/401/403/404 and the missing-header 403.

Left out: the Next.js declarations screen, the public form API (out of scope per the issue), and removing the Jinja `/declaraciones` pages.

## Why
The business rules are settled and already in code: `approve_declaration` / `reject_declaration` in `app/declarations/service.py` raise `ValueError` with staff-facing messages that map directly to 409, and `routes.py` holds the notarized rules and the stage tabs. `app/declarations/api.py` already has the `APIBlueprint` and the file endpoints the detail links to, so this fits one PR. I read "status filter" as today's stage tabs and added `reassign_card_ids`, because approval can't reach parity with the Jinja form without them.

## Questions
