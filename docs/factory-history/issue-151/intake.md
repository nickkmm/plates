DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as asked: the point of sale at `/orders/new` fills itself from a pedido file or an approved declaration, and then replaces `/ingest`.
- The pieces it needs are on `main`: the Next.js form, the drafts API (`POST /api/order-drafts`), the file drop zone and the declarations screen.
- The drafts API returns its notices as plain text, so placing them next to the right line or field needs a small API change. That is included.
- Risk is high because this retires the screen staff use to register every order, and merging deploys it. The rules for saving an order do not change.

## Scope
**Pedido file**
- *Cargar pedido* on `/orders/new` takes one PDF or Excel file, by drop or by choosing it. Nothing is saved until the person saves the order.
- The draft replaces the form. If the form already has data, the screen asks first, and cancelling keeps what was typed.
- One banner says "Datos cargados del archivo. Revísalos antes de guardar."
- Each notice shows next to the line or field it concerns; those that concern neither go in the banner. The drafts API says which line or field each notice is about, and the notice texts follow the copy rules (real plurals, no em dashes).
- Existing orders with the same number show next to the N.º de pedido.
- An unreadable, wrong or oversized file, or a network failure, shows a clear error and leaves the form untouched.

**Declaration**
- `/orders/new?declaration_id=N` fills the form from the approved declaration, and the banner names the declaration. It also asks before replacing a draft that has data.
- The declaration's plates do not trigger the duplicate warning, early or on save. `declaration_id` is sent on save, so the order attends the declaration.
- The link to the declaration survives a reload with the local draft. It is cleared by a save, by discarding the draft or by loading something else, so a later order never attends it by mistake.
- A declaration that is already attended or not usable shows the reason in the banner, with a link to the attending order when there is one. This applies both when opening and when saving, and a failed save keeps what was typed. An unknown or invalid id shows a clear message.

**Switch and removal**
- nginx sends `/orders/new` to Next.js. `/ingest` redirects permanently to it keeping `declaration_id`, and `/ingest/pdf` redirects to it too.
- Every link to the old screen opens the new one: the Next.js menu, the "Nuevo pedido" command, *Crear pedido* on a declaration, and the menu and after-login landing of the remaining Flask pages.
- `ingest.html`, `ingest_pdf.html`, `app/orders/routes/ingest.py` and their web tests are deleted. Any save, permission or CSRF rule covered only by those tests gets an equivalent test first. Other tests that only use `/ingest` as a sample page move to another one.
- Parity with both old templates is checked and listed in the PR, with the docs updated. The issue's front-end rules, review checklist and acceptance criteria apply as written.

**Left out**
- Customer portal prefill (phase 7).
- The order edit page and the search by file under `/records`, which stay on Flask, along with the helpers they share with `/ingest`.
- Changes to prices, duplicate rules, permissions, the database, or how files are parsed.

## Why
`app/orders/drafts_api.py` already builds both drafts, and `frontend/src/features/orders/` already has the form, but it always sends `declaration_id: null` and is not routed. What remains is connecting them, switching the route and removing the old screen. It is a large pull request, but a prefill that staff cannot reach would be of little use on its own, so it stays in one piece.

Before merging: an `/ingest` tab left open during the deploy loses its unsaved order, so merge outside point-of-sale hours.
