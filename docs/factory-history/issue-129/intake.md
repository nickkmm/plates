DECISION: ACCEPT
RISK: medium
SURFACES: ui, security
RESCOPED: no

## Summary
- Accepted the app shell for the signed-in Next pages as one PR: sidebar, top bar, command palette, `/` landing, and Spanish not-found, error and no-permission pages.
- The pieces it needs are already in place from #122, #126 and #128: the session and permissions (`lib/auth`), `Can`/`usePermission`, `ThemeToggle`, `KeyboardHint`, the shadcn `command` and `sheet` primitives, and `POST /api/auth/logout`.
- One gap is filled: today's "Revisión" screen (duplicates review, `duplicates.review`) is missing from the issue's groups. It goes under *Ventas* so that no screen becomes unreachable.
- Risk is medium because the shell routes `/` to Next in production and decides what each user can see and open.

## Scope
Build:
- **Navigation config**: one config file is the only source of navigation. Groups and entries: *Ventas* (Punto de venta, Pedidos, Revisión, Clientes), *Producción* (Tablero, Inventario), *Declaraciones*, *Administración* (Precios, Cuadre de caja, Usuarios). Each entry has a Spanish label, its permission code (the same codes as `NAV_ITEMS` in `app/web/navigation.py`), and a `legacy` flag with today's Flask URL. While the flag is set, the entry is a plain full-page link. All entries are legacy for now, and each screen task turns its own flag off later.
- **Sidebar**: shows only the entries the user's permissions allow, and a group with no visible entries is hidden. It marks the active item. It can be collapsed, and the collapsed state is remembered across reloads. On narrow screens and tablets it becomes a drawer.
- **Top bar**: a search trigger that opens the palette and shows the shortcut with `KeyboardHint`, the existing theme toggle, and a user menu with the username and *Cerrar sesión*. *Cerrar sesión* calls `/api/auth/logout` and then goes to `/login`.
- **Command palette** (`cmdk`), opened with `Ctrl+K` / `Cmd+K`: navigation to every entry the user may open, plus the actions "Nuevo pedido" (point of sale) and "Cuadre de hoy" (today's cash summary), each shown only with its permission. It also gets a small `registerCommands` API, exported through each feature's `index.ts`, so later domain tasks can add search sources without editing the shell.
- **`/`**: redirects to the first entry the user may open, in the same priority order as `landing_url()` (the `NAV_ITEMS` order), so users land where they do today. A user with no permissions sees the Spanish no-permission page, with the same text as `no_permissions.html`. An unauthenticated user goes to `/login`.
- **App-level pages** in Spanish: `not-found` (parity with `not_found.html`), `error` and `loading`.
- **Routing**: `deploy/nginx/routes/shell.conf` sends exactly `/` to Next, following `login.conf`.
- **Tests**: Playwright tests for acceptance criteria 1 to 3, with axe in light and dark mode, plus Storybook stories for the shell components. The PR description includes the "Review checklist" and the list of improvements.

Left out, as the issue says: domain screens, and the plate, order and customer search sources.

## Why
The issue is detailed and matches the "App shell" section of `docs/FRONTEND.md`. Its dependency (#128, login) is merged, and the frontend already has what the shell builds on: `lib/auth/session-provider.tsx`, `can.tsx`, `theme-toggle.tsx`, `keyboard-hint.tsx`, `ui/command.tsx`, `ui/sheet.tsx` and the `/api/auth/logout` endpoint. The work is mostly new files in a new feature folder plus one nginx route, so it fits in one PR. The only thing the issue missed is the Revisión entry from `NAV_ITEMS`, and parity with `landing_url` settles that.

## Questions
