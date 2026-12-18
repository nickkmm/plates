DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as asked: one screen, `/orders/duplicates`, replaces the old `/review` page.
- The plates API it needs (list, edit, mark, delete) is already in the code, so no new business rules, API changes or migrations are expected.
- The issue leaves a few cases open (several matches, no match, voided plates). The existing API answers them, and the scope below says how to show them.
- Risk is medium: the screen can permanently delete plates and change inventory, and the old page is removed in the same pull request.

## Scope
**The screen**
- `/orders/duplicates`, for users with `duplicates.review`. Others see the usual no-permission screen.
- The flagged plates are listed on the left. On the right, the selected plate sits beside the existing one, with differences in type, quantity, city, order, date and customer highlighted, not by color alone. The selection is kept in the URL.
- A flagged plate can match several plates or none. Every match must be reachable, and with none the screen says so and still allows all three actions.
- Plates that are flagged and voided stay in the list, marked as voided, as today.

**Actions**
- *Editar*, inline in the right pane: type, plate number, quantity and voided, the same fields as today. API errors appear under their field. Saving also takes the plate out of the queue, as today.
- *No es duplicado*: clears the flag, shows a toast with Undo, and opens the next plate. Undo puts the plate back in the queue and selects it.
- *Eliminar*: asks for confirmation first and has no Undo. Deleting may also clear the flag of the one remaining match, so the list must refresh from the server.
- After any action the next plate opens. After the last one, the empty state "Sin posibles duplicados" appears.
- Up/down move through the list, and the three actions have visible shortcuts. Shortcuts do nothing while someone is typing or a dialog is open.
- A plate someone else already deleted, a network failure, a missing permission and an expired session each get a clear message.

**Switching over**
- nginx sends `/orders/duplicates` to Next and permanently redirects `/review` to it.
- Every link to the old page points to the new one: both the Next and Jinja menus, the pending item on *Inicio*, and the link shown after saving on the point of sale page.
- `review.html`, its routes and its web tests are removed, with the new tests covering the same behaviour. The shared service functions and the API stay. Docs are updated.
- The issue's front-end rules, review checklist and acceptance criteria all apply.

**Left out**
- Automatic duplicate rules, as the issue says.
- Changes to when a plate is flagged, to prices or inventory rules, or to who may review.
- The orders list, the point of sale switch and the declarations screen. The orders list (#153) is being built separately and edits some of the same menu, nginx and docs files, so this work should leave its `/orders` routing alone.

## Why
The request is clear and fits the migration plan. `app/orders/plates_api.py` already offers the list with its matches, the edit, the flag change in both directions (which makes Undo possible) and the delete, all behind `duplicates.review`. The old page is small (`review.html` and four routes in `app/orders/routes/review.py`), so replacing and removing it fits in one pull request.
