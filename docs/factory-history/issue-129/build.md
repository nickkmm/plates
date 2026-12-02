STATUS: READY

# Build: App shell for the signed-in Next pages

## Summary
- Adds `frontend/src/features/shell/`: a permission-filtered sidebar (icon rail when collapsed, kept in `localStorage`; a drawer below `lg`), a dark INGSE top bar (logo, "Buscar" with the shortcut hint, `ThemeToggle`, user menu with "Cerrar sesión") and a `Ctrl+K` / `Cmd+K` palette with a `registerCommands` API.
- `nav.ts` is the only navigation config: ten `legacy` entries (with *Revisión* under *Ventas*) and `LANDING_ORDER`, which mirrors `NAV_ITEMS`. `/` sends the user to their first permitted screen or shows "Sin permisos". Unknown URLs render "Página no encontrada" inside the shell.
- `deploy/nginx/routes/shell.conf` routes `/` to Next. Docs updated.
- Tested with Vitest (136), Playwright `e2e/shell.spec.ts` (12, axe in light and dark) and the Storybook a11y scan (237). Draft PR #215.
- Round 2: the status pages' single action ("Volver al inicio", "Reintentar") is now the yellow primary button, as the UI review asked.

## Design plan (frontend-design)
- **References (from the spec, 21st.dev):** wensity *Sidebar* (grouped sections, quiet active fill), starc007 *Animated Sidebar* (icon rail, focus-managed mobile sheet), infiniterraetincelle *Command Palette* (key-hint footer, empty state), uvain *Command Menu* (cmdk groups "Ir a" / "Acciones"), shaban *Not Found Page* (one quiet message, one action).
- **Colour:** all from tokens. `ink-800` top bar in both themes (the public site's dark header), `surface` sidebar, `canvas` content, `gray-200` hairlines, `brand-yellow` as the only accent.
- **Type:** the system stack. Group headings 12px/500 in muted ink, entries 14px, status headings 24px/600. At most 3 weights, none above 600. Sentence case only, no tracked caps eyebrows.
- **Layout:**
```
+-----------------------------------------------------------+
| [=] [shield] Placas         [Q Buscar  Ctrl K] [moon] [ana v] |  ink-800, 56px
|=================== 2px brand-yellow rule =================|
| [<<]      |                                               |
| Ventas    |          Página no encontrada                 |
| |Punto..  |   La página que buscas no existe ...          |
|  Pedidos  |          ( Volver al inicio )                 |
| ...       |                                               |
+-----------+-----------------------------------------------+
```
  Sidebar left aligned. Status states centered in the main area (one heading, one line, one action).
- **The memorable element:** the 2px `brand-yellow` rule under the dark bar, like a road marking, echoed by a 4px yellow bar on the active nav entry. Nothing else is decorative: no stripes behind content, no gradients, no shadows besides the overlays.
- **Revised against the generic defaults:** I dropped a light top bar with a yellow logo tile (a SaaS default) for the site's dark bar. I dropped uppercase group labels for sentence-case muted headings. I dropped the "→" and the illustration on not-found.

## Changes
- `frontend/src/features/shell/nav.ts`: groups and entries (id, Spanish label, href, permission, lucide icon, `legacy`), `LANDING_ORDER`, `visibleNavGroups`, `landingItem` / `landingHref` and `isActiveHref`.
- `features/shell/commands.ts`: the module-level source store (`registerCommands` returns the unregister function), `permittedSources`, `filterCommands` (ignores accents and case) and `commandKeys`. `hooks/use-command-sources.ts` reads the store with `useSyncExternalStore`.
- `features/shell/context/command-palette-context.tsx`: `CommandPaletteProvider`, with the open state and the setter in separate contexts. `useCommandPalette()` and `useSetCommandPaletteOpen()` throw outside the provider, and the raw contexts aren't exported.
- Presentational components: `sidebar-nav.tsx`, `nav-link.tsx`, `desktop-sidebar.tsx`, `mobile-nav.tsx` (Sheet from the left), `top-bar.tsx`, `search-button.tsx`, `user-menu.tsx`, `command-palette-view.tsx`, `status-message.tsx`, `not-found-state.tsx`, `no-permission-state.tsx`, `shell-skeleton.tsx`. Each has stories, except the internal skeleton and nav-link, which the sidebar stories cover.
- Connected components: `app-shell.tsx` (session states, layout, skip link, TooltipProvider), `command-palette.tsx` (Ir a / Acciones / sources through `useQueries`), `shell-user-menu.tsx` + `api/use-logout.ts`, `landing-redirect.tsx`. Hooks: `use-sidebar-collapsed.ts`, `use-shortcut-keys.ts` (macOS detected after mount), `use-palette-shortcut.ts`.
- `features/shell/index.ts`: the public API (`AppShell`, `LandingRedirect`, state components, `registerCommands`, the provider and hook, the nav helpers).
- `src/app/(app)/layout.tsx`, `page.tsx`, `[...slug]/page.tsx`, `not-found.tsx`, `error.tsx` and `loading.tsx`, plus a root `src/app/not-found.tsx`. The not-found title is a React `<title>`, because Next doesn't apply `metadata` from not-found files. `src/app/page.tsx` is deleted.
- `src/app/providers.tsx`: `CommandPaletteProvider` replaces the TODO.
- Round 2: `not-found-state.tsx`, `app-shell.tsx` (session error), `(app)/error.tsx` and `status-message.stories.tsx` use `variant="primary"` for their action. The `user-menu.tsx` trigger gets `min-w-11`.
- `src/components/ui/dialog.tsx` (new) and `ui/command.tsx` (`CommandDialog`, `CommandGroup`, `CommandSeparator`).
- `src/styles/globals.css`: `--top-bar*` tokens and the `top-bar-scheme` utility.
- `deploy/nginx/routes/shell.conf` (new) and `routes/README.md`.
- Tests: `test/shell-nav.test.ts` and `test/shell.test.tsx` replace `test/page.test.tsx`. `e2e/shell.spec.ts` replaces `e2e/smoke.spec.ts`.
- Docs: `docs/FRONTEND.md` ("App shell" + token row), `docs/WEB.md` (`/` row, Login section), `docs/LOCAL_DEVELOPMENT.md` line 45, `docs/MIGRATION_PLAN.md` (Phase 3), `docs/ARCHITECTURE.md` (the stale "no .conf file yet" sentence), `frontend/README.md` (intro and the e2e section).

## Acceptance criteria
1. [x] Producción-only user on `/no-existe`: heading "Producción" and entry "Tablero", no other headings. Admin: four headings and ten links. Evidence: `PORT=5440 npx playwright test e2e/shell.spec.ts`, both tests pass.
2. [x] `Control+K`, typing "Inventario" and `Enter` ends on `/inventory`. Evidence: same spec, passes.
3. [x] `/no-existe` shows "Página no encontrada", the text and "Volver al inicio" → `/`, with the title "Página no encontrada". axe finds no violations in light or dark with the sidebar visible. Evidence: same spec, passes. The first run caught a light-mode contrast failure in the top bar, now fixed with `top-bar-scheme`.
4. [x] `/` lands the admin on `/ingest` and the Producción-only user on `/produccion`. `permissions: []` stays on `/` with "Sin permisos" and its text. "Cerrar sesión" sends `POST /api/auth/logout` and ends on `/login`. Evidence: same spec, passes. Vitest also covers the logout failure toast.
5. [x] At 375px the sidebar is hidden, and "Abrir menú" opens the drawer, which `Esc` closes, with focus back on the button. A collapsed sidebar at 1280px stays collapsed after a reload. Evidence: same spec, plus the Vitest `localStorage` test.
6. [x] `nav.ts` holds every entry and code with `legacy: true`, and `landingHref` follows the `NAV_ITEMS` order. Evidence: `npm run test -- --run` (`test/shell-nav.test.ts`).
7. [x] `registerCommands` is exported from `features/shell/index.ts`. A source shows under its heading only with its permission, and unregistering removes it. Evidence: `test/shell.test.tsx`, "registerCommands".
8. [x] `deploy/nginx/routes/shell.conf` has `location = / {` / `proxy_pass $front;` and no `proxy_set_header`. I read the file. `nginx -t` isn't available locally: the CI `nginx` job runs it.
9. [x] `npm run lint`, `typecheck`, `test -- --run` (23 files, 136 tests), `gen:api:check` and `build` all pass, with no boundaries violation.
10. [x] `npm run build-storybook && npm run storybook:a11y`: 237 passed, including every `Features/Shell/*` story in light and dark.
11. [x] `grep -rn "#[0-9A-Fa-f]\{3,6\}\b\|style={{" frontend/src/features/shell "frontend/src/app/(app)"` finds no matches (exit 1).
12. [x] `grep -n "shell.conf\|registerCommands\|Revisión" docs/FRONTEND.md docs/WEB.md docs/LOCAL_DEVELOPMENT.md deploy/nginx/routes/README.md` matches FRONTEND.md (Revisión under Ventas, registerCommands, shell.conf), WEB.md (lines 38 and 159) and routes/README.md. LOCAL_DEVELOPMENT.md now says "today `/login` and `/`".
13. [x] PR #215 has the "Review checklist" (6 points, each with how it was verified), "Improvements over the issue and the docs" with reasons, and the Assumptions.

## Validation
Round 2, after the review fixes:
- `npm run lint && npm run typecheck`: pass.
- `npx vitest --run`: 23 files, 136 tests pass.
- `PORT=5440 npx playwright test e2e/shell.spec.ts`: 12 passed (axe clean in light and dark with the yellow button).
- `npm run build-storybook && npm run storybook:a11y`: 237 passed.
- `bash factory/checks.sh`: pass (exit 0).

Round 1:
- `bash factory/checks.sh` (from the worktree): passes (exit 0). It runs ruff, mypy, pytest (724 passed; the DB tests skip here because Postgres isn't up on 5433), shell scripts and factory scripts.
- `cd frontend && npm run lint && npm run typecheck`: pass.
- `npx vitest --run`: 23 files, 136 tests pass.
- `npm run gen:api:check`: pass (no API change).
- `npm run build`: pass. Routes: `/` static, `/[...slug]` partial prerender, `/login`.
- `PORT=5440 npx playwright test e2e/shell.spec.ts`: 12 passed.
- `npm run build-storybook && npm run storybook:a11y`: 237 passed.
- Temporary Playwright checks (deleted afterwards): `scrollWidth <= clientWidth` at 375 and 1280, light and dark, with a long username, all pass. The screenshots are in the session scratchpad.
- Note: `test/boundaries.test.ts` timed out twice (the first `lintText` took 17 to 51 s) right after a `next build` and the Storybook build. It took 2.5 s once the machine was idle, and the full suite passed after that. It looked like local file-scan latency, not the code.

## UX audit
```text
# UX audit
Scope: frontend/src/features/shell/**, src/app/(app)/**, src/app/not-found.tsx, ui/dialog.tsx, ui/command.tsx, globals.css (top-bar tokens)
Profile: .ux-profile.md
Install root: .claude/skills/

## Hard gate
1 pass: no glassmorphism (the new dialog overlay is opaque bg-black/40 with no blur), no gradients, no caps eyebrows, no "→", no illustration.
2 pass: the palette is a dialog (a launcher, not an edit). Navigation is a drawer below lg.
3 n/a: no rename.
4 n/a: no destructive action (logout isn't destructive or reversible-sensitive).
5 pass: "Volver al inicio", "Reintentar", "Cerrar sesión", "Buscar", "Abrir menú", "Contraer/Expandir menú". Errors don't blame and say how to recover.
6 n/a: no form validation.
7 pass: the nav link's transition-colors was removed. Dialog and overlay use tw-animate fade/zoom with motion-reduce:animate-none.
8 pass: chrome, not a page. The status states are full-content states of the main area.
9 pass: scrollWidth == clientWidth at 375/1280 in both themes. The rail is gone below lg and the drawer holds the same destinations. Targets are 44px (h-11 / size-11 / min-h-11).
10 pass: screenshots at 375/1280 light/dark look finished. The sidebar is an L1 surface (surface + border-r), and the primary text is 14 to 16px.

## Visual
Screenshots: nf-{light,dark}-{375,1280}.png, rail-*-1280, drawer-*-375, palette-*, menu-*, long-*-{375,1280} (session scratchpad)
60-30-10: canvas ~65%, surface/ink chrome ~30%, yellow accent <5% (rule + active bar + focus ring)
Glyph / paint issues: none

## Domain skills
anti-slop | pass | no banned looks. The Sheet primitive's backdrop-blur is pre-existing and not changed here.
colour-palette | pass | single accent (brand-yellow), raised surfaces use ring-1/border, overlays only use shadow-lg
defaults | n/a | no selects or forms
empty-states | pass | no-permission is a permission-denied state with admin guidance (no action possible). The palette has "Sin resultados."
errors | pass | session error, page error and logout toast: ≤2 sentences with recovery
forms | n/a | no forms
icon-buttons | pass | collapse toggle, menu button and narrow user menu have Radix tooltips. ThemeToggle uses title, but it's an existing component the spec says to leave unchanged.
keyboard | pass | skip link, focus rings, the drawer and palette trap/Esc/restore (Playwright checks the drawer focus return), Ctrl/Cmd+K
labels | pass | palette input named by cmdk label "Buscar pantallas y acciones" + search icon; placeholder is a hint
loaders | pass (note) | layout-matched skeletons for the session and route loading, announced once. No 100ms debounce, same as the existing SkeletonBlock usage (heuristic).
motion | pass | durations 100/200 ms from the primitives, no layout animation
page-patterns | n/a | app chrome. No product page is added.
reduced-motion | pass | the new dialog has motion-reduce:animate-none. Meaning is never carried by motion.
spacing | pass | 4/8 grid (gap-1/2/3/4, p-3/4/6/8). Status text is max-w-md.
surfaces | pass | no destructive actions. Overlays restore focus (useReturnFocus on the palette, SheetTrigger on the drawer).
transitions | pass | overlays fixed, so siblings don't reflow
typography | pass | weights 400/500/600. 12px only for group headings and kbd hints.
verbs | pass | see gate 5
viewports | pass | see gate 9

## Fixes applied
- The top bar failed contrast in light mode (a nested `dark` class doesn't re-theme `:root`-resolved variables). I added top-bar tokens and the `top-bar-scheme` utility, and axe is now clean.
- Removed transition-colors from nav links (motion gate).
- Added tooltips to "Abrir menú" and to the narrow-screen user menu (icon-buttons).

## Unproven
- None of the hard rules. The palette's dialog content is outside #storybook-root, so the Storybook axe scan doesn't reach it. axe covers the shell page through Playwright only with the palette closed.
```

## Log
### Round 1
- Set up the worktree: `.venv` + `requirements-dev.txt`, `npm ci` in `frontend/`.
- Built the shell feature, the routes, the primitives, the nginx route, the tests, the stories and the docs from the spec.
- Fixed problems found while building:
  - A client hook in `commands.ts` broke the server import. The hook moved to `hooks/use-command-sources.ts`.
  - Next ignores `metadata` on not-found files, so the not-found files render a React `<title>`.
  - Fixed the top-bar contrast with tokens.
  - Removed a lint warning on `window.location.assign("/login")`, which the spec requires, with a commented disable.
- Ran `ux-audit` with screenshots at 375 and 1280 px, light and dark, and fixed its fails (see above).
- Opened draft PR #215. The PR body leaves out the "Generated with" line, per CLAUDE.md.

### Round 2
- review-ui (CHANGES):
  1. `not-found-state.tsx` "Volver al inicio" now uses `variant="primary"`.
  2. `app-shell.tsx` session-error "Reintentar" now uses `variant="primary"`.
  3. `(app)/error.tsx` "Reintentar" now uses `variant="primary"`.
  4. `status-message.stories.tsx` uses the primary variant too, so Storybook matches the page.
- From the review-ui notes: the user menu trigger has a 44px minimum width (`min-w-11`) on phones.
- review-code, review-security and review-ux: PASS with no findings. I acted on none of their notes: the palette axe coverage and ThemeToggle's `title` are already documented, and the spec says to leave ThemeToggle unchanged.
- Re-ran lint, typecheck, Vitest, the shell Playwright spec, the Storybook a11y scan and `factory/checks.sh`, and all pass. Pushed 56cb004.
