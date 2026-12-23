STATUS: READY

# Build: Sent pedidos: list, tracking and fixing a returned one

## Summary

- `/portal/sent` lists the customer's sent pedidos with their state and finds one by plate; `/portal/sent/[id]` shows progress, lines and who received them.
- A returned pedido is corrected and resent on its own page, with the open pedido's editor. No API or schema change.
- The editor's shared pieces learn which pedido they write to from `PortalPedidoProvider`; `/portal` behaves as before.
- Lint, typecheck, the portal vitest files and 19 Playwright tests pass; CI doesn't run the Playwright ones.

## Changes

- `src/app/(portal)/portal/sent/`: both routes with `loading.tsx` and `error.tsx`.
- `features/portal/api/`: `use-sent-pedidos`, `use-sent-pedido`, `use-resubmit-pedido`; `use-line-mutations` takes the pedido to write to.
- `features/portal/context/`: `PortalPedidoProvider` has a `target` (`"open"` or a pedido id), read with `usePedidoTarget`.
- `features/portal/components/`: the list, search, detail, progress, note and returned editor; `PedidoColumns` and `PaymentDialog` extracted from `PedidoEditor` and `SubmitDialog`; *Enviados* in the nav; the returned banner links to its pedido.
- `hooks/use-unsaved-edit-guard.ts`: an edit whose line is no longer on screen doesn't block.
- `portal-shell.stories.tsx`: `appDirectory: true`; the story didn't render on `main`.
- `docs/FRONTEND.md`, `docs/CUSTOMER_PORTAL.md`.

## Design plan

Tokens and type as they are. The one memorable element is the progress, drawn with the road signs the app already uses for statuses; everything else stays quiet. On a returned pedido the note and the editor come first and the progress goes last, because fixing it is the job there.

## Acceptance criteria

1. [x] Returned pedido edited and resent, same number: e2e "a returned pedido is corrected and resent with the same number".
2. [x] Delivered shows the recipient: e2e "a delivered pedido shows who received it"; vitest "names who received the plates only when the API does".
3. [x] Plate search: e2e "searching a plate finds its pedido, survives a reload and goes back"; vitest covers no match and clearing.
4. [x] Empty list: vitest "invites to Mi pedido when nothing was sent".
5. [x] Six states: vitest "marks the step of ..." checks the step; the API's label on the badge is checked for *returned* and *received*, and every state has a story.
6. [x] 404 and other errors: vitest, and e2e for the 404 and a non-numeric id.
7. [x] `PATCH` only when the method changed: vitest, two tests on the exact writes.
8. [x] `pedido_not_editable`: vitest "tells that a colleague already resent it, on a line and on the resend".
9. [x] Nav and banner link: vitest "the ways into Enviados".
10. [x] `test/portal-pedido.test.tsx` and `e2e/portal-pedido.spec.ts` pass, unchanged.
11. [x] axe at 375 px, light and dark: list, returned, delivered and the open resend dialog.
12. [x] A story per new component.

## Validation

- `npm run lint`, `npm run typecheck`: clean. `scripts/check_new_comments.py`: none.
- `npm run test -- --run` on portal-sent, portal-pedido and portal-access: 78 passed.
- Playwright `portal-sent` and `portal-pedido` in Chromium: 19 passed. The API is stubbed; nothing was run against the real one.
- Storybook axe scan of the portal stories: 194 passed, 20 failed. The 20 were stories with nothing visible in the story's root, so axe never ran: the open dialogs (including `SubmitDialog`, already so), `ReturnedBannerList / None` (renders nothing) and `PortalShell`. `PortalShell` is fixed and passes; the others still fail that scan.

## UX audit

Scope: the sent pedidos list and detail, the resend dialog, the nav and the banner. Profile: `.ux-profile.md`. Install root: `.claude/skills/`. Screenshots at 375 and 1280, light and dark.

| Check | Result |
|---|---|
| 1 Banned aesthetics | pass: signs and plain text, no pills |
| 2 Surfaces | pass: pages, one dialog, never stacked |
| 3 Single-field rename | n/a |
| 4 Destructive confirmation | n/a: *Eliminar* with *Deshacer* is the existing pattern |
| 5 Copy | pass |
| 6 Validation on blur | pass: the open pedido's form, unchanged |
| 7 Motion | pass: none added |
| 8 Page pattern | pass: List / Index and Detail / Record |
| 9 Overflow and targets | pass at 375 (measured); 1280 by screenshot |
| 10 Visual finish | pass by screenshot |

Domain skills: colour-palette, typography, spacing, viewports, anti-slop, surfaces, icon-buttons, forms, labels, keyboard, verbs, errors and empty-states pass. loaders: pass, though the skeletons are generic blocks rather than exact shapes. defaults: the stored payment method is chosen; a half-typed new line isn't kept on reload, as in the open pedido. motion, transitions, reduced-motion: n/a. Fixes applied: the search field kept its text after *Ver todos los pedidos*.

## Log

### Round 1

Built the spec.
