STATUS: READY

# Build: Edit, deliver and delete orders from the /orders panel

## Summary
- The `/orders` panel footer now shows *Editar* (`orders.capture`), *Entregar* (`production.deliver`, ready orders only) and *Eliminar pedido* (`records.delete`). The Flask *Editar pedido* link is gone.
- *Editar* opens an RHF + Zod form over `PUT /api/orders/{id}`: header fields, plate rows (add, remove with confirmation, tariff prefill, *Separar en N placas*), API field errors under their fields, a banner for everything else, and a "¿Descartar los cambios?" prompt on close.
- *Entregar* reuses the production `DeliveryPanel`, one sheet at a time. *Eliminar pedido* asks with the plate count and calls `DELETE /api/orders/{id}`.
- The Flask edit page, its save, `/records/delete`, `record_detail.html` and `_production_badge.html` are removed. `/records/<id>/edit` now 301s to `/orders?order=<id>`.
- Round 1: the first build. PR #271 (draft).

## Design plan (frontend-design)
- Pattern: `/orders` stays **List / Index**. The order is a `SidePanel` slide-over with two modes of one record: read (Detail anatomy) and edit (Form anatomy with grouped sections, one top banner, and primary *Guardar cambios* / *Cancelar* pinned in the footer). References from the spec: v-sheet-1 (form in a sheet, save pinned), sheet-02 (scroll under a fixed header and footer), tsf-advanced-02 and table-3 (line items with per-row remove and a read-only amount), shadcn alert-dialog (Cancel focused first).
- Colour: tokens only. Background and card are `background`/`popover`, rules are `border`, the primary action is `primary` (INGSE yellow), the destructive action is `text-danger` on ghost with `danger-tint` hover, and the "Nueva" badge uses the `info` tone. No new colours.
- Type: the existing scale. Section titles `text-sm font-semibold` (as in read mode), labels from `FormField`, prices `tabular-nums`.
- Layout (448 px panel, full width at 375):
```
Pedido 4127                          [x]
-----------------------------------------
Pedido   [Fecha][N.º de pedido]
         [Solicitado por..............]
         (o) Orden anulada
Pago     [Tipo comprobante][N.º]
         [Forma de pago][Fecha de pago]
Despacho [Guía][Referencia]...
Placas   Placa 1           Valor $65.000 [Quitar]
         [Tipo][Cantidad] [Placa][Hasta]
         [Ciudad][Motivo] [Marca] [ ] Placa anulada
         ------------------------------------
         Placa 2 (Nueva)               [Quitar]
         ... [Valor $____]
         [+ Agregar placa]
-----------------------------------------
                [Cancelar] [Guardar cambios]
```
  Everything is left-aligned. Rows are split by hairline rules (the read-mode list's `divide-y`) rather than cards.
- The one memorable element: a saved plate's price is plain text in the row header, while a new row gets an editable Valor. That shows at a glance which prices are locked. The rest stays quiet. Checked against the generic tells: no identical card kit, no eyebrows, no gradients. Revision: plate rows were first cards; they became divided rows to match read mode and avoid the card-kit look.

## Changes
- `app/orders/routes/records.py`: only the search-by-file routes remain; the edit, save and delete routes and their helpers are removed. Removed `app/web/templates/record_detail.html` and `_production_badge.html`, plus their `production_status_labels` global in `app/web/app.py`. Removed the now-unused `today_iso`, `_options`, `_padded` and `FORM_PLATE_TYPES` from `app/web/helpers.py`. Removed `records.record_edit` from the nav highlight in `app/web/navigation.py`. Updated the docstrings in `app/orders/__init__.py`, `routes/__init__.py`, `service.py` and `api.py` (PUT summary). Regenerated `openapi.json` and `frontend/src/lib/api/schema.d.ts`.
- `deploy/nginx/routes/orders.conf`: the regex location `^/records/(\d+)(?:/edit)?$` 301s to `/orders?order=$1`. Mirrored in `frontend/next.config.ts`, with `deploy/nginx/routes/README.md` and `tests/test_nginx_conf.py` updated.
- Python tests: `tests/web/test_records.py` keeps only the removed-pages tests and adds one asserting that the edit, save and delete routes now answer 404/405. Removed the record-detail tests from `test_production.py` and `test_roles.py`. `test_csrf.py` drops the save and delete classes; the search-pdf upload keeps the CSRF coverage. `test_login.py` and `test_permissions.py` now target `/records/search-pdf`. Updated the `conftest.py` docstring. Lowered the `test_token_flow.py` guarded-route floor from 50 to 45 (47 routes are left). No API tests were added: future date, invalid plate saves nothing and the new-line tariff fallback are already in `tests/api/test_orders_edit_api.py`.
- Frontend (`frontend/src/features/orders/`):
  - `order-edit-schema.ts` (pure): form values, Zod checks, `toEditValues`, `toOrderUpdate`, `splitBatchLine`/`splitCount`, `placeEditErrors`, `firstInvalidField`, `deleteDescription`, `editFieldId`, `plateTypeOptions`.
  - API hooks: `api/use-update-order.ts` sets the detail, invalidates lists and production, and toasts "Pedido <n.º> guardado". `api/use-delete-order.ts` treats 404 as success, removes the detail, invalidates and toasts "Pedido <n.º> eliminado". `api/use-order.ts` gains `enabled` so a closed panel never refetches a deleted order.
  - `context/order-edit-context.tsx` holds the field ids and saving state shared by every field.
  - Field components: `edit-text-field`, `edit-choice-field`, `edit-suggest-field`, `edit-plate-field`, `edit-money-field`, `edit-check-field`.
  - Sections: `order-edit-order-section`, `order-edit-payment-section`, `order-edit-dispatch-section`, `order-edit-plates` (add, remove, split, focus) and `order-edit-plate-row`.
  - Connected pieces: `order-edit-form` (the form, server error placement and requester suggestions via `hooks/use-requester-suggestions.ts`), `order-panel-actions`, `order-edit-footer`, and the rewritten `order-panel.tsx` (modes, delete and discard dialogs, delivery panel).
  - Stories for every new presentational component, with the `edit-story-form.tsx` decorator.
- `frontend/src/components/confirm-dialog.tsx`: new optional `focusOnClose` (documented in FRONTEND.md).
- Frontend tests: new `test/orders-edit-schema.test.ts` and `test/orders-edit.test.tsx`. Updated `test/orders.test.tsx` and `test/shell-nav.test.ts`. `e2e/orders.spec.ts` has a stateful `stubOrders` (PUT, DELETE, production detail, delivery), the admin flows (a), (b) and (c), the old edit URL redirect, and axe checks for edit mode and the delete dialog in light and dark.
- Docs: FRONTEND.md (Orders section, ConfirmDialog), WEB.md, MIGRATION_PLAN.md, README.md, CLAUDE.md, DOMAINS.md, PRODUCTION.md, SIIGO_INTEGRATION.md, DATABASE.md and ARCHITECTURE.md.

## Acceptance criteria
1. [x] Actions per permission and status: the `test/orders-edit.test.tsx` "the order panel's actions" cases pass for records.view only, orders.capture, records.delete, deliver on ready, deliver on delivered, and all. `git grep -n "records/" frontend/src` finds only the *Buscar por archivo* link (`orders-view.tsx:58`).
2. [x] Edit Forma de pago and a plate's Tipo: Playwright "edits the payment method and a plate's type…" passes. It checks one PUT with the whole order, the toast "Pedido 4127 guardado", the new type in the panel and TRANSFERENCIA in the list row.
3. [x] 400 `lines.0.plate_number` shows under row 1's Placa (aria-invalid, focused, edits kept). 404, 409 and network failures show one top banner. Vitest cases pass.
4. [x] A new row's Valor is prefilled from its tariff and stays editable; a saved row has no Valor input. Vitest test and the `OrderEditPlateRow` Saved/New stories.
5. [x] Removing a saved plate asks first; removing a new one doesn't. Vitest test.
6. [x] *Separar en 3 placas* gives 3 rows: the first keeps id 2, the others are new with the saved price. Covered by the `splitBatchLine` unit test, the body mapping test and the Vitest panel test, which checks the PUT lines.
7. [x] Delete: Playwright (b) checks the confirmation text "Se eliminará el pedido 4127 con su placa.", the DELETE, the closed panel, the toast and that the row is gone. Vitest covers plurals 3/1/0, and the 409 message shows in the panel.
8. [x] Entregar: Playwright (c) opens "Entregar pedido 4128", signs, confirms, and then the order panel shows Entrega with "Firma de JUAN PEREZ" and "Entregada".
9. [x] axe finds no violations in edit mode or the delete dialog, light and dark (4 Playwright tests). The Storybook a11y scan of the new stories passes 74/74.
10. [x] `record_detail.html` is deleted. `grep -n "@bp\." app/orders/routes/records.py` shows only the two `/records/search-pdf` routes. `TestRemovedPages.test_the_edit_page_its_save_and_the_delete_are_gone` passes.
11. [x] `tests/test_nginx_conf.py` asserts the `/records/42/edit` 301 to `/orders?order=42` and that `/records/search-pdf` is not matched. `next.config.ts` has the same redirect, and Playwright follows it.
12. [x] The git grep from the spec returns only the nginx comment and README (the 301), the migration-plan history lines, and the tests asserting removal. CLAUDE.md now says `records.py` keeps only `/records/search-pdf`.
13. [x] `openapi.json` changed (PUT summary), and `npm run gen:api:check` passes. `lint`, `typecheck`, `test -- --run` (57 files, 654 tests) and `build` pass, and the new stories render (Storybook build plus a11y scan).
14. [x] The PR #271 description has the six-point Review checklist with how each point was verified, plus the improvements and dropped-parity lists.

## Validation
- `factory/bin/gate 071-edit-deliver-and-delete --quick tests/web tests/test_nginx_conf.py tests/api/test_openapi.py tests/api/test_orders_edit_api.py`: PASS (ruff, mypy, 361 tests).
- `npm run lint`, `npm run typecheck`, `npm run gen:api:check`, `npx vitest --run` (654 passed) and `npm run build` all pass.
- `npx playwright test e2e/orders.spec.ts`: 14 passed.
- `npm run build-storybook` plus the Storybook a11y scan filtered to the new stories: 74 passed.

## UX audit
```text
# UX audit
Scope: /orders order panel (read-mode actions, edit mode, delete and discard dialogs, delivery hand-off); the files changed in features/orders and components/confirm-dialog.tsx
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no glass, gradients or decorative noise; tokens only (screenshots).
2 pass: the edit is a mode of the existing slide-over; confirmations only for destructive steps.
3 n/a: no single-field inline rename.
4 pass: "¿Eliminar el pedido 4127?" names the order and its plate count, with *Eliminar pedido* in destructive style; "¿Quitar la placa ABC123?" with *Quitar placa*; "¿Descartar los cambios?" with *Descartar cambios*.
5 pass: verb + object buttons; messages say what to do and never blame the user.
6 pass: RHF mode onTouched (validates on blur, then revalidates on every edit, which clears the message).
7 pass: no new motion; the sheet and dialog transitions are unchanged.
8 pass: List / Index with a slide-over (Detail, then Form anatomy).
9 pass: no horizontal overflow at 375 px (screenshot); footer actions wrap; 44 px controls, and the 32 px "sm" buttons keep a 44 px hit area.
10 pass: the screenshots show a finished form with L1 inputs, labels and section titles.

## Visual
Screenshots: scratchpad read/edit/edit-plates/edit-error/delete at 375 and 1280, light and dark.
60-30-10: neutral surfaces, ink text, yellow only on the primary action.
Glyph / paint issues: none. The Next dev "Cache disabled" pill overlaps the footer's left corner at 375 px, but only in next dev.

## Domain skills
forms pass (onTouched, server errors under their fields, first invalid field focused, submit always clickable) | labels pass (visible label on every field; placeholders only show the plate format) | errors pass | verbs pass | keyboard pass (focus trap from the sheet; focus goes to a neighbour after removal and to Placa after a split; Cancel first in confirmations) | viewports pass | loaders pass (the button shows a loading state while saving) | empty-states pass ("El pedido queda sin placas.") | surfaces pass (destructive confirmations name the entity) | motion n/a (no new motion) | colour-palette, typography and spacing pass from the screenshots | anti-slop pass | page-patterns pass | icon-buttons n/a (labelled buttons) | defaults pass (prefilled from the order; tariff prefill) | transitions and reduced-motion n/a (existing sheet and dialog behaviour)

## Fixes applied
The plate row stories now render inside a list (the axe list/listitem violations are fixed). The non-submit buttons in the form got type="button" (Separar submitted the form). The remove button's accessible name is "Quitar placa N", set with aria-label.

## Unproven
None.
```

## Log
### Round 1
- Fast-forwarded the job branch, which had no commits, to origin/main (27 commits behind). The setup ran again because `requirements.txt` gained `boto3`.
- Built the panel actions, edit mode, delivery hand-off and delete. Removed the Flask edit page, its save and delete, and their template, tests and helpers. Added the `/records/<id>/edit` redirect and updated the docs.
- `test_token_flow.py` asserted at least 50 guarded routes; 47 are left after the removal, so the floor is now 45.
- The local Postgres container spent about 40 minutes in crash recovery (fsync), started outside this job. The quick gate ran once it accepted connections.
- One deviation in the PUT body: new rows send `id: null` and saved rows send `unit_price: null` instead of leaving those keys out. The generated `OrderLineUpdate` type requires every key, and the API treats null the same as an absent key. The PR notes this.
