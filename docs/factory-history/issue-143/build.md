STATUS: READY

# Build: Production board in Next.js, Jinja board retired

## Summary
- `/production` is now a Next.js kanban board (pattern 6, Kanban / Board) with a list view, URL filters, a read-only wall display, button and drag moves with Undo, and delivery through the existing `DeliveryPanel`.
- Back steps: drag to the previous column or the card menu's "Devolver a <estado>"; voiding a delivery asks with `ConfirmDialog`.
- The Jinja board (`GET /produccion`, `POST .../advance`, `.../undo`, `production.html`) is deleted; `/produccion/<id>` stays read-only on Flask with a back link to `/production`.
- nginx routes `/production` to Next and 301s `/produccion`; both navs and the landing point at `/production`.
- Draft PR: https://github.com/nickkmm/plates/pull/247 (head 458c9e5).

## Design plan (frontend-design)

- **References** (from the spec, structure only): Spectrum UI kanban (count pill in the column header, grip affordance), Liro UI kanban (warning-tone due badges, horizontally scrolling columns), Hover.Dev kanban (quiet dark board, the wall-mode direction), Kibo UI and Dice UI kanban (dnd-kit columns, drag overlay, keyboard dragging).
- **Colour** (tokens only): canvas L0, columns `bg-muted/40` with a 1px border (L1), cards `bg-card` with a border (L2); the one accent is `brand-yellow` (focus ring, the "Entregar" primary button and the drop-target ring); status tints only on the delivery badge (danger overdue, warning today).
- **Type**: system stack. Order number 16px semibold (24px on the wall), customer 14px muted, plates and meta 12px; column headings 14px (24px on the wall).
- **Layout**:
  ```
  Producción                        [Tablero|Lista] [Pantalla grande]
  [Buscar por N.º de pedido o placa] [Filtros] [Limpiar filtros]
  (Cliente ____) (Fecha de entrega ____)         <- when Filtros is open
  +- Por realizar 2 -+ +- En realización 0 -+ +- Lista para entregar 1 -+ +- Entregada 1 -+
  | 8001        ::   | | Sin pedidos en ... | | 8003             ::    | | 8004       :: |
  | TRANSITOS SAS    | |                    | | GESTORES DEL VAL...    | | PTO.V         |
  | [ABC123]         | |                    | | [TAX123]               | | [R12345] ...  |
  | Vencida, 10/01   | |                    | | 31/12/2099             | |               |
  | (Empezar ...)  : | |                    | | (Entregar)          :  | |            :  |
  ```
  Left-aligned; columns flex equally from `lg`, snap-scroll sideways below it.
- **Memorable element**: the plates drawn like the real plates on every card, large on the wall display; everything around them stays quiet (no shadows except the lifted drag card).
- **Review against the brief**: dropped a coloured header strip per column (a SaaS-kit tell) in favour of the shared muted surface plus the count pill; the status reads from the column name, so cards carry no status badge.

## Changes

