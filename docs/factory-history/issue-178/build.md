STATUS: READY

# Build: Customer portal shell and open pedido screen

## Summary

`/portal` now has its own shell (INGSE top bar, *Mi pedido*, user menu with the customer's name, theme toggle, no staff sidebar) and the open pedido screen: add, edit on blur and delete (with undo) plate or range lines, warnings and field errors, a "Guardado" status, *Importar Excel*, *Enviar a INGSE* with payment method and confirmation, returned banners and an empty state. Front end only. PR #287.

## Design plan (frontend-design)

- **Color:** project tokens only (`.ux-profile.md`): canvas/background, card L1 surfaces with hairline borders, ink-700 for secondary actions, brand yellow (`primary`) for exactly one action per view (*Enviar a INGSE*), warning tokens for returned banners and plate warnings.
- **Type:** system font from the profile; h1 2xl semibold, section headings base semibold, meta in sm muted; plates in `<Plate>` mono.
- **Layout:** pattern 3 Form, one centered column (max 640 px, full width at 375 px), left aligned: heading + customer, returned banners, *Placas* list frame, *Agregar placa* card, *Importar Excel*, submit bar (sticky at the bottom on phones).
```
[TopBar: logo | theme | user]
[ Mi pedido (nav) ]
 Mi pedido / CUSTOMER
 [! El pedido P-0231 fue devuelto…]
 Placas                    Guardado
 [plate row        (edit)(del)]
 [Agregar placa card: radio, type, placa|cantidad, ciudad, button]
 Importar Excel [dashed zone]
 N placas en tu pedido   [Enviar a INGSE]
```
- **Principles / review against the brief:** the distinctive element is the real plate drawing on each line; everything else stays quiet. First draft had two yellow buttons (*Agregar placa* and *Enviar a INGSE*); changed *Agregar placa* to the ink default so the brand yellow marks only the commit action. *Cantidad* was a half-width input; capped at `max-w-28`.

## Changes

- `frontend/src/app/(portal)/layout.tsx`, `(portal)/portal/{page,loading,error}.tsx`: new route group (moved from `(account)/portal`; error.tsx rewritten without `useEffect`, removed from `eslint.use-effect-legacy.mjs`).
- `frontend/src/components/top-bar.tsx` (+ `homeHref`), `user-menu.tsx`, `session-user-menu.tsx` (was `ShellUserMenu`): moved from `features/shell` so the portal can use them without importing another feature (AC 9). `app-shell.tsx` and the shell stories updated.
- `frontend/src/lib/plate-values.ts`: `PLATE_TYPES`, `PAYMENT_METHODS` and their types; `features/orders` (schemas, index, components, rules) and `features/duplicates` import them from there; `test/orders-rules.test.ts` import updated.
- `frontend/src/features/portal/`: `api/` (`portalKeys`, `useOpenPedido`, `useReturnedPedidos`, `useAddLine`, `useUpdateLine`, `useDeleteLine`, `useImportPedido`, `useSubmitPedido`), `context/portal-pedido-context.tsx` (reducer, split state/dispatch contexts, throwing hooks), `schemas.ts` (Zod line draft, client checks, body, counts and copy helpers), components `portal-shell`, `portal-nav`, `portal-screen`, `pedido-editor`, `line-list`, `line-row`, `line-summary`, `line-fields`, `plate-type-field`, `new-line-form`, `edit-line-form`, `save-status`, `pedido-import`, `submit-bar`, `submit-dialog`, `returned-banners`, `returned-banner-list`, `editor-skeleton`, each with a story; `story-providers.tsx` seeds the stories' query cache; `portal-home` removed.
- `frontend/test/portal-pedido.test.tsx`, `frontend/e2e/portal-pedido.spec.ts` new; `e2e/portal-access.spec.ts` stubs `/api/portal/**` and checks the *Mi pedido* heading.
- `docs/FRONTEND.md` (folder tree, top bar, routes, "Portal (`/portal`)" rewritten), `docs/CUSTOMER_PORTAL.md` (status lines no longer say placeholder).

Build decisions: *Cantidad* is always shown (default 1), which is simpler than hiding it and keeps the form the same for plate and range. Deleting a line is undone from the toast, as the spec's assumption and FRONTEND.md "Undo instead of are you sure" say (no confirm dialog).

## Acceptance criteria

1. [x] `(portal)/` has `layout.tsx`, `portal/page.tsx`, `loading.tsx`, `error.tsx`; `(account)/portal` is gone (git status shows the renames).
2. [x] Shell: vitest "PortalShell" (Mi pedido `aria-current`, user menu with "TRANSPORTES DEL VALLE", theme toggle, no Principal nav; staff → `router.replace("/")` with skeleton). e2e: "staff who open /portal … end on /" passes.
3. [x] vitest "adds a line with every key and says it saved" (POST body has the six keys, "Guardado"), "shows API field errors under their fields", "saves an edited line on blur with no save button".
4. [x] `npx playwright test e2e/portal-pedido.spec.ts`: three lines survive reload, TRANSFERENCIA sent, toast "Enviamos tu pedido P-0001", empty state follows.
5. [x] vitest rules test: "Vas a enviar 3 placas. …" and "Vas a enviar 1 placa. …"; dialog test checks the 3-plate text.
6. [x] vitest "ReturnedBanners" and e2e "a returned pedido shows its banner".
7. [x] vitest "PedidoImport": multipart content type to `/open/import` and toast "Agregamos 2 placas"; `invalid_file` message shows in the zone.
8. [x] e2e axe at 375 px light and dark: empty, with a line, and with the dialog open: no violations.
9. [x] `src/lib/plate-values.ts`; `rg "@/features/" frontend/src/features/portal` shows only `@/features/portal`; `npm run lint` clean.
10. [x] Every new component file has a `.stories.tsx` with its states.
11. [x] `docs/FRONTEND.md` "Portal (`/portal`)" describes the new screen.

## Validation

- `npm run lint`: clean. `npm run typecheck`: clean.
- `npx vitest run test/portal-pedido.test.tsx test/shell.test.tsx test/orders-rules.test.ts test/orders-draft.test.tsx test/orders-prefill.test.tsx test/duplicates.test.tsx test/orders-edit.test.tsx test/orders-screen.test.tsx test/account-password.test.tsx`: all passed; `test/boundaries.test.ts` timed out once under the parallel load and passed alone (4/4).
- `PORT=5950 npx playwright test e2e/portal-pedido.spec.ts e2e/portal-access.spec.ts`: 10 passed (Chromium headless shell installed with `npx playwright install chromium-headless-shell`; CI does not run e2e).
- `scripts/check_new_comments.py`: no new comments.

## UX audit

```text
# UX audit
Scope: /portal (PortalShell, PortalScreen and its components), TopBar/UserMenu move
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no glass, gradients, illustrations; tokens only.
2 pass: line edit is inline in its row; the only modal is the submit confirmation.
3 n/a: no single-field rename.
4 pass (project rule): delete is reversible and undone from the toast, per docs/FRONTEND.md "Undo instead of are you sure"; sending (irreversible) has a named confirmation step.
5 pass: verbs on buttons (Agregar placa, Enviar a INGSE, Continuar, Enviar pedido, Cerrar edición, Reintentar); errors are API messages or "Elige la forma de pago." with no blame.
6 pass: client checks on blur (touched) and submit; a server error clears on edit of that field (reducer test).
7 pass: no new motion; only existing component transitions.
8 pass: Form (pattern 3), one 640 px column.
9 pass: scrollWidth <= 375 asserted in the screenshot run; nav collapses to icons; 44 px targets (h-11, size-11).
10 pass: screenshots show L1 list frame with hairlines, card around the form, plate drawings at readable size.

## Visual
Screenshot paths: scratchpad portal-375-light.png, portal-375-dark.png, portal-1280-light.png, portal-1280-dark.png
60-30-10 estimate: canvas ~60, cards/ink ~30, yellow only on the top-bar rule, nav underline and Enviar a INGSE.
Glyph / paint issues: none.

## Domain skills
anti-slop | pass | no decoration
colour-palette | pass | one yellow primary after fix
typography | pass | 3 sizes, 2 weights
spacing | pass | 4/8 rhythm (gap-2/4/6)
viewports | pass | 375 no overflow, sticky submit bar on phones
surfaces | pass | inline edit, dialog only for send
icon-buttons | pass | Editar/Eliminar icon buttons with aria-label and the project Tooltip (round 4)
forms | pass | blur-first, errors under fields; Enter and Continuar show the error and focus the bad field (round 4)
labels | pass | visible labels on every field
defaults | pass | type and city kept for the next line, quantity 1
keyboard | pass | Enter saves or says why, Escape closes the open list first, then the edit; Radix dialog traps/returns focus
verbs | pass | see gate 5
errors | pass | recovery in banner/dialog
loaders | pass | skeleton for the editor, button spinners for writes
empty-states | pass | one line + Agregar placa inside the frame
motion, transitions, reduced-motion | n/a | no new animation
page-patterns | pass | Form

## Fixes applied
Agregar placa moved from the yellow primary to the ink default; Cantidad capped at max-w-28; returned banner li lost role=status (axe list rule); e2e waits for the submit button's color transition before axe.

## Unproven
Focus trap/restore of the dialog checked only through Radix behaviour and the e2e flow, not a dedicated keyboard test.
```

## Log

### Round 1

Implemented spec.md. The spec allows features to import nothing from other features, so the shell's TopBar and user menus moved to `src/components/` instead of being re-exported from `features/shell`. Installed the Playwright headless Chromium locally to run the e2e acceptance criteria.

#### User amendments (2026-12-21)

The user tried the screen and asked for the three changes in spec.md "User amendments".

- `app/portal/plate_ranges.py` (new) counts a range; `clean_line` in `app/portal/service.py` refuses a mismatched quantity, for lines, returned pedidos and Excel imports.
- `features/portal/plate-range.ts` (new) is the same count; `changeField` in `schemas.ts` fills *Cantidad*; `plates-per-number-field.tsx` (new, with its story); `submit-bar.tsx` and `pedido-editor.tsx` explain an empty pedido.
- Rule taken from the stored orders: a moto series counts 99 (OVP01I to OVY99I is 990), a car range holds 1 or 2 plates per number (LZP111 to LZP120 was saved as 20).
- Merged origin/main (#286).
- Docs: FRONTEND.md, CUSTOMER_PORTAL.md, WEB.md, DOMAINS.md.
- Validation: `gate --quick` on the portal and import-boundary tests (226 passed), vitest portal-pedido (26 passed), lint and typecheck clean, Playwright portal-pedido and portal-access passed.

### Round 2

Fixed every finding of round 1's code and ux reviews:

- Lost edit, stuck "Guardando…" and hidden refusals: `features/portal/hooks/use-line-autosave.ts` (new) runs one save at a time, sends the last waiting draft, and awaits the mutation, so the outcome survives the form. *Cerrar edición* waits for the save and stays open on a refusal; after Escape a refusal is a toast. Closing an incomplete edit says it was not saved.
- Failed *Deshacer*: `line-row.tsx` awaits the delete and the undo and toasts their errors.
- Double click on *Continuar*: `submit-dialog.tsx` uses separate buttons, focuses *Volver* and ignores *Enviar pedido* within 400 ms.
- Invalid *Agregar placa* (client or API) focuses the first bad field.
- The empty-pedido alert resets when a line is added.
- Not changed (notes): the fixed import progress, the "Elige la ciudad" wording shared with the API.
- Validation: vitest portal-pedido (32 passed, 6 new), lint and typecheck clean, Playwright portal-pedido passed.

### Round 3

Fixed every finding of round 2's code and ux reviews, each with a vitest:

- The send dialog ignores close requests while sending, so the P-number or the error always shows; its X reads "Cerrar".
- *Enviar a INGSE* first finishes the open line (`EditLineHandle.finish`): it saves it, or goes to the bad field and doesn't open the dialog.
- The import toast counts plates (sum of quantities).
- Notes also fixed: a failed background refetch no longer hides the loaded pedido; Escape waits for the running save, so reopening the line shows the saved values; the API message never offers a quantity over 999.
- Left as notes: the fixed import progress, focus after opening or closing an edit, a typed but not added plate when sending.
- Validation: vitest portal-pedido (38 passed), test_portal_plate_ranges (23 passed), lint and typecheck clean, Playwright portal-pedido passed.

### Round 4

The user's feedback (feedback-1.md): fix round 3's six findings. Merged origin/main first (#290: Next.js, Radix, jsdom) and ran `npm ci`. Each new test was run before the fix and failed.

1. Stale server error: the edit state keeps the `stored` values; `edit/saved` clears the line's server errors, and so does any change that brings the values back to the stored ones. The failure banner of a refused save clears the same way. Tests: "clears a server error once the line is saved through another field", "... once the values are the stored ones again", "clears the failure banner ...".
2. Dropped correction: `use-line-autosave.ts` keeps sending while a newer draft waits and reports only the last outcome; a refusal is shown only under fields that still hold the refused value. Tests: "sends a correction typed while the previous value is being refused", "shows only the last refusal ...".
3. Escape in the open *Tipo de placa* list: `edit-line-form.tsx` ignores keys that come from outside its own DOM (the list's portal). Test: "closes only the open Tipo de placa list on Escape", plus the e2e in Chromium.
4. Enter with a bad value marks the bad fields and focuses the first. Test: "shows why at once when Enter cannot save ...", plus the e2e.
5. *Continuar* without a payment method focuses the first option and its message is `role="alert"`. Test: "announces a missing payment method ...", plus an e2e with axe.
6. *Editar* and *Eliminar* use the project's `Tooltip`; `title` is gone. Test: "names Editar and Eliminar in a tooltip on keyboard focus", plus the e2e.

One bug not in the feedback, found by the new e2e: after *Agregar placa* the focus goes to the empty *Placa*, so pressing *Enviar a INGSE* blurred it, its "Escribe la placa." pushed the button down 29 px and the click was lost (measured at 1280 px: no dialog before, dialog after). An empty *Placa* in the new-line form is now asked for only on submit. Test: "does not ask for a plate when the empty field is left ...".

Approved behaviour is unchanged: range count, 1 or 2 plates per car, 99 per moto series, the API's quantity check. No file in `app/` changed.

Docs: FRONTEND.md "Portal (`/portal`)".

Validation: vitest portal-pedido (48 passed), lint and typecheck clean, `check_new_comments.py` clean, Playwright portal-pedido and portal-access on port 5950 (13 passed, axe light and dark at 375 px included).
UX audit: re-checked by hand only for the skills this round touches (forms, keyboard, icon-buttons, errors); no new screenshots were taken.
