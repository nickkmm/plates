DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted: the Next.js `/declarations` review inbox (tabs with counts, list and detail, zoomable photos, approve with `A`, reject with `R`, auto-advance, notarized toggle with Undo), the nginx switch, and removal of the staff Jinja pages.
- The dependency #159 is merged (PR #251): `GET /api/declarations`, `GET /api/declarations/{id}` and `PATCH /api/declarations/{id}` exist, next to the file endpoints from #139, so this is a screen move like `/production`.
- One change from the issue: *Crear pedido* links to today's point of sale, `/ingest?declaration_id=<id>`. `/orders/new` does not exist yet. The later point-of-sale prefill task adds the `/ingest` → `/orders/new` redirect that keeps `declaration_id`.
- Deleting `app/declarations/routes.py` breaks other code that points at its endpoints (`app/web/navigation.py`, `ingest.html`), so updating that code is part of this job.
- High risk: approval creates and reassigns customers and ownership cards, the screen shows identity documents, and the job moves a live route and deletes Flask routes.

## Scope
Build what the issue describes, following the `/production` screen move:

- **Route** `/declarations` (`loading.tsx`, `error.tsx`), gated by `declarations.review`. Users with only `production` access never see it, and the API still answers them with 403.
- **List (left):** stage tabs from the API's `stage` values (*Por revisar*, *Falta autenticación*, *Lista para pedido*, *Atendidas*, *Rechazadas*, *Todas*), each with the API's count. The reason filter (*Pérdida* / *Deterioro*) and the search keep parity with today's `declarations.html`. The tab, filters, search and the open declaration (`?declaration=<id>`) live in the URL (`nuqs`). The list refetches on window focus and every 30 seconds. Rows show what today's list shows: declarant, acting as gestor, date, plates through `<Plate>`, reasons, flagged cards, and the attending order.
- **Sidebar count:** the *Declaraciones* nav entry shows the *Por revisar* count.
- **Detail (right):** everything `declaration_detail.html` shows today. That covers the declarant and gestor, the stage badge, the review note, reviewer and date, and each card with its owner, linked customer, flags and per-flag explanations. Customer names link to `/customers?customer=<id>` only for users who may open customers. The signature, the cédula and card photos come from the files API, and each photo opens a zoom viewer that works with the keyboard. The detail also has the PDF link (approved only) and the ZIP link.
- **Approve and reject:** *Aprobar* (`A`) can carry an optional note and the per-card "reassign" choice for a card that belongs to another owner (`reassign_card_ids`, as the Jinja form's checkboxes do). *Rechazar* (`R`) asks for the reason, which is required. Shortcuts never fire while typing in a field. After a decision, the next pending declaration opens. A `409` shows the API's Spanish message and refetches.
- **Notarization:** for an approved declaration with a PÉRDIDA card, a *Notarizada* toggle sends `PATCH {"notarized": true}`, and a success toast offers Undo (`false`). The API's `409` (for example, undoing after the declaration was attended) shows as a message.
- **Order links:**
  - An approved declaration with no attending order and no pending notarization shows *Crear pedido* → `/ingest?declaration_id=<id>` as a full page load. While notarization is pending, a note takes the place of the button, as today.
  - An attended declaration links to its order at the order page that exists on `main` when this is built (`/records/<id>` today).
- **Switch and retire:**
  - Add `deploy/nginx/routes/declarations.conf`: exactly `/declarations` goes to `$front`. `/declaraciones` answers a 301 to `/declarations`, and `/declaraciones/<id>` a 301 to `/declarations?declaration=<id>`. Update the routes `README.md`.
  - Flip the `nav.ts` entry to a Next link at `/declarations` and keep `LANDING_ORDER` and `app/web/navigation.py` in step.
  - Point the two `ingest.html` links at `/declarations?declaration=<id>`.
  - Delete `declarations.html`, `declaration_detail.html`, `app/declarations/routes.py`, its blueprint registration and the `tests/web/` tests for those pages. Move any helper the API or other code still imports into `service.py`.
  - The public form (`/declaracion`, `declaration.html`, `declaration_received.html`, `declaration_unavailable.html`) and its tests stay untouched.
- **Tests and docs:**
  - Vitest for the list, the detail and the shortcuts, including the 30-second refetch.
  - Storybook stories with each component's states.
  - Playwright e2e for acceptance criteria 1 and 2, with an axe scan in light and dark mode.
  - Update `docs/FRONTEND.md`, `docs/WEB.md` and the other docs that describe `/declaraciones`.
  - Regenerate `openapi.json` and the client only if the API changes.

Left out: the Next `/orders/new` point of sale and its declaration prefill (the later pos-screen and pos-prefill tasks), and the public form.

## Why
The data and actions this screen needs are already in the API from #159 (`app/declarations/api.py`: list with stage counts, detail with flag explanations and file URLs, and a PATCH for approve, reject and notarized). The issue's `/orders/new` link has no page behind it yet: the nav still points the point of sale at `/ingest` (`legacy: true` in `frontend/src/features/shell/nav.ts`), and today's detail page uses `ingest.ingest`. So the button keeps that target until the point of sale moves. `app/web/navigation.py` and `ingest.html` call `url_for` on the `declarations.*` endpoints, so they have to change in the same PR as the deletion.

## Questions