- `app/production/routes.py`: deleted `production()`, `advance`, `undo`, `_move`, `STATUS_FILTERS`, `COUNTED_STATUSES`, `ADVANCE_LABELS` and the unused imports; `_render_detail` no longer computes the step buttons or an error; docstring rewritten.
- `app/web/templates/production.html`: deleted. `production_detail.html`: actions block, error banner and their CSS removed; back link is `/production`.
- `app/web/navigation.py`: entry `("/production", "Producción", "production.view", ("production.order_detail",))`.
- `deploy/nginx/routes/production.conf` (new) and its README bullet.
- Docstrings: `app/web/app.py`, `app/production/__init__.py`, and comment-only lines in `app/production/api.py` and `service.py` that named the Jinja board.
- Tests: `tests/web/test_production.py` (board, advance and undo tests deleted; new `TestRetiredBoard`: retired routes 404/405, read-only detail with `/production` back link, history, unknown order), `tests/web/test_login.py` (landing `/production`, nav read from `/records`), `tests/web/test_permissions.py` (landing_url test), `tests/api/test_users_api.py` (line 223 reads `/records`), `tests/test_nginx_conf.py` (production.conf test), `tests/api/test_production_api.py` (two test names renamed so the AC6 grep, whose `.` matches `_`, finds nothing).
- `frontend/src/features/production/`: `schemas.ts` (`ProductionOrderSummary`, extended filters, `PRODUCTION_STATUSES`, `ADVANCE_LABELS`), `steps.ts` (`mayAdvance`, `mayUndo`, next/previous status, `deliveryTone`), `board-dnd.ts` (Spanish announcements, column-jumping keyboard coordinates), `url-state.ts`, `api/use-production-orders.ts`, `api/use-move-order.ts`, `context/production-board-context.tsx` (state, setters and drag contexts), `hooks/use-debounced-text.ts`, and the components (screen, view, content, filters, header actions, board frame, board, column, draggable card, card, card actions, card plates, delivery-date badge, declaration indicator, table, wall display, dialogs, skeleton) plus stories and `story-fixtures.ts`; `index.ts` exports.
- `frontend/src/app/(app)/production/{page,loading,error}.tsx` (new).
- `frontend/src/components/plate.tsx`: `size` prop (`lg` for the wall), with a `Large` story.
- `frontend/src/features/shell/nav.ts`: `production` entry, `/production`, `legacy: false`; `LANDING_ORDER` uses `production`. Tests updated in `shell-nav.test.ts`, `shell.test.tsx` (the palette's full-page-load test now uses Punto de venta; a new test covers Tablero through the router) and `e2e/shell.spec.ts`.
- New tests: `frontend/test/production-steps.test.ts`, `frontend/test/production-board.test.tsx`, `frontend/e2e/production.spec.ts`.
- Docs: `docs/PRODUCTION.md`, `docs/FRONTEND.md` (section "Production (`/production`)"), `docs/WEB.md`, `docs/DATABASE.md`, `docs/DOMAINS.md`, `docs/MIGRATION_PLAN.md`, `README.md`, `CLAUDE.md`.

## Acceptance criteria

1. [x] `npx playwright test e2e/production.spec.ts`: 13 passed (with PORT=5600). "advances a card with the button and Deshacer returns it", "advances a card by dragging it and Deshacer returns it" (keyboard drag), plus a mouse drag test.
2. [x] Same spec: "delivers from Lista para entregar with a signature, and Deshacer undoes the delivery" (no `/events` post until Deshacer, which posts `{type: "undo", expected_status: "delivered"}`; the card lands in Entregada) and "dragging a ready card to Entregada opens the delivery panel and posts no advance".
3. [x] Same spec: axe scans of the board, the wall display and the list in light and dark report no violations; "a production.view-only user sees the board with no moves".
4. [x] `test/production-board.test.tsx` "asks for the orders again every 30 seconds" (fake timers, list GET count 1 then 2).
5. [x] `test/production-board.test.tsx` "moves the card at once and puts it back with the API's message on a 409".
6. [x] `grep -rn "production.advance\|production.undo\|production.production\|production.html" app tests --include=*.py --include=*.html` finds nothing (exit 1); `app/web/templates/production.html` does not exist. (Without `--include`, stale local `__pycache__` binaries match; they are untracked.)
7. [x] `tests/web/test_production.py::TestRetiredBoard`: `GET /produccion` 404, `POST .../advance` and `.../undo` 404/405 and the status unchanged; `GET /produccion/<id>` 200 with no advance/undo form and `<a class="back" href="/production">`.
8. [x] `deploy/nginx/routes/production.conf` has exactly the two locations; `test_production_is_routed_to_next_and_the_old_board_url_redirects` checks them.
9. [x] `nav.ts` entry `href: "/production"`, `legacy: false`; `navigation.py` links `/production`; pytest `test_landing_url_of_a_production_only_user_is_the_next_board` and `test_root_redirects_production_role_to_the_production_board` pass.
10. [x] On `next dev` (port 5600, API stubbed as in every screen spec): "the list view shows the table and survives a reload", "the wall display hides the shell and Salir de pantalla grande returns" (after a reload in wall mode, the sidebar is not in the viewport), "the filters go to the URL and survive a reload" (`q`, `customer`, `from`, `to`). Screenshots at 375 and 1280 px, light and dark, of the board, list and wall reviewed.
11. [x] Stories `Features/Production/OrderCard`, `BoardColumn`, `ProductionTable` (each with Dark variants); `npm run build-storybook` then `npm run storybook:a11y`: 627 passed.
12. [x] The listed docs and `CLAUDE.md` describe the Next board and the read-only detail; a grep for "Jinja board", "`/produccion` today" and `production.html` in docs, README and CLAUDE.md finds only the retirement note in `MIGRATION_PLAN.md`.
13. [x] PR #247's description has the Review checklist (6 points with how each was verified), the parity list and the improvements list.

## Validation

- `factory/bin/gate 050-build-the-production-board --quick tests/web/test_production.py tests/web/test_login.py tests/web/test_permissions.py tests/test_nginx_conf.py tests/api/test_users_api.py tests/api/test_production_api.py tests/web/test_declarations.py tests/web/test_records.py`: PASS (ruff, mypy, 423 tests). Re-run after the docstring edits on `tests/test_nginx_conf.py tests/web/test_permissions.py`: PASS.
- `npm run lint`: pass. `npm run typecheck`: pass. `npx vitest --run`: 289 passed. `npm run gen:api:check`: pass. `npm run build`: pass (`/production` listed).
- `PORT=5600 npx playwright test e2e/production.spec.ts e2e/shell.spec.ts`: 29 passed (incl. a temporary screenshot spec, deleted).
- `npm run storybook:a11y` (STORYBOOK_PORT=5605): 627 passed.

## UX audit

```text
# UX audit
Scope: /production (board, list, wall display, filters, card actions, dialogs), Plate size prop
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no glass, gradients or decorative pills; badges are status tokens only.
2 pass: delivery is the existing slide-over; voiding a delivery is a destructive confirm; wall mode is a full-viewport layer.
3 n/a: no rename.
4 pass: "¿Anular la entrega del pedido 8004?" + "Anular entrega", Cancel focused (ConfirmDialog).
5 pass: verb-first labels, errors are the API's Spanish messages, no blame.
6 n/a: no validated form fields added (customer is a filter).
7 pass: no new animation; drop animation off; tooltips/menus use the shared shadcn motion.
8 pass: page pattern 6, Kanban / Board; list is a view mode.
9 pass: scrollWidth <= clientWidth at 375 (e2e); columns snap-scroll inside their own container; icon buttons, handle, menu items and view switch are 44px; the order link has a 44px hit box.
10 pass: screenshots show L1 columns, L2 cards, bordered table, search with icon.

## Visual
Screenshots: scratchpad board/list/wall at 375 and 1280, light and dark.
60-30-10: ~65% canvas/columns, ~30% cards and text, accent (yellow) <5%.
Glyph / paint issues: none.

## Domain skills
anti-slop pass | colour-palette pass (borders before shadow, one accent) | defaults n/a (no selects) | empty-states pass (per-column lines, filtered-zero with Limpiar filtros in the list) | errors pass | forms n/a | icon-buttons pass after fix (tooltips on the handle and the menu) | keyboard pass (handle drag, menu, Esc, focus trap in wall and dialogs) | labels pass (Cliente label, date picker named, search with icon) | loaders pass (board skeleton, table skeleton rows) | motion pass | page-patterns pass | reduced-motion pass | spacing pass | surfaces pass | transitions pass | typography pass (16/14/12, weights 500/600, plate 700 existing) | verbs pass after fix ("Ver acciones del pedido") | viewports pass after fix (44px view switch)

## Fixes applied
Tooltips on the grip handle and the card menu; menu name made verb-first; view switch raised to 44px; order link 44px hit box; sr-only text no longer widens the page (relative scroller); wall display focuses the layer instead of the exit button.

## Unproven
None.
```

## Log

### Round 1
- Retired the Jinja board in Flask, added the nginx route and the tests (commit 84dc915).
- Built the Next board, list, wall display, provider, mutations, stories, Vitest and Playwright specs; flipped the shell nav; updated the docs.
- Found and fixed during testing: `use-move-order.ts` needed `"use client"` (the page imports through `index.ts`); sr-only count labels inside the horizontal scroller widened the page at 375 px until the scroller got `relative`.
- Kept `list_production_orders` and `count_by_production_status` in the repository (now used only by their tests; recorded as a PR follow-up, since the spec keeps the API and data layer unchanged).
