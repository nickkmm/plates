DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted as written: the customers API it depends on (#130) is merged, and the shell, data table, side panel, toasts, Playwright and Storybook pieces it builds on already exist.
- One pull request: the Next `/customers` screen (table, filters, side panel, inline edit, ownership cards), the nginx route switch, the nav flip, and deleting the Jinja pages.
- Deleting the Flask routes also means fixing the links other Jinja pages and `app/web/navigation.py` make to `customers.customers` and `customers.customer_detail`.
- No old Spanish URL exists for this screen (it has always been `/customers`), so the only redirect needed is `/customers/<id>` to `/customers?customer=<id>`.

## Scope
Build the scope in the issue, with these clarifications:
- **Screen**: `/customers` in Next, for users with `customers.manage`. A table of name, type, document, phone and municipality. Search (`q`) and type filter live in the URL and go to `GET /api/customers`. Clicking a row opens a side panel set by `?customer=<id>`, and the panel is restored on reload.
- **Panel**: shows every field the API returns, with the API's type-dependent fields. Inline edit uses RHF + Zod and `PATCH /api/customers/<id>`, sending only changed fields. Field errors from the 400 `FieldErrorResponse` appear under their field, a 409 appears under the name, and a success toast is shown. The ownership cards list comes from `/api/customers/<id>/ownership-cards`. A 404 id shows a "not found" state in the panel, not a crash. It also needs empty, loading (skeleton) and error states, `loading.tsx` and `error.tsx`.
- **Parity**: everything in today's `customers.html`, `customer_detail.html` and `app/customers/routes.py` is kept or its removal is recorded in the PR. For example, today's search matches only the name, and the API also matches the document number.
- **Switch**: add `deploy/nginx/routes/customers.conf` (`= /customers` and `/customers/` to `$front`, following the routes README; `/customers/<id>` is redirected to `/customers?customer=<id>`, either in nginx or in Next). Flip the nav entry in `frontend/src/features/shell/nav.ts` to a Next link. Delete `customers.html`, `customer_detail.html`, the HTML routes in `app/customers/routes.py` and `tests/web/test_customers.py` and `tests/web/test_customer_save_validation.py`. Every remaining `url_for('customers.…')` (`app/web/navigation.py`, `declaration_detail.html`, `ingest.html`) must point to the plain `/customers` URL so no page breaks.
- **Tests and docs**: the two Playwright acceptance flows, component tests, Storybook stories for new components, axe in light and dark mode, the "Review checklist" and "improvements" sections in the PR body, and the pilot-report doc updates in `docs/FRONTEND.md` / `docs/WEB.md`.
- **Left out**: portal access for customers (phase 7), creating or deleting customers (neither exists today), and any change to the customers API contract unless the screen truly needs one.

## Why
The request is detailed and fits the migration plan. `app/customers/api.py` already offers search, detail, PATCH (400/404/409) and ownership cards under the same permission, and `deploy/nginx/routes/README.md` even shows the `customers.conf` pattern to follow. It is one domain screen plus its switch. Risk is medium, not low: it deletes live Flask routes, changes production routing and edits customer data, though all of it goes through an API that already enforces the rules.
