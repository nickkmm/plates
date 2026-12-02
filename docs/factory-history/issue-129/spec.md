# App shell for the signed-in Next pages

> Issue #129: Build the app shell: sidebar, top bar, theme toggle, command palette and error pages

## Summary
- Adds the shared shell for every signed-in Next page: a permission-filtered sidebar grouped by work area, a top bar (search, theme, user menu), a \`Ctrl+K\` / \`Cmd+K\` palette with a \`registerCommands\` API, and Spanish not-found, error, loading and no-permission pages.
- One file, \`features/shell/nav.ts\`, is the only navigation config. All ten entries are \`legacy\` (plain full-page links to today's Flask URLs), with *Revisión* added under *Ventas* as intake decided.
- \`/\` moves to Next (\`deploy/nginx/routes/shell.conf\`) and sends the user to their first permitted screen in the same order as Flask's \`landing_url()\`, or shows *Sin permisos*.
- Everything is client-side against \`/api/auth/me\` and \`/api/auth/logout\`, which already exist. There is no backend or schema change, so Playwright can stub the session with \`page.route\` on \`next dev\`.

## Context
**What the shell builds on (already merged in #122, #126 and #128):**
- \`frontend/src/app/providers.tsx\`: ThemeProvider (next-themes), QueryClientProvider, \`SessionProvider\`, NuqsAdapter, Toaster. It has a \`TODO(command palette)\` where the palette's provider goes (docs/FRONTEND.md, Rule 10, lists "the toast and command-palette providers" as app-wide).
- \`frontend/src/lib/auth/\`: \`useSession()\` (\`status\` is \`loading | authenticated | unauthenticated | error\`, plus \`user.username\` and \`permissions: ReadonlySet<string>\`), \`usePermission(code)\` and \`<Can permission>\`, all from \`@/lib/auth\`.
- \`frontend/src/lib/api/client.ts\`: the typed \`api\` client. A \`401\` triggers one refresh, and a refused refresh sends the browser to \`/login?next=...\` by itself (\`redirectToLogin\` in \`lib/api/login-redirect.ts\`, a full navigation). \`POST /api/auth/logout\` answers \`204\` and is in \`NO_REFRESH_PATHS\`.
- Shared composites: \`ThemeToggle\` (\`src/components/theme-toggle.tsx\`), \`KeyboardHint\` (\`src/components/keyboard-hint.tsx\`), \`SkeletonText\` / \`SkeletonBlock\` (\`skeleton-variants.tsx\`), \`EmptyState\`, \`PageHeader\`, and \`toastError\` (\`src/components/toast.ts\`).
- shadcn primitives in \`src/components/ui/\`: \`command.tsx\` (only \`Command\`, \`CommandInput\`, \`CommandList\`, \`CommandEmpty\`, \`CommandItem\`; there is no \`CommandDialog\`, \`CommandGroup\` or \`dialog.tsx\` yet), \`sheet.tsx\`, \`dropdown-menu.tsx\`, \`tooltip.tsx\`, \`button.tsx\`, \`skeleton.tsx\`. \`cmdk\` and \`lucide-react\` are already dependencies.
- The routes today: \`src/app/page.tsx\` is a placeholder ("INGSE Placas / La nueva interfaz está en construcción."), tested by \`test/page.test.tsx\` and \`e2e/smoke.spec.ts\`. App-level \`src/app/error.tsx\` ("No pudimos cargar esta página" / "Reintentar") and \`src/app/loading.tsx\` exist. There is no \`not-found.tsx\` and no \`(app)\` route group.
- Layer rules (\`frontend/eslint.config.mjs\`, \`eslint-plugin-boundaries\`): \`app → features → components → components/ui\`, and every layer may import \`lib\`. Features import other features only through \`index.ts\`.
- Logo: \`frontend/public/logo_ingse.png\`. Tokens: \`frontend/src/styles/globals.css\`. Project UX profile: \`.ux-profile.md\`.

**Flask behaviour the shell must match:**
- \`app/web/navigation.py\`: \`NAV_ITEMS\` holds the entries and their permission codes, in landing priority order: \`/ingest\` (orders.capture), \`/cuadre\` (cash_summary.view), \`/declaraciones\` (declarations.review), \`/produccion\` (production.view), \`/review\` (duplicates.review), \`/inventory\` (inventory.manage), \`/precios\` (pricing.manage), \`/customers\` (customers.manage), \`/usuarios\` (users.manage), \`/records\` (records.view). \`landing_url()\` returns the first entry the user may open.
- \`app/web/app.py\`, \`index()\`: \`/\` redirects to \`landing_url()\`, or renders \`no_permissions.html\` with a 403 when the user has no permission.
- \`app/web/templates/no_permissions.html\`: title "Sin permisos", text "Tu usuario no tiene permisos asignados. Pide a un administrador que te asigne un rol."
- \`app/web/templates/not_found.html\`: "Página no encontrada", "La página que buscas no existe o ya no está disponible.", link "Volver al inicio" to \`/\`.
- \`/cuadre\` with no \`desde\`/\`hasta\` shows today (\`app/cash_summary/routes.py\`), so "Cuadre de hoy" is \`/cuadre\`.
- Seeded roles (\`app/migrations/0015_roles_and_permissions.sql\`): \`production\` holds \`records.view\`, \`production.view\`, \`production.manage\` and \`production.deliver\`. A real production user therefore also sees *Pedidos*, which is why the Playwright test below stubs a user with only the Producción codes.

**Routing:** \`deploy/nginx/nginx.conf\` includes \`deploy/nginx/routes/*.conf\`. \`routes/login.conf\` (\`location = /login { proxy_pass $front; }\`) is the pattern to copy, and \`routes/README.md\` sets the rules (no \`proxy_set_header\`). Docs that name the routed paths: \`docs/WEB.md\` (route table row and the "Login" section), \`docs/LOCAL_DEVELOPMENT.md\` line 45 ("today \`/login\`"), \`docs/MIGRATION_PLAN.md\` (around line 236), \`deploy/nginx/routes/README.md\` and \`frontend/README.md\` ("Its first screen is the login page...").

**Tests:** Vitest + Testing Library in \`frontend/test/\` (\`page.test.tsx\` shows how to stub \`fetch\` for the session). Playwright in \`frontend/e2e/\` runs on \`next dev\` (\`playwright.config.ts\`) with \`@axe-core/playwright\`, and \`e2e/login.spec.ts\` shows the light/dark axe loop. The Storybook a11y scan (\`npm run storybook:a11y\`) runs axe on every story in light and dark.

**Design references (21st.dev, inspiration only; build with this repo's tokens and primitives):**
1. *Sidebar* by wensity, https://21st.dev/@wensity/components/sidebar: grouped sections with small group headings, a quiet active-item fill, the collapse button in the sidebar header and the user in the footer. Reference for the sidebar's hierarchy and its active state.
2. *Animated Sidebar* by starc007, https://21st.dev/@starc007/components/animated-sidebar: collapses to an icon rail on desktop and becomes a focus-managed sheet on mobile. Reference for the collapsed rail and the narrow-screen drawer (skip its animation flourishes).
3. *Command Palette* by infiniterraetincelle, https://21st.dev/@infiniterraetincelle/components/command-palette: Ctrl/Cmd+K trigger, grouped results, an Esc hint, a footer with key hints, an empty state, and a focus trap. Reference for the palette's layout and keyboard hints.
4. *Command Menu* by uvain, https://21st.dev/@uvain/components/command-menu-palette: built on \`cmdk\`, with keyword search, groups ("Go to", "Actions") and a shortcut per item. Reference for the group structure and how registered sources sit next to navigation.
5. *Not Found Page* by shaban, https://21st.dev/@shaban/components/not-found-page-1: a quiet centered message and one clear way back. Reference for the not-found and no-permission pages (one action, no illustration).

## Requirements
**Page pattern.** The shell is app chrome, not a page (page-patterns: "App chrome is not a page"). The shell adds no product page: \`/\` is a redirect, and the not-found, no-permission, error and loading pages are full-content **status states inside the shell's main area**: a heading, one line, and at most one action. Domain pages that later render inside the shell each name their own pattern.

1. **Routes.** Create the route group \`frontend/src/app/(app)/\` with thin files only:
   - \`layout.tsx\`, which renders the shell (from \`@/features/shell\`) around \`children\`.
   - \`page.tsx\` (\`/\`), the landing redirect (Requirement 7). Delete \`src/app/page.tsx\`.
   - \`[...slug]/page.tsx\`, which calls \`notFound()\`, so any unknown URL that reaches Next renders inside the shell.
   - \`not-found.tsx\`, \`error.tsx\` and \`loading.tsx\`, with the Spanish content of Requirement 8.

   Also add a root \`src/app/not-found.tsx\` with the same not-found content and no shell, as the fallback outside the group. Keep the root \`error.tsx\` and \`loading.tsx\`.
2. **Navigation config.** \`frontend/src/features/shell/nav.ts\` is the only navigation source. Each entry has \`id\`, Spanish \`label\`, \`href\`, \`permission\`, a lucide \`icon\`, and \`legacy: boolean\` (when true, \`href\` is today's Flask URL and the entry is rendered as a plain \`<a href>\`, a full-page load, never \`next/link\`). Groups in display order, all entries \`legacy: true\`:
   - *Ventas*: Punto de venta \`/ingest\` (orders.capture), Pedidos \`/records\` (records.view), Revisión \`/review\` (duplicates.review), Clientes \`/customers\` (customers.manage)
   - *Producción*: Tablero \`/produccion\` (production.view), Inventario \`/inventory\` (inventory.manage)
   - *Declaraciones*: Declaraciones \`/declaraciones\` (declarations.review)
   - *Administración*: Precios \`/precios\` (pricing.manage), Cuadre de caja \`/cuadre\` (cash_summary.view), Usuarios \`/usuarios\` (users.manage)

   The file also exports the landing priority as a list of entry ids in \`NAV_ITEMS\` order (ingest, cuadre, declaraciones, produccion, review, inventory, precios, customers, usuarios, records), with a comment that it mirrors \`app/web/navigation.py\`. It exports pure helpers: \`visibleNavGroups(permissions)\` (drops entries the user lacks and groups left empty) and \`landingHref(permissions)\` (the first permitted entry in priority order, or \`null\`). A later screen task flips its entry's \`legacy\` flag and \`href\`, and nothing else in the shell changes.
3. **Sidebar.** Groups with headings and the permitted entries only. Nothing renders while the session loads, except a skeleton. The active entry (its \`href\` matches the current pathname or is a prefix at a \`/\` boundary) is marked with \`aria-current="page"\` and a token-based style. The sidebar can collapse to an icon rail with a labelled toggle button. In the rail each entry keeps its accessible name and shows its label in a Tooltip. The collapsed state is stored in \`localStorage\` and restored after a reload. Read it after mount, as \`ThemeToggle\` does, so there is no hydration mismatch. Below the \`lg\` breakpoint (tablets and phones) the sidebar is hidden, and a menu button in the top bar opens the same navigation in the \`Sheet\` primitive from the left. The sheet traps focus, closes on \`Esc\` and on choosing an entry, and returns focus to the button. Touch targets are at least 44px.
4. **Top bar.** It holds:
   - the INGSE logo (\`/logo_ingse.png\`, with alt text);
   - a search trigger button labelled "Buscar" that shows the shortcut with \`KeyboardHint\` ("Ctrl K", or "⌘ K" on macOS, detected after mount) and opens the palette;
   - the existing \`ThemeToggle\`, unchanged;
   - a user menu (\`DropdownMenu\`) whose trigger shows the username from \`useSession()\`, with the item "Cerrar sesión". It calls \`api.POST("/api/auth/logout")\` and then does a full navigation to \`/login\` (\`window.location.assign\`). If the call fails, the user stays where they are and \`toastError\` says "No pudimos cerrar la sesión. Inténtalo de nuevo."
5. **Command palette.**
   - Opening and state: \`Ctrl+K\` and \`Cmd+K\` toggle it from anywhere in the shell, calling \`preventDefault\` so the browser's own shortcut doesn't fire. A \`CommandPaletteProvider\` in \`features/shell/context/\` (split open state and setter, memoized, with \`useCommandPalette()\` throwing outside the provider, the raw context not exported) is mounted in \`src/app/providers.tsx\` in place of the \`TODO(command palette)\`. The key listener and the dialog live in the shell only, so \`/login\` has no palette.
   - Dialog: built from \`cmdk\` through \`src/components/ui/command.tsx\`. Add \`CommandDialog\`, \`CommandGroup\` and \`CommandSeparator\` (and \`ui/dialog.tsx\`, which \`CommandDialog\` needs) the shadcn way, styled with tokens. The input has an accessible name. The empty result is "Sin resultados." The footer shows the move, open and close keys with \`KeyboardHint\`.
   - Groups: "Ir a" lists every nav entry the user may open, and choosing one navigates (a full page load for \`legacy\` entries, the router otherwise). "Acciones" holds "Nuevo pedido" → \`/ingest\` (orders.capture) and "Cuadre de hoy" → \`/cuadre\` (cash_summary.view), each shown only with its permission.
   - Registration API: \`registerCommands(source)\` is exported from \`features/shell/index.ts\` and returns an unregister function. A source has \`id\`, a Spanish group \`heading\`, an optional \`permission\`, and \`getCommands(query: string)\`, which returns (or resolves to) a list of \`{ id, label, href, legacy?, keywords? }\`. The palette shows each registered source's commands under its heading when the user holds its permission. A domain feature registers its sources from its own \`index.ts\` (through \`@/features/shell\`), without editing shell files. The registry is a small module-level store read with \`useSyncExternalStore\`. No source is registered in this task.
6. **Session states inside the shell.** While \`loading\`, or while \`unauthenticated\` (the API client is already redirecting to \`/login\`), the shell shows a skeleton and no navigation. On \`error\`, the main area shows "No pudimos cargar tu sesión." with a "Reintentar" button that refetches \`sessionKeys.me()\`.
7. **\`/\` landing.** \`(app)/page.tsx\` renders a client component from the shell feature that waits for the session, then:
   - with permissions, replaces the location with \`landingHref(permissions)\` (\`window.location.replace\` for legacy entries, so Back doesn't return to \`/\`);
   - with none, renders the no-permission state inside the shell: heading "Sin permisos", text "Tu usuario no tiene permisos asignados. Pide a un administrador que te asigne un rol."

   The target comes only from \`nav.ts\`, never from the URL.
8. **Status pages (Spanish, tokens only, light and dark).**
   - not-found: \`<title>\` and heading "Página no encontrada", text "La página que buscas no existe o ya no está disponible.", link "Volver al inicio" to \`/\`.
   - \`(app)/error.tsx\`: the same copy as the existing \`src/app/error.tsx\` ("No pudimos cargar esta página", "Revisa tu conexión e inténtalo de nuevo.", "Reintentar"), and it logs the error without showing it.
   - \`(app)/loading.tsx\`: a skeleton of the content area, announced once as loading (reuse the skeleton variants).
9. **Component structure.** Keep presentational and connected components apart (Rule 3). For example: a presentational \`SidebarNav\` (groups, active href, collapsed), \`TopBar\`, \`UserMenu\`, \`CommandPaletteView\` and \`StatusMessage\`, with connected wrappers that read \`useSession\` and the context. One component per file, each under about 150 lines. Hex colors and inline styles are not allowed. The public API goes through \`features/shell/index.ts\`.
10. **nginx.** Add \`deploy/nginx/routes/shell.conf\` with a header comment and exactly one block, \`location = / { proxy_pass $front; }\`, with no \`proxy_set_header\`.
11. **Tests.**
    - Vitest in \`frontend/test/\`: \`visibleNavGroups\` (an admin gets all four groups; a user with only \`production.view\` and \`inventory.manage\` gets *Producción* only; empty groups are dropped); \`landingHref\`, which follows \`NAV_ITEMS\` order (all permissions → \`/ingest\`; the seeded production role → \`/produccion\`; only \`records.view\` → \`/records\`; none → \`null\`); \`registerCommands\` registers, filters by permission and unregisters; the shell's \`Ctrl+K\` opens the palette; "Cerrar sesión" posts to \`/api/auth/logout\` and then navigates to \`/login\`; the sidebar's collapsed state persists in \`localStorage\`.
    - Replace \`test/page.test.tsx\` and \`e2e/smoke.spec.ts\`, whose placeholder page is gone.
    - Add Playwright \`frontend/e2e/shell.spec.ts\`. It runs on \`next dev\` and stubs \`GET /api/auth/me\` (and \`POST /api/auth/logout\`) with \`page.route\`, so it needs no backend. Skip it when \`E2E_BASE_URL\` is set, as the smoke test did. It covers Acceptance criteria 1 to 4.
    - Add a Storybook story for each presentational shell component, in each state: sidebar expanded, collapsed, with one group, and empty; palette with results, empty, and with a registered group; user menu; the not-found, no-permission and error states.
12. **Docs.**
    - \`docs/FRONTEND.md\`, "App shell": add *Revisión* to *Ventas*; name \`features/shell/nav.ts\` as the single config with its \`legacy\` flag and landing order; describe \`registerCommands\` and the "Ir a" and "Acciones" groups; state that \`/\` and unknown Next URLs render in the shell.
    - \`deploy/nginx/routes/README.md\`: list \`shell.conf\`.
    - \`docs/WEB.md\`: the \`/\` row in the route table and the routing sentence that names \`login.conf\`, saying \`/\` is now served by Next and Flask's \`index\` is no longer reached through the proxy.
    - \`docs/LOCAL_DEVELOPMENT.md\` line 45: "today \`/login\`" becomes \`/login\` and \`/\`.
    - \`docs/MIGRATION_PLAN.md\`: the routing note near line 236.
    - \`frontend/README.md\`: the intro sentence and the smoke-test note under "End-to-end tests".
13. **PR description.** It has the "Review checklist" (the 6 points of docs/FRONTEND.md, "Mandatory review", each with how it was verified) and the list of improvements over the issue and the docs, each with its reason, or "none". It records the decisions in Assumptions below.

## Acceptance criteria
1. A user whose stubbed \`/api/auth/me\` returns only \`production.view\`, \`production.manage\` and \`production.deliver\`, on an unknown URL such as \`/no-existe\`, sees a sidebar with the heading "Producción" and the entry "Tablero", and no "Ventas", "Declaraciones" or "Administración" heading. An admin (all 13 codes) sees all four headings and all ten entries. Verify: \`cd frontend && npx playwright test e2e/shell.spec.ts\`.
2. On a shell page, pressing \`Control+K\` opens the palette. Typing "Inventario" and pressing \`Enter\` navigates the browser to \`/inventory\`. Verify: the same Playwright spec (it asserts the URL ends in \`/inventory\`).
3. \`/no-existe\` shows the heading "Página no encontrada", the text "La página que buscas no existe o ya no está disponible." and a "Volver al inicio" link to \`/\`. An axe scan of that shell page, with the sidebar visible, has no violations in both \`colorScheme: "light"\` and \`"dark"\`. Verify: the same Playwright spec.
4. Visiting \`/\` as the admin lands on \`/ingest\`. As the production-only user it lands on \`/produccion\`. With \`permissions: []\` it stays on \`/\` and shows the heading "Sin permisos" and "Tu usuario no tiene permisos asignados. Pide a un administrador que te asigne un rol." Choosing "Cerrar sesión" in the user menu sends \`POST /api/auth/logout\` and ends on \`/login\`. Verify: the same Playwright spec.
5. At a 375px viewport the sidebar is hidden, and the top bar's menu button opens the navigation drawer, which closes with \`Esc\`. After collapsing the sidebar at 1280px and reloading, it is still collapsed. Verify: Playwright in \`e2e/shell.spec.ts\`, or the Vitest tests named in Requirement 11.
6. \`frontend/src/features/shell/nav.ts\` contains every entry and permission code listed in Requirement 2, each with \`legacy: true\`. \`landingHref\` follows the \`NAV_ITEMS\` order of \`app/web/navigation.py\`. Verify: \`cd frontend && npm run test -- --run\` (the nav tests in Requirement 11).
7. \`registerCommands\` is exported from \`frontend/src/features/shell/index.ts\`, and a registered source's commands show in the palette under its heading only for a user with its permission. Verify: \`npm run test -- --run\`.
8. \`deploy/nginx/routes/shell.conf\` contains \`location = / {\` with \`proxy_pass $front;\` and no \`proxy_set_header\`. Verify: read the file. The \`nginx\` job of \`.github/workflows/test.yml\` passes \`nginx -t\`.
9. \`cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run gen:api:check && npm run build\` all pass, with no boundaries violation.
10. \`cd frontend && npm run build-storybook && npm run storybook:a11y\` passes, with the new shell stories included in light and dark.
11. \`grep -rn "#[0-9A-Fa-f]\{3,6\}\b\|style={{" frontend/src/features/shell frontend/src/app/\(app\)\` finds nothing.
12. The docs in Requirement 12 mention \`shell.conf\` or \`/\` being served by Next, and \`docs/FRONTEND.md\` lists *Revisión* under *Ventas* and describes \`registerCommands\`. Verify: \`grep -n "shell.conf\|registerCommands\|Revisión" docs/FRONTEND.md docs/WEB.md docs/LOCAL_DEVELOPMENT.md deploy/nginx/routes/README.md\`.
13. The PR description has the "Review checklist" section (6 points, each with how it was verified) and the improvements list (or "none"), each with its reason.

## Out of scope
- Any domain screen, and flipping any entry's \`legacy\` flag.
- Search sources for plates, orders or customers, and any registered source at all (only the API).
- Changing Flask: \`app/web/navigation.py\`, \`index()\`, \`_nav.html\`, \`no_permissions.html\` and \`not_found.html\` stay as they are. Flask pages keep their own tab bar.
- Any \`/api\` endpoint, \`openapi.json\` or \`schema.d.ts\` change, and server-side session fetching (\`getServerApi\`) for the shell.
- A *Registros* entry separate from *Pedidos*, extra palette actions beyond the two named, per-user sidebar customisation, breadcrumbs and notifications.
- Changing \`ThemeToggle\`, the login screen, or \`factory/checks.sh\` / \`factory/config.json\`.

## Assumptions
- **Pedidos is \`/records\` (records.view).** Today's "Registros" tab is the orders list, and docs/FRONTEND.md calls that screen "Orders (\`/records\` today)", so no separate *Registros* entry is needed.
- **Unknown URLs render inside the shell** (\`(app)/[...slug]\` → \`notFound()\`). With every entry legacy, this and the no-permission state are the only places the shell is visible, and it is what the Playwright criteria test against. In production only \`/\` reaches Next, so this changes nothing for users.
- **The landing redirect is client-side.** The session already lives in the client (\`SessionProvider\`), the legacy targets need a full page load anyway, and it lets Playwright stub \`/api/auth/me\`. The cost is a brief skeleton before the redirect.
- **The no-permission state answers HTTP 200, not Flask's 403.** A client-rendered state can't set the status, and the API still enforces every permission.
- **Acceptance criterion 1 uses a stubbed Producción-only user.** The seeded \`production\` role also holds \`records.view\` and so also sees *Pedidos* (in *Ventas*). That is correct parity, but it isn't the issue's literal "only Producción entries".
- **The palette provider goes in \`providers.tsx\` (as docs/FRONTEND.md, Rule 10, and the existing TODO say), but its listener and dialog live in the shell,** so the login screen gets no palette.
- **The sidebar switches to a drawer below \`lg\` (1024px)**, so workshop tablets in portrait and landscape get the drawer, and the expanded sidebar is kept for desktop widths.
- **Collapsed state key:** a single \`localStorage\` boolean (for example \`shell.sidebar-collapsed\`), per browser like the theme.
- **Logout failure keeps the user on the page with a toast,** rather than navigating to \`/login\` with live cookies, which would leave a session that looks closed but isn't.
