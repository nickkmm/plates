# Front end: architecture, UX and visual identity

Status: **proposal**, part of [`MIGRATION_PLAN.md`](MIGRATION_PLAN.md).
The skeleton and tooling exist in `frontend/` (see
[`frontend/README.md`](../frontend/README.md)); the first domain screen,
customers, is built, and the others are pending.

Today every screen is a Jinja template with its own inline `<style>` block,
so there is no shared component, the same table or notice looks slightly
different on each page, and every validation error needs a full page round
trip. The Next.js front end replaces that with one component library and
one set of interaction patterns used by every screen.

## Stack

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js (App Router), TypeScript `strict` | Server Components for read-heavy pages, file-based routing, layouts |
| Styling | Tailwind CSS with the design tokens below | Tokens as utility classes; no per-page CSS |
| Base components | shadcn/ui (Radix primitives), copied into `src/components/ui/` | Accessible (focus, keyboard, ARIA) out of the box, and the code is ours to theme |
| Server state | TanStack Query + the client generated from the OpenAPI contract | Caching, refetch, optimistic updates, typed end to end |
| Tables | TanStack Table | Sorting, filtering, column visibility, row selection |
| Forms | React Hook Form + Zod | Field-level validation before submit; schemas generated from the contract where possible |
| URL state | `nuqs` | Filters, tabs and search live in the URL: shareable, survive refresh, back button works |
| Command palette | `cmdk` (shadcn `Command`) | Global `Ctrl+K` search and actions |
| Toasts | `sonner` | Success messages with **Undo**, non-blocking errors |
| Drag and drop | `dnd-kit` | Production board |
| Component catalog | Storybook | Every shared component documented and reviewed in isolation |
| Tests | Vitest + Testing Library (components), Playwright (end to end), `axe` (accessibility) | |

## Folder structure

Organized by domain, mirroring the back end:

```
frontend/src/
  app/                          routes only: thin pages that compose features
    (auth)/login/page.tsx
    (auth)/password-reset/page.tsx       ask for a reset link
    (auth)/set-password/page.tsx         set the password from a link
    (account)/account/password/page.tsx   forced password change, no shell
    (portal)/layout.tsx         portal shell: top bar, Mi pedido, Enviados, no sidebar
    (portal)/portal/page.tsx    portal user's home: the open pedido
    (portal)/portal/sent/       the sent pedidos; [id]/ is one of them
    (app)/layout.tsx            app shell: sidebar, top bar, command palette
    (app)/orders/new/page.tsx   point of sale
    (app)/orders/page.tsx
    (app)/orders/duplicates/page.tsx
    (app)/production/page.tsx
    ...
  features/                     one folder per domain
    orders/
      api/                      query keys + hooks (useOrders, useCreateOrder)
      components/               OrderForm, PlateLinesEditor, OrderSummary, ...
      hooks/
      schemas.ts                Zod schemas
      index.ts                  the feature's public API
    production/
    customers/
    ...
  components/
    ui/                         shadcn primitives: Button, Input, Select, Sheet,
                                AlertDialog, Checkbox, DropdownMenu, Skeleton,
                                Table, Tooltip, ...
    (shared composites)         DataTable, FilterBar, SidePanel, PageHeader,
                                EmptyState, StatusBadge, ConfirmDialog,
                                Skeleton variants, KeyboardHint, Toaster and
                                toast helpers, Plate, ThemeToggle,
                                MoneyInput, PlateInput, Combobox,
                                DateRangePicker, FileDropzone, SignaturePad
  lib/
    api/
      schema.d.ts               generated types (never edited by hand)
      client.ts                 browser client: X-Requested-With, token refresh
      errors.ts                 ApiError and unwrap
      login-redirect.ts         redirect to /login with a safe next
    auth/                       session from /api/auth/me: SessionProvider,
                                useSession, usePermission, <Can>, homePath,
                                useHomeGuard, useLogout
    format.ts                   COP currency, money fields, dates (dd/mm/yyyy,
                                America/Bogota), plate numbers
    dates.ts                    today in Bogota and the date range presets
  styles/globals.css            design tokens
```

Directory names (and therefore URLs) are English, per the repo's naming rule;
everything the user reads on screen is Spanish.

### Rules

1. **Dependency direction:** `app` → `features` → `components` → `components/ui`.
   Never the other way. A feature imports another feature only through its
   `index.ts`. Enforced with `eslint-plugin-boundaries`, so a violation fails CI.
2. **`components/ui` knows nothing about the business.** No API calls, no
   Spanish copy, no domain types.
3. **Presentational vs. connected components.** A component either fetches
   data (through a feature hook) or renders props, not both. Presentational
   components are the ones in Storybook.
4. **One component per file, under ~150 lines.** Bigger means it should be
   split.
5. **No inline styles and no one-off colors.** Only tokens.
6. **Query keys from a factory** per feature (`orderKeys.list(filters)`,
   `orderKeys.detail(id)`), so invalidation after a mutation is precise.
7. **Every route has `loading.tsx` (skeleton) and `error.tsx`.** No blank
   screens, no raw stack traces.
8. **Permissions in one place:** `<Can permission="orders.create">` and a
   `usePermission` hook read the permissions from `/api/auth/me`. The
   sidebar and the actions hide what the user can't do; the API still
   enforces it.
9. **Formatting in one place:** currency, dates and plate numbers always go
   through `lib/format.ts`, which shows Colombia time and reads a
   timestamp without an offset as UTC, the way the API stores it. A plate number is always shown with the `<Plate>`
   component, which takes the plate type and looks like the real plate:
   yellow for `PARTICULAR` types, a slightly gray white (`#E4E4E0`, so it
   stands apart from the white of the interface) for `PÚBLICO` types, green with white
   text for `REMOLQUE`. The color is derived from the type in one function,
   `plateStyle(type)` in `src/components/plate-style.ts`, never chosen per
   screen. It ignores case and accents and checks, in order: `REMOLQUE`
   (green), `PUBLICO` (gray white), `PARTICULAR` or `ORNAMENTAL` (yellow;
   `ORNAMENTAL` is yellow until the owner says otherwise). Any other type,
   empty included, gets the `unknown` kind: a neutral style from the
   themeable tokens (`muted` background, `foreground` text), so it never
   passes for a real plate class. The type is also given as text (tooltip and
   accessible name), so the color is never the only cue.
10. **No prop drilling: React Context for shared client state.** A value
    that many components at different depths need is provided once and read
    with a hook, never passed down through components that don't use it:
    - App-wide providers in `src/app/providers.tsx`: `SessionProvider`
      (current user and permissions from `/api/auth/me`, behind
      `useSession` / `usePermission` / `<Can>`), `QueryClientProvider`, the
      toast and command-palette providers.
    - Feature-scoped providers for a screen's own state: e.g.
      `OrderDraftProvider` (lines, totals, payment of the point-of-sale
      order being typed, read by the line editor, the summary and the
      shortcuts), `PortalPedidoProvider` (the customer's open pedido) and
      the production board's filters and selection.
    - Each context lives in its feature (`features/<domain>/context/`),
      exports a `Provider` and a `useX()` hook that throws when used outside
      it, and is never imported directly as `XContext`.
    - Server data is **not** put in Context: it stays in TanStack Query
      (already shared through its cache) and URL state stays in `nuqs`.
      Context holds client state only, so it doesn't duplicate or go stale
      against the server.
    - Split a context when parts change at different rates (state vs.
      dispatch, or one context per concern) and memoize the provider value,
      so a keystroke in one field doesn't re-render the whole screen.
    - If shared client state outgrows Context (many independent slices,
      frequent updates), the next step is a small store (`zustand`), decided
      per case.
11. **User data is fetched client-side only.** The `access_token` cookie is
    on `Path=/api`, so the browser never sends it with a page request: no
    server component or route handler fetches user data. It goes through the
    browser client (`src/lib/api/client.ts`) and TanStack Query, which
    refresh an expired token on the 401.
12. **No useEffect.** Derive values while rendering, react to the user in
    the event handler, and fetch through TanStack Query. ESLint
    (`frontend/eslint.config.mjs`) refuses `useEffect` and
    `React.useEffect`; the files that used it before the rule are listed in
    `frontend/eslint.use-effect-legacy.mjs` until they are rewritten, and the
    list only shrinks.

### Shared list components

Every list screen is built from the same composites in `src/components/`
(each with its stories in Storybook). They are presentational: they fetch
nothing, hold no server data and carry no domain words or types; every
string is a prop, with a generic Spanish default where one makes sense
("Buscar", "Limpiar filtros", "Columnas", "Cancelar", "Deshacer").

- **DataTable** (`components/data-table`): generic over the row type, takes
  TanStack Table column definitions (`createDataTableColumnHelper<Row>()`)
  and `data`. Sorting by header (with `aria-sort`), a column menu
  (`enableColumnVisibility`), row selection with select-all
  (`enableRowSelection`, `onSelectedRowsChange`), `onRowClick` on click and
  `Enter`, and the `loading` (skeleton rows), `empty` and `error` slots.
  Sorting, selection and column visibility work on their own or controlled
  through props (`sorting` + `onSortingChange`, ...), so a screen can bind
  them to the URL. Sorting is client-side, with no virtualization: 1 000 rows
  sort in about 0.1 s.
- **Narrow screens: horizontal scroll.** The table scrolls horizontally
  inside its own container (the page never scrolls sideways) and keeps its
  columns, alignment and sorting; there is no stacked "card" layout per
  screen. The container is also the vertical scroller (at most 70% of the
  viewport height by default), which is what keeps the header sticky.
- **FilterBar** and **SidePanel** take all their state from props: the
  search text, the active-filters flag and `onClear`; `open` and
  `onOpenChange`. The screen binds them to `nuqs`, so filters and the open
  item live in the URL. The side panel opens from the right (full width on
  narrow screens), traps focus, closes on `Esc` and returns focus to what
  opened it, without moving the list behind. The search input and the
  clear button are 44px tall, so the filter controls a screen passes as
  `children` are 44px tall too (`h-11`; a `SelectTrigger` needs
  `data-[size=default]:h-11`, which overrides its 32px default).
- **StatusBadge** takes a `tone` (`neutral`, `success`, `warning`,
  `danger`, `info`) and the visible `label`; each screen maps its own
  statuses to a tone. It is plain text beside a `StatusSign`, a small road
  sign whose shape changes with the tone (ring, circle with a check, diamond
  with "!", octagon, blue square), with no background. `sign={false}` drops
  the sign where the label is not a state (a normal delivery date, "Del
  sistema"). An order's production status uses `ProductionProgress` from
  `features/production` instead: four stops, the current one drawn as its
  `ProductionSign`, the steps done as coloured dots and the rest gray, plus
  "paso 3 de 4" for screen readers.
- **ConfirmDialog** is only for destructive actions: its description says
  exactly what is lost, focus starts on Cancel, and it stays open (with
  `loading`) until the screen closes it. Focus returns to what opened it,
  unless `focusOnClose` names another element (the opener was removed by
  the confirmed action).
- **Toasts:** one `Toaster` (`components/toaster.tsx`, themed with the
  tokens) is mounted in `src/app/providers.tsx`. Success messages go
  through `toastSuccess(message, { undo: { onUndo } })`, which adds the
  "Deshacer" button for reversible actions, or with
  `{ link: { label, href } }`, a link that opens in a new tab; errors
  through `toastError`.
- **PageHeader**, **EmptyState** (one line and one optional action),
  **Skeleton variants** (`SkeletonText`, `SkeletonTableRows`,
  `SkeletonBlock`, announced once as loading) and **KeyboardHint** (one
  `<kbd>` per key, also inside a Tooltip) complete the set.

### Shared form components

The fields screens build their forms from, in `src/components/`, each with
its stories in Storybook. Like the list components they are presentational
(no API call, no domain words or types, every string a prop with a neutral
Spanish default) and work with React Hook Form: the value and `onChange`
are the field's, and `onBlur`, `ref`, `name`, `id`, `disabled` and the
`aria-*` props reach the `<input>`. Their main controls are 44px tall.

- **MoneyInput**: the value is `number | null`, whole pesos, `null` while
  empty (so a required field can tell "not typed" from 0). It shows the
  thousands dots while typing (`formatMoneyInput` in `lib/format.ts`, the
  same grouping as `formatCurrency`; `parseMoney` reads it back), accepts
  only digits (no cents, no sign) and keeps the caret on the same digit.
- **PlateInput**: the value is a string, always normalized by
  `normalizePlate` (`lib/format.ts`): uppercase, no whitespace and **no
  dashes**, one step further than the back end's `clean_plate`, which
  removes only whitespace. `validate(value)` returns the error message or
  `null`; the message shows under the field (`aria-describedby`,
  `aria-invalid`). A valid value is also drawn as `<Plate>` with
  `plateType`, unless `preview` is false (a screen that validates on blur
  uses it to draw only complete plates). Plate formats, plate types and their messages belong to the
  feature that passes `validate`, never to `components/`.
- **Combobox** (`components/combobox`): generic over the option type;
  the screen passes `search(query) => Promise<Option[]>`,
  `getOptionLabel` / `getOptionValue`, `value` / `onChange` and `label`.
  The search is debounced (`debounceMs`, 300 by default) and a response to
  an older query is dropped. `createLabel` with `onCreate` adds an item that
  creates what was typed. Arrows move, `Enter` picks, `Esc` closes. With
  `errorText`, a search that rejects shows it and hides both the list and the
  create item, so a failure never looks like "Sin resultados". `id`, `error`,
  `required` and `onBlur` (focus left with the list closed) make it a form
  field like the others.
- **SuggestInput** (`components/suggest-input.tsx`): a text field with a list
  of suggestions (`suggestions`, best first, matched without accents) that
  still accepts any text. The suggestion equal to what was typed comes first,
  and the list closes once the field holds one. `Enter` picks only while an option is active, and
  then marks the event as handled.
- **DateRangePicker**: the value is `{ from, to }` with date-only
  `YYYY-MM-DD` days (both included) or `null`, shown as
  `dd/mm/yyyy - dd/mm/yyyy`. The presets are props (`label` and
  `range(today)`); `lib/dates.ts` has `todayInBogota()` and the usual
  ranges (`todayRange`, `yesterdayRange`, `thisWeekRange` from Monday,
  `thisMonthRange` from the 1st), all on the Bogota calendar whatever the
  machine's time zone. The calendar (shadcn `Calendar`, `react-day-picker`)
  starts weeks on Monday.
- **FormField** (`components/form-field.tsx`): a label, its control and,
  under it, the control's error, or its `hint` while there is no error (one
  slot: the error replaces the help line). `errorIdOf(id)` and
  `hintIdOf(id)` give their ids, and `describedByOf(id, error, hint)` the
  control's `aria-describedby`. `required` adds a `*` to the label, hidden
  from screen readers, so the control also needs `aria-required`. Inventory,
  users and the point of sale build their forms with it.
- **FileDropzone**: a file is dropped or chosen (click, `Enter` or
  `Space`); `accept` (MIME types and extensions) and `maxSizeBytes` refuse
  the rest with a message under the zone (`role="alert"`) built from those
  props. Accepted files go to `onFile` (or `onFiles` with `multiple`). It
  uploads nothing: the screen uploads and passes `progress` (0 to 100),
  shown as a progress bar with the file name. `compact` draws it as one row,
  for a screen where the file is the secondary way in.
- **SignaturePad**: a handwritten signature drawn with a finger, a stylus
  or the mouse on a canvas (pointer events, `touch-none`, backing store
  scaled by `devicePixelRatio`). The screen passes every string, with no
  defaults: `label` (above the pad), `clearLabel` (the clear button,
  *Borrar firma*) and `description` (the help line under it and the
  canvas's text alternative). `onChange(isEmpty)` fires only when the pad
  turns empty or not; `disabled` blocks drawing and the clear button. The
  `ref` handle has `toPng()` (a `Blob` of type `image/png`), `clear()`
  (works even while disabled) and `isEmpty()`. On screen the ink is the
  `foreground` token, repainted when the theme changes; the PNG is always
  dark ink `#141414` on white, whatever the theme. A resize keeps the
  drawing: the strokes are stored as points and repainted with one scale on
  both axes, so the signature is never distorted.

## UX principles

Drawn from point-of-sale and operations software that solves the same
problems: Shopify POS and Square (order entry, order manager with
New / In progress / Ready views), Odoo Manufacturing and Shop Floor (production
kanban cards), Linear (keyboard-first, command palette), and common
data-table guidance (persistent filter bar, saved filters, confirmed bulk
actions).

1. **Fewer steps for the frequent task.** The point of sale and the
   production board are used all day; every click saved there matters more
   than anywhere else.
2. **Keyboard-first, touch-friendly.** Every frequent action has a shortcut,
   shown in tooltips and in the command palette so people learn them. Touch
   targets are at least 44px for tablets in the workshop.
3. **Validate while typing, not after saving.** Plate format, duplicate
   plates and duplicate order numbers are checked as the field is filled,
   with the message next to the field.
4. **Undo instead of "are you sure?"** for reversible actions (advancing an
   order, resolving a duplicate). Confirmation dialogs only for destructive
   ones (deleting an order), and they say exactly what will be lost.
5. **Stay in context.** Details open in a side panel over the list instead
   of a new page, so the list position and filters are kept.
6. **Every state designed:** loading (skeleton), empty (with the next
   action), error (what happened and what to do), success (toast).
7. **The screen tells the truth now.** Production and declaration lists
   refresh on window focus and every 30 seconds, so a screen left open in
   the workshop is current.
8. **Accessibility: WCAG 2.2 AA.** Visible focus ring, labels on every field,
   contrast checked against the tokens.

## Screens

### App shell

The shell is `src/features/shell/`, rendered by `src/app/(app)/layout.tsx`
around every signed-in Next page.

- **Sidebar:** *Inicio* (`/`) first, outside the groups, for every user who
  can open at least one screen and active only on `/` exactly; then the
  entries grouped by work area instead of today's flat row of tabs:
  *Ventas* (Punto de venta, Pedidos, Pedidos de clientes, Revisión, Clientes), *Producción*
  (Tablero, Inventario), *Declaraciones*, *Administración* (Precios, Cuadre
  de caja, Usuarios). It shows only what the user's permissions allow and
  drops a group left empty, marks the active entry (`aria-current="page"`;
  when several match, only the one with the longest `href`: *Revisión*, not
  *Pedidos*, on `/orders/duplicates`, see `activeNavEntry` in `nav.ts`),
  and collapses to an icon rail whose state is kept per browser in
  `localStorage` (`shell.sidebar-collapsed`). Below the `lg` breakpoint
  it is hidden and the top bar's menu button opens it in a drawer.
  *Declaraciones* shows how many wait for review, in a small chip (on the
  icon in the rail, and in its tooltip) and in the accessible name
  ("Declaraciones, 3 por revisar"). The count comes from
  `usePendingDeclarationCount()` (`@/features/declarations`) and refreshes
  every 30 s; an entry asks for one with `countLabel` in `nav.ts`.
  *Pedidos de clientes* shows its own ("2 por atender"), from
  `useCustomerPedidosToAttend()` (`@/features/customer-pedidos`).
- **One navigation config:** `src/features/shell/nav.ts` holds every entry
  (Spanish label, `href`, permission code, icon) and is read by the sidebar,
  the palette and *Inicio*, and every entry opens through `next/link`. A
  link whose `href` is data or belongs to another feature is an `AppLink`
  (`@/features/shell`): the Next router for an href under a nav entry, and
  a plain `<a>` (a full page load) for one under none, such as an `/api`
  download (`isFullPageHref`).
- **Who gets the shell:** `homePath(session)` (`lib/auth/home-path.ts`)
  is where a signed-in user belongs: `/account/password` while
  `must_change_password` is set, else `/portal` for a portal user (`/me`
  has a `customer`), else `/` for staff. `useHomeGuard(home)` sends anyone
  else to their own home with `router.replace`, so the page they were kept
  out of stays out of history. The shell calls `useHomeGuard("/")`: a portal
  user or a user with a pending change sees only its skeleton (no sidebar,
  palette, user menu or page, and no staff API request, the declarations
  count included) while the URL is replaced, whatever staff URL they opened
  (`/orders`, an unknown one, or the `next` of the login).
- **Landing:** every sign-in without `next` lands on `/`, which is *Inicio*
  (below), or "Sin permisos" for a user who can open no screen. The file also
  holds `LANDING_ORDER`, the one source of the landing order: the first
  screen after *Inicio* (`landingItem`), linked from it when it has no block
  for the user.
- **Top bar** (`components/top-bar.tsx`, shared with the portal shell;
  `ink-800` with light text in both themes, the
  `top-bar-*` tokens): the logo (its `homeHref`, `/` here), "Buscar" (opens the palette, with the
  shortcut), the theme toggle and the user menu with "Cerrar sesión", which
  calls `POST /api/auth/logout` (`useLogout`, `lib/auth`), removes the
  point-of-sale draft and then loads `/login`.
- **Command palette (`Ctrl+K` / `Cmd+K`):** "Ir a" lists *Inicio* and every entry the
  user may open and "Acciones" holds "Nuevo pedido" and "Cuadre de hoy", each
  behind its permission. Searching a plate, order number or customer comes
  from the domains: a feature adds a group with
  `registerCommands({ id, heading, permission?, getCommands(query) })` from
  its own `index.ts` (imported from `@/features/shell`), without editing
  the shell; `getCommands` returns, or resolves to, a list of
  `{ id, label, href, keywords? }`, the group shows under its
  heading only to users with its permission, and the call returns the
  function that removes it. The first source is the orders one
  (`OrderCommandSource` in `features/orders`, mounted in `(app)/layout.tsx`
  so it works from every page; see "Orders (`/orders`)"). The palette's open state is
  `CommandPaletteProvider` in `src/app/providers.tsx`; its shortcut and
  dialog live in the shell, so `/login` has none.
- **Routes:** `/` and any unknown URL
  that reaches Next (`(app)/[...slug]`) render inside the shell, the latter
  as "Página no encontrada". `/account/password` is the `(account)`
  group and `/portal` the `(portal)` group, both outside the staff shell
  (below). The not-found, no-permission, error and loading
  states are full-content states of the shell's main area: a heading, one
  line and at most one action.

### Inicio (home dashboard) (`/`)

`src/features/dashboard/`, a Dashboard / Overview page: read-only, no filters,
and every block links to the screen where the work is done. One request,
`GET /api/dashboard` (`useDashboard()`), again every 60 s and on window
focus; a failed refresh keeps the last data.

| Block | Permission | Content |
|---|---|---|
| *Pedidos hoy*, *Placas por entregar* | `records.view` or `production.view` | today's orders against yesterday's; the plates of the undelivered orders |
| *Entregas vencidas* | `production.view` | undelivered orders with a delivery date before today, linking to `/production?overdue=true` |
| *Caja de hoy* | `cash_summary.view` | today's `GET /api/cash-summary` total and its orders |
| *Producción* | `production.view` | the orders of each step as one route of four signs, each linking to `/production?status=<status>` |
| *Requiere atención* | `production.view`, `declarations.review`, `customer_pedidos.review`, `duplicates.review` or `inventory.manage` | overdue deliveries, declarations to review, customer pedidos to attend, possible duplicates, doubtful data and low láminas, each only when there is something to do |
| *Actividad reciente* | `records.view`, `production.view`, `declarations.review`, `customer_pedidos.review` or `pricing.manage` | the 10 newest events of the sources the user may see |
| *Placas registradas* | `records.view` | plates registered on each of the last 14 days |
| *Láminas* | `inventory.manage` | the stock of each category against its threshold |

- **Permissions:** the API leaves out what the user may not see.
  `visibleBlocks()` (`blocks.ts`) mirrors its rules only to know which
  skeletons and errors to show. A user whose screens have no block (only
  `orders.capture`, for example) sees the greeting and "Ir a <screen>", and
  no request is made.
- **Thresholds:** a lámina is low strictly under `LOW_STOCK_THRESHOLDS`
  (`app/inventory/service.py`), 50 for every category. The bar is full at the
  threshold: there is no maximum stock to measure against.
- **Chart:** 14 bars in plain SVG with the tokens, no chart library: one
  series doesn't justify a dependency. Widths are percentages and heights are
  pixels, so the text is 12 px on every screen. It is one tab stop: the arrow
  keys, `Home` and `End` move between bars, each with its value and date as
  accessible name and tooltip. *Ver como tabla* shows the same days as a table.
- **States:** each block has its own skeleton, its own error with
  *Reintentar* and its own error boundary, so one that fails leaves the
  others on screen. An attention `kind` the front end doesn't know is skipped.
- **Layout:** the KPIs on top, then two columns from `lg` (production,
  attention and activity; chart and láminas). With blocks for only one
  column, it takes the full width.

### Point of sale (`/orders/new`)

Reference: Shopify POS and Square checkout. The screen is
`src/app/(app)/orders/new/` and `src/features/orders/`, for
`orders.capture`. nginx sends `/orders/new` to Next (`pos.conf`) and answers
the old `/ingest` with a 301 that keeps its query string, and `/ingest/pdf`
with a 301; the menu's *Punto de venta* and the palette's "Nuevo pedido"
open it, and on it only *Punto de venta* is the active menu entry (the
longest matching entry, so *Pedidos* stays off).

- **Layout** (form pattern, page variant): the form on the left (*Pedido*,
  *Cliente*, *Placas*, set apart by hairlines, not cards) and a sticky
  **summary** on the right (customer, payment method, lines, total, *Guardar
  pedido*, *Descartar borrador*). Below `xl` it is one column and a sticky
  bottom bar keeps the total and *Guardar pedido* in reach; `scroll-margin`
  keeps it off the focused field.
- **One owner of the typed values:** a reducer (`draft-reducer.ts`) behind
  `OrderDraftProvider` (`context/order-draft-context.tsx`), not React Hook
  Form, because the lines, the customer and the totals depend on each other.
  Each part has its own context, so typing in the header doesn't render the
  lines. Server data (tariffs, the stored customer, lookups) stays in
  TanStack Query. `draft-schema.ts` is the Zod shape of the draft and
  `validate-draft.ts` what it has to meet to be saved.
- **Draft kept locally** (`draft-storage.ts`, key `orders.draft`): saved
  400 ms after the last change and at once when the page is hidden or left.
  It holds personal data, so it carries the user id and a format version, and
  a draft of another user, of another version or unreadable is deleted
  without being shown. It also keeps its source: none, a file, or a
  declaration with its id and exempt plates. It is removed by a save, by *Descartar borrador* and
  by logging out and loading another source, through
  `lib/order-draft-storage.ts`; its event drops a pending write, which would
  bring the draft back. An expired session keeps it. Raise `DRAFT_VERSION`
  when the shape changes.
- **Date:** today in Bogotá until someone picks one, read again when saving,
  so a draft left overnight isn't dated yesterday. A file whose date can't
  be read leaves it blank, so it is asked for.
- **Customer:** the combobox searches `GET /api/customers?q=`; a failed
  search says so and offers no creation. *Crear cliente nuevo* opens the
  fields inline, and a name that only differs from a found customer in case
  or accents chooses that customer. Nothing is created until the order is
  saved. A stored value is locked, because an order never overwrites it, and
  is still sent; the save waits for the stored customer. A new one may take a
  company in *Pertenece a* (`ParentCustomerField`): its document is then
  optional when the company has one, and a button offers the name with the
  company's in front (`memberName`). A stored one shows its company and who
  it is billed to.
- **N.º de pedido:** `GET /api/orders/settings` says whether the API assigns
  it, and the form waits for that answer (`OrderSettingsGate`: the skeleton,
  or the error with *Reintentar*). When it does, the field is read-only, "Se
  asigna al guardar", with "Número en el documento: 4130" under it when a
  file had one. The save sends no number, the toast names the assigned one,
  the focus goes to *Fecha* and *Reemplazar* is never offered. If the API
  refuses the number or the replacement, the settings are read again.
- **Plate lines** (`line-rules.ts` mirrors `app/shared/normalize.py` and
  `_build_rows`): six types, each with only its own fields. `Enter` in a text
  field, `Alt+N` and *Agregar placa* add a line and focus its plate. *Ciudad*
  suggests the list of `GET /api/orders/cities` and the API refuses a city
  outside it, and a
  nationwide plate type gets an editable `COLOMBIA`. *Valor* is the tariff
  until someone types a price. A loaded line may have no plate type yet: an
  empty required select, with no format example, format error or tariff, and
  the save asks for it ("Elige el tipo de placa."), since the API would skip
  the line.
- **Total** (`totals.ts`): price times quantity, without *Pedido anulado* and
  *Placa anulada*; a blank price counts as the tariff, which is what the save
  stores. Lines with no price at all are left out and counted in one line.
- **Early warnings:** an exact, debounced `GET /api/orders?plate_number=` or
  `?order_number=` shows "Ya está en el pedido 4127" under the field, with a
  link in a new tab for `records.view`. They block nothing, and a failed
  lookup is silent: the save checks again.
- **Saving** (`hooks/use-save-order.ts`): one request at a time. A
  `409 order_number_exists` or `duplicate_plates` opens a dialog whose
  confirmations add up within one attempt and are forgotten on cancel.
  `409 customer_document_exists` opens the same dialog, where *Usar este
  cliente* selects the stored customer and saves again, and *Pertenece a
  <company>* creates the person under the company, with the name it shows.
  *Reemplazar* asks again, naming every order it deletes and its plates,
  counted at that moment; without the count it can't be confirmed. A `400`
  goes under its field (`lines.<i>` to that line) and anything else to one
  banner at the top. Every failure keeps what was typed.
- **Shortcuts:** `Ctrl+Enter` saves, `Alt+N` adds a line, `/` opens the
  customer search. They do nothing while a dialog, a list or the palette is
  open.
- **Prefill** (`hooks/use-prefill.ts`, `draft-from-api.ts`): *Cargar pedido*,
  at the top, takes one PDF or `.xlsx` up to 12 MB (`FileDropzone`), and
  `?declaration_id=<id>` (*Crear pedido* of `/declarations`) loads that
  declaration; both go through `POST /api/order-drafts`. The source is read
  first (the zone and *Guardar pedido* wait, "Leyendo el archivo", no
  percentage) and replacing a draft with anything in it is asked only then.
  `customer_id` selects the stored customer; the draft's values only fill its
  gaps. The banner says where the data came from (the declaration's number
  links to it for `declarations.review`) and takes the focus; each notice
  with a `field` is a warning under that field (`aria-describedby`) until
  the field changes, and the rest are listed in the banner. A refused file
  (wrong type, too big, unreadable, `413`, `403`, network) says why next to
  the zone and touches nothing. Once settled, `declaration_id` leaves the
  URL with a replace, so a reload never overwrites the edits; a network
  failure keeps it and offers *Reintentar*, and a stored draft already
  linked to it is kept without a request. An attended or unusable
  declaration shows the API's message, with the attending order linked for
  `records.view`; an unknown or malformed id says "No encontramos esa
  declaración…". The declaration's plates show no "Ya está en el pedido".
- **Declaration on save:** the save sends `declaration_id`; a
  `409 declaration_unusable` keeps everything typed, shows the same banner
  and unlinks the declaration ("Si guardas de nuevo, el pedido queda sin
  declaración."). A save that attends one says so in its toast and refreshes
  the declarations queries.
- **Customer pedido:** `?customer_pedido_id=<id>` (*Crear pedido* of
  `/customer-pedidos`) follows the same path as `?declaration_id=`, load, URL,
  banner, `409 customer_pedido_unusable` and save included. What differs
  between the two sources (error code, texts, query key, id sent) is in
  `draft-links.ts`. The banner names the P-number and links to the pedido for
  `customer_pedidos.review`. *Reemplazar* is not offered, because the API
  refuses it for these orders.
- **Listos para entregar** (`components/ready-orders-section.tsx`,
  `ready-order-list.tsx`, `api/use-ready-orders.ts`): in the summary column,
  between the summary and the save buttons, for `production.view` and
  `production.deliver` together. Once a stored customer is chosen it lists
  that customer's `ready` orders, oldest first, through
  `GET /api/production-orders?status=ready&customer_id=<id>` (the exact
  customer, never a name match): "Pedido <n.º>", its plates as in the board
  card and *Entregar* (accessible name "Entregar pedido <n.º>"), which opens
  the board's `DeliveryPanel`. Hidden entirely without a stored customer (no
  request), for a new customer and when the list is empty; loading shows the
  heading and two skeleton lines, and a failed load one line with
  *Reintentar*. It keeps its own state (the query and the open order), never
  touches the draft and never saves the order; the delivery's invalidation of
  `productionKeys.all` removes the row and *Deshacer* brings it back. The page
  pattern stays the form, page variant: the section is a component of the
  summary column and the delivery a slide-over.

- **Siigo** (phase 8, last; [`SIIGO_INTEGRATION.md`](SIIGO_INTEGRATION.md)):
  the order number becomes read-only ("Se asigna al guardar"); payment method includes
  cards, with the receiving account for transfers and a due date for
  credit; the receipt-type and receipt-number fields go away because
  the receipt or invoice is created in Siigo from the order.

### Production (`/production`)

Reference: Odoo Manufacturing kanban and Shop Floor, Square's order views.
The board is `src/app/(app)/production/` and `src/features/production/`,
for `production.view` (a signed-in user without it gets "Sin permiso para
esta pantalla"). nginx sends `/production` to Next and answers the old
`/produccion` with a 301, and the old Flask order detail `/produccion/<id>`
with a 301 to `/production?order=<id>`, the order panel.

- **Pattern:** Kanban / Board, with the list as a view mode of the same page.
  `PageHeader` "Producción" with the view switch (*Tablero* / *Lista*) and
  *Pantalla grande*.
- **Board** with one column per state (*Por realizar*, *En realización*,
  *Lista para entregar*, *Entregada* limited to today, the API's default),
  each with the number of cards it holds after filtering. Columns stay when
  empty, with one line ("Sin pedidos en realización"; "Ningún pedido coincide
  con los filtros" while a filter is on). Below `lg` they scroll sideways
  with snap inside their own container; the page never does.
- **Card:** the N.º de pedido (a link to `/production?order=<id>` that keeps
  the other params and opens the order panel with no page load; plain text
  on the wall display; the card itself is not a
  link), the customer (truncated, full text as tooltip), up to three plates
  through `<Plate>` and "y N placas más" (a plate without a number shows its
  type), a delivery-date badge (`danger` "Vencida, dd/mm/yyyy" before today
  in Bogotá, `warning` "Hoy, dd/mm/yyyy", neutral later, none without a
  date) and "Con declaración" when a declaration is linked.
- **Steps:** the card's button makes the next step ("Empezar realización",
  "Marcar lista para entregar"); on a ready order "Entregar" opens the
  `DeliveryPanel` and never posts an `advance`. Dragging (`@dnd-kit/core`,
  a mouse from anywhere on the card, touch and keyboard from its grip handle
  "Mover pedido <n.º>", Spanish screen-reader announcements, arrows move one
  column) to the next column makes the same step, to the previous column the
  step back; any other drop puts the card back. The card's menu ("Más
  acciones del pedido <n.º>") holds "Devolver a <estado anterior>", the
  keyboard path for a step back. Undoing a delivery first asks with
  `ConfirmDialog` ("Anular entrega"), since it voids the signed delivery,
  and its toast has no *Deshacer*. Buttons, menu and drag show only for the
  steps `mayAdvance` / `mayUndo` allow (`features/production/steps.ts`, equal
  to `may_advance` / `may_undo`); a `production.view`-only user sees the
  board read-only.
- **Moves:** `useMoveOrder()` posts `events` with the status the user saw.
  The card moves at once in every cached list and moves back on an error,
  whose message is a toast; a `409` also refetches the lists. On success
  "Pedido <n.º> pasó a <estado>" offers *Deshacer* (the opposite step).
- **Freshness:** `useProductionOrders(filters)` refetches every 30 s and on
  window focus.
- **URL state** (`nuqs`): `order` (the open order panel), `view` (`board` by default, or `list`), `q`
  (the always-visible search by order number or plate), `customer`, `from`
  and `to` (the delivery-date range), `status` (one step), `overdue=true`
  (undelivered with a delivery date before today; it wins over `status`) and
  `display=wall`. The filters apply to both views. `status` and `overdue`
  are set by links (*Inicio*), with no control to choose them: the active one
  shows as text with a button to remove it, and *Limpiar filtros* clears it. "Filtros" shows the customer field and the
  `DateRangePicker`; it starts open when the URL holds one of them.
- **Client state:** `ProductionBoardProvider`
  (`features/production/context/`) holds what is not server data nor URL
  state: whether the filters are shown, the selected order (the one whose
  `DeliveryPanel` is open, or the delivery waiting for its confirmation)
  and the card being dragged, as three contexts (state, setters, drag).
- **List view:** `DataTable` with N.º de pedido, Cliente, Placas, Entrega
  (the card's badge), Declaración and Estado (`ProductionProgress`); a click or
  `Enter` on a row opens the order panel.
- **Order panel** (`?order=<id>`, over the board or the list, not on the
  wall display): `OrderDetailPanel({ orderId, open, onClose })`, a
  `SidePanel` "Pedido <n.º>" with the customer as description, loaded with
  `useProductionOrder` (skeleton, "No encontramos este pedido" with *Cerrar*
  on a 404, the error with *Reintentar* otherwise). Closing it (X, `Esc`,
  *Cerrar*) clears `order`; a reload or a shared link reopens it. Sections:
  the production progress ("Pedido anulado" when a plate is voided) and the order
  data (Fecha, Cliente, Fecha de entrega, Referencia del cliente, Guía,
  Observaciones, Recoge; "Sin dato" when missing); **Placas**, every plate
  with Tipo, Placa (a range shows both plates), Cantidad, Ciudad, Material,
  Motivo, Marca del vehículo and Placa anulada, voided ones marked
  "Anulada", in a frame that scrolls sideways; **Historial**, oldest first,
  a step back marked "Devolución"; one **Declaración #<id>** per linked
  declaration (declarant, the cédula photos and each ownership card with its
  data, a `danger` badge for `PÉRDIDA` and its photos; "Descargar PDF" only
  for `declarations.review` on an approved one); and **Entrega** once
  delivered (who received it, when, who delivered it and the signature on a
  white surface, or "Entregado sin firma (antes de la firma digital)"). The
  photos are `PhotoThumbnail`s (`src/components/`): a lazy thumbnail that
  opens the full-size photo in a dialog with zoom (*Alejar*, *Acercar* and
  *Restablecer*, or `-`, `+` and `0`, from 100 to 300 %; the photo scrolls
  inside its frame) and "Abrir en una pestaña nueva".
  The footer has the card's steps (`mayAdvance` / `mayUndo`): *Entregar*
  closes the panel and opens the `DeliveryPanel` (one sheet at a time) and
  undoing a delivery asks first; `production.view` alone sees no buttons.
- **Wall display** (`?display=wall`, a bookmarkable URL): the board in a
  full-viewport layer over the shell (no sidebar, no top bar), with larger
  type and plates (`<Plate size="lg">`), read-only, refreshing every 30 s
  even while the tab is in the background; "Salir de pantalla grande" (or
  `Esc`) returns.
- **Delivering requires the recipient's signature** (see
  [`MIGRATION_PLAN.md`](MIGRATION_PLAN.md), "Delivery signature").
  *Entregar* opens a panel with the plates, *Nombre de quien recibe*,
  *Documento* (optional) and a large signature box; *Confirmar entrega* is
  enabled only with a name and a signature. Built tablet-first: the box is
  at least 200px high and full width, uses pointer events (finger, stylus
  and mouse) with `touch-action: none` so drawing never scrolls the page,
  scales for high-density screens, and has *Borrar firma*. One
  `<SignaturePad>` component (in `components/`, presentational, exports a
  PNG) is shared by the board, the order panel and the point of sale. The
  toast after delivering offers *Deshacer*, which voids the delivery.
- **Delivery panel.** `features/production` exports
  `DeliveryPanel({ orderId, open, onClose })`, a `SidePanel` that loads the
  order (`useProductionOrder`), shows its number, customer and non-voided
  plates, prefills *Nombre de quien recibe* from the order's `received_by`,
  and holds *Documento* and the `<SignaturePad>`; *Confirmar entrega* sits in
  the footer. `useDeliverOrder()` posts the multipart `/delivery` request,
  writes the delivered order into the cache, refetches the production and
  order queries, and shows "Pedido <n.º> entregado" with *Deshacer* (an
  `undo` event from `delivered`). A `409` refetches the order and the panel
  shows "Este pedido ya no está listo para entregar. Estado actual:
  <estado>." with *Confirmar entrega* disabled; a `400` puts each message
  under its field. The panel closes once delivered. The board, the order
  panel and the point of sale mount it.

### Orders (`/orders`)

Reference: Square Order Manager, data-table guidance. Built in #153 in
`features/orders` (route `src/app/(app)/orders`), on the orders
API (`WEB.md`, "Orders endpoints"); `records.view` opens it, and without it
the screen says "Sin permiso para esta pantalla".

- **URL state** (`url-state.ts`, `nuqs`): `q` (the search, debounced),
  `from` / `to` (the order date), `customer`, `company` (sent as
  `company_id`), `payment_method`,
  `status` (sent as the API's `production_status`), `order` (the open
  panel) and `lookup` (the *Buscar por archivo* panel, written `?lookup=1`;
  `true` reads as on too). A reload or a shared link restores the filters and the panel.
  `orderQuery` in `schemas.ts` maps them to `GET /api/orders`, empty values
  left out.
- **Toolbar:** the search ("Buscar por N.º de pedido o placa"), *Filtros*
  (Cliente, Empresa, which keeps the whole group and is hidden while no
  customer belongs to another, Fecha with the presets Hoy, Esta semana and Este mes, Forma de
  pago and Estado, each select with an "all" option; open when the URL holds
  one), *Exportar a Excel* (a plain `<a download>` to
  `/api/orders/export.xlsx` with the same filters) and *Limpiar filtros*,
  which keeps the open panel.
- **Table:** Fecha, N.º de pedido (link-coloured, the row's affordance),
  Cliente (the person and, after a `·`, its company, with a "Posible
  duplicado" badge), Ciudad, Placas and Total
  (right-aligned), Forma de pago and Estado (`ProductionProgress`). A click or
  `Enter` on a row opens its panel. Loading, error with *Reintentar*, "Todavía
  no hay pedidos" and the filtered empty with *Limpiar filtros* stay in the
  table frame. The line under it counts the orders, or says that only the 50
  newest are shown (the API's default limit; there is no pagination, the
  export has them all).
- **Panel** (`SidePanel`), read mode: "Pedido <n.º>", the date, the
  production progress and "Anulado"; the point-of-sale fields that have a value;
  Cliente, with *Empresa* and *Se factura a* for a member; Placas, one row per plate with `<Plate>` (or the type), its range,
  type, city, quantity, unit price ("Sin tarifa" when unpriced) and the flags
  as text badges; Totales; Producción, the status changes oldest first, with
  "Ver en Producción" (`/production?order=<id>`) for `production.view`; Entrega
  when delivered (the signature image when there is one); and Declaración,
  linked to `/declarations?declaration=<id>` for `declarations.review`.
- **Panel actions** (built in #154): the read-mode footer shows each action
  only with its permission: *Eliminar pedido* (`records.delete`, destructive,
  on the left), *Editar* (`orders.capture`) and *Entregar*
  (`production.deliver`, only on an order "Lista para entregar"). A user with
  none of them sees no footer. They wrap at 375 px.
- **Edit mode** (client state of the panel, not in the URL): *Editar* turns
  the body into a React Hook Form + Zod form (`order-edit-schema.ts`,
  `OrderEditForm`; its fields read their ids and the saving state from
  `OrderEditProvider`) prefilled from the order: Pedido (Fecha, not after
  today in Bogota; N.º de pedido; Solicitado por, with customer names as
  suggestions but any text accepted; Orden anulada, one switch for the whole
  order), Pago (Tipo and N.º de comprobante, Forma de pago, Fecha de pago),
  Despacho (Guía, Referencia del cliente, Fecha de entrega, Responsable de
  despacho, Quien recibe, Observaciones) and Placas, one row per plate (Tipo,
  Cantidad, Placa and Hasta through `PlateInput` and `validatePlate`, Ciudad
  with suggestions, Motivo, Marca, Placa anulada, and "Tarjeta: <licencia>"
  under a number linked to an ownership card). A saved plate's Valor is
  text; *Agregar placa* adds a new row whose type prefills an editable Valor
  from the tariff (blank takes the tariff on save). *Quitar* asks first with
  `ConfirmDialog` on a saved plate (it is deleted on save) and not on a new
  one; focus moves to the next row or *Agregar placa*. A saved reposición
  batch of N > 1 offers *Separar en N placas*: N rows of one, the first with
  the saved id, the others new with its type, city, motivo, marca and unit
  price, so the total does not change. *Guardar cambios* sends the whole
  order to `PUT /api/orders/{id}` (`toOrderUpdate`, rows in screen order);
  the answer replaces the panel's order, the list and the production
  queries refetch, the toast says "Pedido <n.º> guardado" and the panel goes
  back to read mode. A 400 `invalid_fields` shows each message under its
  field (`lines.<i>` is row i) and focuses the first; the rest, and any
  other failure, go in one banner at the top, and the edits are kept.
  *Cancelar* drops the edits; closing the panel with changes asks first
  ("¿Descartar los cambios?").
- **Entregar** opens the production `DeliveryPanel` (from
  `@/features/production`, unchanged) in place of the order panel, one sheet
  at a time, with `?order=` kept; when it closes, the order panel shows
  again, with the Entrega block and its signature after a delivery.
- **Eliminar pedido** asks with `ConfirmDialog` ("¿Eliminar el pedido
  <n.º>?", "Se eliminará el pedido 4127 con sus 3 placas.", "con su placa."
  or ". No tiene placas.", from `plate_count`), then sends
  `DELETE /api/orders/{id}`: on 204 (or 404, already gone) the panel closes,
  the list refetches and the toast says "Pedido <n.º> eliminado", with no
  *Deshacer*; a 409 or any other failure shows its message in a banner at
  the top of the panel.
- **Buscar por archivo** (built in #155): the header button sets `?lookup=1`
  and opens a `SidePanel` titled "Buscar por archivo" over the list, with no
  page load (`PlateLookupPanel` owns `usePlateLookup`, a `POST
  /api/plate-lookups` with the multipart `file`, which saves nothing and
  invalidates no query; `PlateLookupBody` and `PlateLookupResults` render
  props). The body: one help line, "Sube un pedido para ver si sus placas ya
  están en otro pedido. No se guarda nada."; the `FileDropzone` of the point
  of sale (PDF o Excel, 12 MB); while the request runs the zone is disabled
  and a status line with the spinner says "Buscando las placas"; then the
  result, under the zone, so another file replaces it. The result is one line
  naming the file ("Se revisaron 3 placas de pedido-4130.pdf.", "Se revisó 1
  placa de …") and a table with Placa (`<Plate>` in the neutral style: the
  API gives no type), Pedidos (one line per order holding the plate: the
  link-styled button "Pedido 4127", then the date and the customer, each on
  a line of its own so nothing wraps around a separator; "Sin
  pedido" when none) and Producción (each order's production progress on its
  line). A pedido with no plates says "El archivo no tiene placas para
  revisar. Sube otro pedido." An error shows the API's message under the zone
  (a network failure `NETWORK_MESSAGE`, a 413 the 12 MB message) and clears
  the result; the next result clears the error. A click on an order sets
  `?order=<id>` and keeps `lookup`: the order panel shows in its place, one
  sheet at a time, and closing it brings the lookup back with its last result
  (the panel stays mounted; the result is never in the URL).
- **Palette:** `OrderCommandSource`, mounted once in `(app)/layout.tsx`,
  registers the "Pedidos" source (`records.view`): from 3 characters it asks
  `GET /api/orders?q=&limit=8` and each result ("Pedido 4127, TRANSITOS
  SAS") opens `/orders?order=<id>`.
- **Redirects:** `/records`, `/records/<id>` and the old
  edit page `/records/<id>/edit` answer 301s to `/orders` and
  `/orders?order=<id>` (`deploy/nginx/nginx.conf`, copied in
  `next.config.ts` for `next dev`). The search by file is the *Buscar por
  archivo* panel, and the old Flask `/records/search-pdf` answers a 301 to
  `/orders?lookup=1`. No Flask route is left under `/records`.
- **Follow-ups:** from phase 8,
  payments and a **Siigo** block in the panel (transfer `CC-100-…` state with
  *Reintentar*, and *Facturar en Siigo* with a preview of the receipt or
  invoice), and an *Envíos a Siigo* list (admin) of the transfers that are
  pending or failed, with *Reintentar*.

### Duplicates review (`/orders/duplicates`)

Reference: inbox-style triage (list on the left, item on the right). The
screen is `src/app/(app)/orders/duplicates/` and `src/features/duplicates/`,
for `duplicates.review` (a signed-in user without it gets "Sin permiso para
esta pantalla" and makes no plates request). It reads and writes through
`/api/plates` (`docs/WEB.md`, "Plates endpoints"). nginx sends
`/orders/duplicates` to Next and answers the old `/review` with a 301.

- **Pattern:** Split Pane, laid out like `/declarations`: the list on the left
  and the open plate on the right; below `lg` one at a time, with *Volver a la
  lista*.
- **URL state** (`nuqs`): `plate`, the open plate. Nothing opens by itself on
  arrival. An id outside the queue says "Esta placa ya no está en la
  revisión" with *Elegir otro caso*. `case`, the open doubtful-data case (one of the
  two at a time), and `type`, the *Tipo de caso* filter.
- **Doubtful data:** the cases of `/api/review-cases` follow the plates in the
  same list, each with its kind, value, date and customer. The open case says
  what is wrong, shows its hint and its orders or customers, and offers
  *Corregir* (inline form), *Está bien así*, *Dejar para después* (goes last),
  *Eliminar pedido* (`records.delete`) and *Unir a …* (`customers.manage`).
  Deleting and merging ask first and name what is lost. A decision opens the
  next case; a correction stays while the case is still listed. Texts and
  rules are in `cases.ts`.
- **List:** the API's order, with the count ("3 casos por revisar"): the
  plate (or "Sin número"), its order, date and customer, and *Anulada*. It
  refetches every 30 s and on window focus. An empty queue is "No hay nada
  por revisar".
- **Comparison:** the flagged plate beside one match, one row each for type,
  quantity, city, order, date and customer; a row that differs says
  "Diferente" on a tint. With several matches, "Coincidencia 1 de 3" and two
  buttons reach every one; with none, the plate is shown alone and the three
  actions still work.
- **Actions:** *No es duplicado* (`N`) saves at once and its toast offers
  *Deshacer*, which puts the plate back and opens it. *Editar* (`E`) turns the
  plate into an inline form (*Tipo*, *Placa*, *Cantidad*, *Anulada*) that sends
  `is_voided` and only the other fields that changed, so an old type or
  number never blocks a save; saving always takes the plate out of the queue.
  *Eliminar* (`Supr`) asks first, naming the plate and its order, and has no
  *Deshacer*.
- **Next plate:** after an action the list is refetched and the plate that
  followed opens, skipping any that left the queue (a delete can clear the
  flag of the last match), else the first one left (`nextPlateId` in
  `schemas.ts`). The focus goes to its row, or to the pane below `lg`.
- **Errors:** a plate that no longer exists (`404`) gets a toast and the
  review moves on; any other failure shows the API's message and keeps the
  plate open and the form's values. Field errors go under their field.

**Lessons.**

- A form over a list that refetches keeps the record it started from in state:
  the row may change or leave the list while someone is typing.
- A mutation that stays pending until the list is fresh and the next item is
  chosen needs no extra guard against a double click.

### Declarations (`/declarations`)

Reference: approval queues and support inboxes (list on the left, item on
the right). The review is `src/app/(app)/declarations/` and
`src/features/declarations/`, for `declarations.review` (a signed-in user
without it gets "Sin permiso para esta pantalla" and makes no declarations
request). It reads and writes through `/api/declarations` (`docs/WEB.md`,
"Declaration review endpoints"). nginx sends `/declarations` to Next and
answers the old `/declaraciones` with a 301, and the old detail
`/declaraciones/<id>` with a 301 to `/declarations?declaration=<id>`.

- **Pattern:** Split Pane. `PageHeader` "Declaraciones" with one line of
  help, the stage tabs, the `FilterBar` (search and *Motivo*), then the
  compact list on the left and the open declaration on the right. Below
  `lg` the list is full width, and opening a row shows the declaration full
  width with *Volver a la lista*; the page never scrolls sideways.
- **URL state** (`nuqs`): `stage` (`to_review` by default,
  `awaiting_notarization`, `ready`, `attended`, `rejected` or `all`),
  `reason` (`all` by default, `loss` or `deterioration`), `q` (written
  300 ms after the last keystroke) and `declaration` (the open one, kept
  when the tab or a filter changes).
- **Tabs:** *Por revisar*, *Falta autenticación*, *Lista para pedido*,
  *Atendidas*, *Rechazadas* and *Todas*, links with `aria-current` and the
  API's count, which ignores the search and the reason.
- **List:** number, date, declarant and `acting_as`, up to two plates through
  `<Plate>` (coloured by `cards.plate_types`) and "+N", the reasons per card
  (`PÉRDIDA` with an icon and weight, not only colour), the stage badge, the
  flags with the cards that have them and, once attended, the order with its
  production status. Up and Down open the previous or next row; `Enter`
  moves the focus to the declaration. It refetches every 30 s and on window
  focus.
- **Detail:** the header, the hold summary ("Retenida por 1 de 2 tarjetas",
  with a link to each held card), *Declaración*, *Declarante*, *Archivos*
  (signature, notarized PDF, cédula photos, the ZIP), one section per
  ownership card (the explanation of each flag while pending, its data,
  photos, owner and, once approved, what was created or linked) and
  *Resultado de la revisión*. Every file URL comes from the API. Customer
  names link to `/customers?customer=<id>` only with `customers.manage`.
- **Review:** *Aprobar* (`A`) sends the optional note and the ticked
  "Reasignar esta tarjeta" boxes at once, with no confirmation and no
  *Deshacer* (the API can't undo a review). *Rechazar* (`R`) opens a dialog
  that requires *Motivo del rechazo*. The shortcuts work only on a pending
  declaration, never while typing, inside a dialog, with the focus in a
  dropdown or menu (*Motivo*, the user menu), with a modifier key or during a
  save. A `409 customer_document_exists` opens a dialog with the declared
  person and the customers that have that document: *Usar este cliente*,
  *Pertenece a <company>*, *Crear cliente nuevo* or *Cancelar*. Each answer approves again with every
  answer so far, so a second person opens the dialog again; *Cancelar* forgets
  them and saves nothing.
- **Auto-advance:** after a review, the pending declaration after it in the
  list that was on screen opens, else the first other pending one, else
  "No quedan declaraciones por revisar" (`nextPendingId` in `schemas.ts`).
- **Notarization:** an approved declaration with a `PÉRDIDA` card shows
  *Autenticación notarial*: the PDF and the *Notarizada* switch, whose toast
  offers *Deshacer*. Once the declaration has an order the switch is off
  limits, with the reason under it. Without that step the PDF is an optional
  download.
- **Order links:** *Crear pedido* (`/orders/new?declaration_id=<id>`, through
  the router) once the declaration is ready; an attended one links to its
  order's panel, `/orders?order=<id>`.
- **Errors:** a refused change (`409`) shows the API's message in a banner at
  the top of the detail and refetches it and the lists; any other failure is
  the same banner. The note, the reason and the ticked boxes stay. A blank
  reason is a message under its field. An unknown id is "No encontramos esta
  declaración" with *Cerrar*.

**Lessons.**

- A count in the sidebar reads the same query key as the screen's default
  tab, so both share one request and never disagree.
- The shell imports the feature for that count, so the feature can't import
  the shell: the route passes the no-permission state to the screen as a
  prop.
- A pane keyed by the open record's id starts each record with a clean draft
  and needs no reset code.
- When a layout hides the list or the detail on narrow screens, move the
  focus after the change renders: a hidden element can't take it.

### Customer pedidos (`/customer-pedidos`)

What customers send from the portal, laid out like the declarations review:
`src/app/(app)/customer-pedidos/` and `src/features/customer-pedidos/`, for
`customer_pedidos.review` (without it, "Sin permiso para esta pantalla" and no
request). It reads and writes through `/api/customer-pedidos` (`docs/WEB.md`,
"Customer pedido staff endpoints").

- **Pattern:** Split Pane: the tabs, the list on the left and the open pedido
  on the right. Below `lg` only one of the two shows, with *Volver a la lista*.
- **URL state** (`nuqs`): `tab` (`to_attend` by default, `returned` or
  `attended`) and `pedido` (the open one). Changing the tab closes the pedido.
- **List:** P-number, state, customer, date sent, lines and, once attended, the
  order. Up and Down open the previous or next one; `Enter` moves the focus to
  the pedido. It refetches every 30 s and on window focus. The API has no
  search.
- **Detail:** customer (a link with `customers.manage`), document, payment
  method, who sent, returned and attended it, the return note, and one row per
  line: its plates, type, city, quantity, current tariff and estimated value,
  the photos of its ownership card (`CardPhotoThumbnails`, which open in full
  size), then its warnings (format, other orders holding the plate, linked with
  `records.view`). *Valor estimado* closes the list and says when a line
  without a tariff is left out.
- **Devolver para corregir** (only *Por atender*) opens a dialog with the note
  the customer will read. The pedido stays open as *Devuelto* with the focus on
  its heading, since the button is gone. A `409` closes the dialog, shows the
  API's message and reloads the pedido and the lists; any other failure keeps
  the note.
- **Crear pedido** (only *Por atender*, with `orders.capture`) opens
  `/orders/new?customer_pedido_id=<id>`.

### Cash summary (`/cash-summary`)

A read-only report, `src/app/(app)/cash-summary/` and
`src/features/cash-summary/`, for `cash_summary.view` (a signed-in user
without it, or one the API answers 403, gets "Sin permiso para esta
pantalla"). It reads the cash summary API (`docs/WEB.md`, "Cash summary
endpoints"). nginx sends `/cash-summary` to Next and answers the old
`/cuadre` and `/cuadre/pdf` with a 301 that keeps the range
(`desde`/`hasta` become `from`/`to`; the PDF one goes to
`/api/cash-summary/pdf`).

- **Pattern:** Analytics / Reporting (report runner): `PageHeader` "Cuadre de
  caja" with *Descargar PDF*, the range controls, the missing-price notice,
  the KPI cards and the detail, all on one page. No intro paragraph.
- **URL state** (`nuqs`): `from` and `to` (`YYYY-MM-DD`, the API's
  names). Absent or blank means today, so `/cash-summary` is always today's
  report. A reload or a shared link shows the same range.
- **Range controls:** the presets *Hoy*, *Ayer*, *Esta semana* (Monday to
  today) and *Este mes* (from the 1st), from `lib/dates.ts` on
  `todayInBogota()`, and a `DateRangePicker` ("Fechas del cuadre") for a
  custom range. A preset writes its dates to the URL, except *Hoy*, which
  clears them. The preset equal to the current range is pressed
  (`aria-pressed`); the picker shows the range. Every control is 44px tall.
- **KPI cards:** "Total" first, on its own row, with an info button whose tooltip
  says "No incluye placas anuladas" (on hover and on focus), then one card
  per payment method present in the range, in the API's order and labeled
  as stored (`EFECTIVO`, ..., `SIN FORMA DE PAGO`). Amounts go through
  `formatCurrency`. With no orders only "Total" (`$ 0`) shows. The
  method cards share one row and wrap on narrow screens (two per row on a
  phone); each row stretches to the full width, so none is left half empty.
- **Missing-price notice:** when plates have no price, one warning line
  above the cards, "2 placas sin precio no están en el total." (singular
  "1 placa sin precio no está en el total."), and *Ver pedidos*, a popover
  listing "Pedido <N.º>" links to the order's panel, `/orders?order=<id>`.
  The plate type of each missing plate is not shown: the API lists
  orders only. A filtered Pedidos link could replace the popover once
  `/orders` has a filter for plates without a price.
- **Detail:** one section per day (`formatDate` heading) with a table of
  Forma de pago, Placas, Cantidad and Total (numbers right-aligned) and a
  "Subtotal" row. Below `sm` the Cantidad column is hidden, so Forma de
  pago, Placas and Total fit a phone with no sideways scroll. An empty
  range shows "Sin pedidos en estas fechas" with *Cambiar fechas*, which
  moves the focus to the presets.
- **PDF:** *Descargar PDF* fetches `/api/cash-summary/pdf` through the API
  client (so an expired access token is refreshed first) and saves it as
  `cuadre_<from>_<to>.pdf`; the button is disabled while it runs, and a
  failure is a toast with the API's message.
- **States:** a 400 (a malformed date, or `from` after `to`) shows the
  API's message in one `FormBanner` at the top, with no cards, notice,
  table or PDF button, and the range controls stay usable. Any other error
  shows its message and "Reintentar". Loading is a skeleton of the cards
  and a table inside the page frame.

### Public declaration form (`/declaracion`)

Used by customers on their phones, from the QR at the counter. The URL is
`/declaracion`: `next.config.ts` rewrites it to the route `/declaration`
(`src/app/(public)/declaration/`, `src/features/declarations/`) and nginx
sends it to Next (`deploy/nginx/nginx.conf`). It is
outside the app shell, with no login, and `next.config.ts` sends
`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and
`Referrer-Policy: same-origin` on both paths.

- **No login redirect.** `SessionProvider` still asks for the session on this
  page, but `loginRedirectPath` (`lib/api/login-redirect.ts`) answers null for
  `/declaracion`, `/declaration`, `/password-reset` and `/set-password`, so an anonymous visitor is never sent to `/login`. Another
  public page must be added to the same list.
- **Options** come from `GET /api/public/declaration-form` (`docs/WEB.md`,
  "Public declaration endpoints") through TanStack Query. A 503 `unavailable`
  shows the API's message and is not retried; any other failure, being offline
  included, offers *Reintentar*. A later refetch never hides a form that is on
  screen.
- **Mobile-first, step by step** (Form page pattern, a 640px column): *Datos*,
  *Vehículos*, *Fotos*, *Firma*, *Confirmación*. *Siguiente* stays at the bottom
  of the screen, is always enabled, validates only its step and focuses the
  first bad field; *Atrás* never validates. *Confirmación* summarizes
  everything, with an action per section that opens its step to correct it.
- **State:** `DeclarationFormProvider` holds the React Hook Form form and the
  step (`hooks/use-step-progress.ts`). The step is not in the URL: it means
  nothing without its data. The photos, "Perdí mis placas", the accepted terms
  and the signature live in memory only, in the store of `attachments.ts`
  behind `AttachmentsProvider`, keyed by the name of the posted field
  (`card_<i>_front`, ...). Removing a card drops its photos, so a new card
  that takes its index starts empty, and a photo still being prepared for a
  slot that is gone or was chosen again is discarded.
- **Fotos.** Each slot has *Tomar foto* (`capture="environment"`) and *Elegir
  foto*, both accepting `image/jpeg,image/png,image/webp`. A chosen photo is
  shrunk to a JPEG of at most 1600 px (quality 0.82), keeping the original when
  that isn't smaller or fails, then the file to send is checked (type, 5 MB)
  in `lib/photo-file.ts`. The slot draws `PhotoField` (`src/components/`),
  which the portal shares. Photos and signature that wouldn't fit in the 40 MB
  request are refused before uploading.
- **Firma.** Sections 4 to 6 of the legal text come from `legal-text.json`,
  which `tests/core/test_declaration_pdf.py` keeps equal to the PDF's copy in
  `app/declarations/pdf.py`. The signature is kept as a PNG data URL after
  every stroke; coming back shows it as an image with *Firmar de nuevo*.
- **Submission** (`context/submission-context.tsx`): Turnstile is drawn on
  *Confirmación* only when the options carry a site key (its script loads
  then), and is reset after every failed attempt. The form token is held back
  until it is 3 seconds old and renewed when close to 2 hours
  (`api/form-token.ts`). The POST goes through `XMLHttpRequest` for its upload
  progress (`api/submit-declaration.ts`), once per press, never retried. A 400
  `invalid_fields` opens the earliest step with an error, each under its field
  or photo; a 413 (Flask's JSON or nginx's HTML) says the photos are too heavy;
  any other refusal is a banner on *Confirmación*. Nothing typed, chosen or
  drawn is lost. A `201` clears everything and shows "Recibimos tu
  declaración", with no number or status.
- **Rules:** `schemas.ts` mirrors `declaration_errors`
  (`app/declarations/service.py`). `mapServerErrors` (`server-errors.ts`) turns
  the API's `fields` into a step, a field and a message; a card is found by the
  index of `card_<i>_*`, which is stable and may skip numbers, not by its
  position.
- **Saved data.** What the user types in *Datos* and *Vehículos* is kept in
  `localStorage` under `declaration.draft`, with a format version, and restored
  after a reload, which always opens on *Datos*. **Never saved:** the form
  token, the Turnstile data, the data-policy and marketing choices, the photos
  and the signature. A draft that can't be read is removed. Every step offers
  *Borrar mis datos*, which also removes the photos and the signature, and
  says they are not saved on the device. It has no expiry.

### Password change (`/account/password`)

The forced change of a user whose `must_change_password` is set (a portal
user created by staff, or anyone whose password an admin reset),
`src/app/(account)/account/password/` and `src/features/account/`. Page
pattern: form (auth variant).

- **Frame:** `AccountFrame` (`features/auth`): the login's brand frame
  (`BrandFrame`: brand panel, yellow divider, content) with *Cerrar sesión*
  at the top right of the content side. While the session loads, or while
  `useHomeGuard` sends someone else away, it shows a skeleton; an anonymous
  visitor goes to `/login?next=...` through the API client's refresh. A
  user with no pending change is sent to their home.
- **Card:** "Cambia tu contraseña", one muted line ("Necesitas una
  contraseña nueva antes de continuar."), *Contraseña actual*, *Nueva
  contraseña* (hint "Al menos 10 caracteres.") and *Repite la nueva
  contraseña*, each with the login's show/hide toggle, and one primary
  button "Cambiar contraseña". No other link.
- **Validation:** React Hook Form + Zod, `mode: "onTouched"`: every field
  filled, the new password at least 10 characters and the confirmation
  equal ("Las contraseñas no coinciden."), on the client only (the API
  checks no confirmation). The body is `{current_password, new_password}`.
- **Errors:** a `400 invalid_fields` puts each message under its field,
  clears *Contraseña actual* and focuses the first bad field; anything else
  is one banner, and the typed values stay. The button is busy while the
  request runs and a second submit sends nothing.
- **Success:** the toast "Contraseña cambiada", `/me` is refetched and a
  full navigation goes to the new home (`/portal` or `/`).

### Password by link (`/password-reset`, `/set-password`)

Two public pages in the login's `BrandFrame` (`src/app/(auth)/`,
`src/features/account/`). Page pattern: form (auth variant).

- **`/password-reset`**, "Recupera tu contraseña": *Correo* and *Enviar
  enlace*. The confirmation, "Revisa tu correo", is the same whether or not
  the email has an account. One line sends INGSE staff to an administrator.
- **`/set-password#<token>`**, "Crea tu contraseña", for invitations and
  resets: *Nueva contraseña*, *Repite la nueva contraseña* and *Guardar
  contraseña*, then "Tu contraseña quedó guardada" with *Iniciar sesión*. A
  link without its token, or one the API refuses (`invalid_link`), says so
  and offers *Pedir un enlace nuevo*. `useLinkToken` reads the fragment, so
  the token never reaches a server log.
- plates-proxy's 429 is HTML, so `publicFormMessage` gives that status its
  own message.

### Portal (`/portal`)

The portal user's home, where they build their open pedido and send it to
INGSE: `src/app/(portal)/` and `src/features/portal/`. Page pattern: form,
in two numbered steps side by side (up to 1080 px wide): *1 Agrega las
placas* and *2 Revisa y envía*. Under `lg` they stack in one column of up to
640 px, phone first.

- **Shell:** `PortalShell` (`(portal)/layout.tsx`): the INGSE `TopBar`
  (`components/top-bar.tsx`, its logo linking to `/portal`), the theme
  toggle, the user menu (`components/session-user-menu.tsx`) with the
  customer's name and *Cerrar sesión*, and a nav row with *Mi pedido* and
  *Enviados* (`aria-current`; a sent pedido marks *Enviados*). No staff sidebar, palette or search. It calls
  `useHomeGuard("/portal")` and shows a skeleton until the user belongs
  here: staff are sent to `/`, a user with a pending change to
  `/account/password`. A session error shows "No pudimos cargar tu sesión."
  with *Reintentar*. The route keeps `loading.tsx` (the editor skeleton)
  and `error.tsx`.
- **Screen:** `PortalScreen`: the heading *Mi pedido* with the customer's
  name under it, one banner per returned pedido ("El pedido P-0231 fue
  devuelto para corregir.", `GET /api/portal/pedidos?status=returned`, with
  *Corregir pedido* to its page) and `PedidoEditor`.
- **Lines:** each stored line shows its `<Plate>` (both ends of a range),
  type, quantity and city, its `warnings` under it ("Ya la enviaste en el
  P-0231", never blocking), and icon buttons *Editar* and *Eliminar*, each with a
  Tooltip.
  *Eliminar* deletes a line without photos at once and the toast's *Deshacer*
  adds it again. *Editar* turns the row into the line's fields with *Guardar
  cambios* (or Enter), which sends one `PATCH` and closes, and *Cancelar* (or
  Escape, which only closes the *Tipo de placa* list when it is open), which
  drops the changes. Nothing is saved on blur. A bad value or a refusal keeps
  the form open with the message under its field, focused, or in a banner
  above the buttons. With unsaved changes, *Enviar a INGSE* and *Editar* on
  another line do nothing but toast "Primero guarda o cancela los cambios de
  la placa ABC123." and focus *Guardar cambios* (`useUnsavedEditGuard`). The lines
  live in the second step (`PedidoPanel`); an empty pedido shows only "Aún no
  tienes placas en tu pedido.", with no button: the form beside it is the one
  way to add.
- **Card photos** (`LinePhotos`): a line of one plate has *Agregar tarjeta*,
  which opens two optional slots, *Tarjeta (frente)* and *Tarjeta (respaldo)*
  (`PhotoField`: camera or gallery); with photos it reads "Tarjeta, 1 foto".
  Each photo is shrunk (`lib/photo-file.ts`) and sent on its own as soon as it
  is chosen, with its state ("Subiendo la foto", "Foto guardada") and its error
  in its slot. *Quitar foto* asks first, and so does *Eliminar* on a line with
  photos, whose toast has no *Deshacer*: they can't be brought back. Editing the
  line shows them, with a notice when the plate changes (they stay) or it
  becomes a range (they are deleted).
- **New line** (the first step): *Una placa* or *Un rango* (`OptionField`, a
  radio group drawn as two boxes), *Tipo de placa* (select of
  `PLATE_TYPES`, `lib/plate-values.ts`), *Placa* or *Desde* + *Hasta*
  (`PlateInput`), *Cantidad* (1 to 999, default 1) and *Ciudad*
  (`SuggestInput` over `GET /api/portal/cities`, the only values the API
  accepts; help "Escribe las primeras letras y elígela. Si la placa no lleva
  ciudad, elige COLOMBIA.").
  A range has no *Cantidad* field: *Total del rango* shows "20 placas" as
  text (`RangeTotal`), calculated from both ends
  (`plate-range.ts`, the same count as `app/portal/plate_ranges.py`), and a
  car type also asks *Placas por carro* (1 or 2, default 2), which multiplies
  it; a range that can't be counted or passes 999 says why under *Hasta*.
  *Agregar placa* (*Agregar rango* for a range) posts every key of the line and clears the form, keeping
  the type and the city. Required fields are checked on blur and on submit
  (an empty *Placa* only on submit, so its message never moves a button
  under the click that leaves the field);
  an `invalid_fields` puts each message under its field; any other error
  (`too_many_lines`, network) is one banner above the button. A quiet
  status (`aria-live="polite"`) says "Guardando…" during a write and
  "Guardado" after it.
- **Importar Excel:** a `compact` `FileDropzone` (`.xlsx`, 5 MB) at the foot
  of the first step, posting multipart
  `file` to `/open/import`; on success the lines refresh and the toast says
  "Agregamos N placas". `invalid_file`, `file_too_large`, `too_many_lines`
  and the first rows of an `invalid_fields` ("Fila 3: ...") show in the
  zone.
- **Enviar a INGSE:** a bar with the plate count (the sum of quantities,
  "1 placa", "11 placas") and the primary button, at the foot of the second
  step and fixed at the bottom of the screen under `lg`. It appears with the
  first plate. Its dialog confirms "Vas a enviar 11 placas. Después de enviarlo
  ya no puedes cambiarlo." and asks *Forma de pago* (radio of
  `PAYMENT_METHODS`, as stored) in one step; *Enviar pedido* without one
  sends nothing, focuses the first option and announces "Elige la forma de
  pago.". With one it posts the submit, closes the dialog, moves the focus to
  the main area and toasts "Enviamos tu pedido P-0001". An error
  (`409 empty_pedido`, network) stays in the dialog as a banner.
- **State:** server data lives in TanStack Query (`features/portal/api/`,
  `portalKeys`); `PortalPedidoProvider` holds only the line being typed or
  edited, the save status and the pedido the lines are written to
  (`usePedidoTarget`: `"open"` or the id of a returned one), so the editor
  (`PedidoColumns`) and the payment dialog (`PaymentDialog`) serve both.
- **Tests:** `test/portal-pedido.test.tsx`, `test/portal-photos.test.tsx` and
  `e2e/portal-pedido.spec.ts`
  (API stubbed in memory, axe at 375 px in light and dark).

### Sent pedidos (`/portal/sent`, `/portal/sent/[id]`)

Both refetch when the window regains focus and have their own `loading.tsx`
and `error.tsx`.

- **List** (`SentPedidosScreen`, page pattern: list): every sent pedido of
  the customer, one link per row with its number, "Enviado el 17/12/2026" and
  the state (`CustomerStateBadge`: the API's `label`, a tone per `code`).
  *Placa* is searched with Enter or *Buscar*, not per key, because the API
  matches whole plates; it lives in the URL (`?plate=`). No match: "Ningún
  pedido tiene la placa ABC123." with *Ver todos los pedidos*. Nothing sent:
  "Aún no has enviado pedidos." with *Ir a Mi pedido*.
- **Detail** (`SentPedidoScreen`, page pattern: detail): the number, the
  state, `PedidoProgress` (*Por revisar*, *Recibido*, *En producción*,
  *Listo*, *Entregado*, the current one with `aria-current="step"`; "Recibió
  ANA RUIZ" and the date only when the API gives them), the date sent, *Forma
  de pago*, the plate total, *N.º de pedido* once there is one, and the lines
  read-only, with their card photos and without the duplicate warnings. A 404 or an id that isn't a
  number: "No encontramos este pedido." with *Ver enviados*.
- **Returned pedido:** the same page shows INGSE's note in a banner and the
  editor of the open pedido, without *Importar Excel*. *Reenviar a INGSE*
  opens the payment dialog with the stored method chosen; it sends the
  `PATCH` only when the method changed, then `/submit`, and toasts
  "Reenviamos tu pedido P-0231". Every user of the customer can fix it: a 409
  `pedido_not_editable` toasts the API's message and reloads the pedido, and
  saving a line someone deleted says "La placa ABC123 ya no está en el
  pedido.".
- **Tests:** `test/portal-sent.test.tsx` and `e2e/portal-sent.spec.ts` (API
  stubbed in memory, axe and overflow at 375 px in light and dark).

### Users, roles, prices, inventory, customers

Same data-table + side-panel pattern; edits inline where the field is
simple (a price), in the panel otherwise.

### Customers (`/customers`)

The first migrated domain screen (phase 4 pilot), `src/app/(app)/customers/`
and `src/features/customers/`, for `customers.manage` (a signed-in user
without it gets "Sin permiso para esta pantalla"). It reads and edits through
the customers API (`docs/WEB.md`, "Customers endpoints").

- **URL state** (`nuqs`): `q` (the search, written 300 ms after the last
  keystroke; the API matches the name or the document number), `type`
  (the type filter, "Todos" or a `CUSTOMER_TYPES` value as stored) and
  `customer` (the id of the open customer). A reload or a shared link
  restores the filters and the open panel. `/customers/<id>` permanently
  redirects to `/customers?customer=<id>` (`frontend/next.config.ts`), so
  old links keep working.
- **List:** `DataTable` with Nombre (and, after a `·`, its company; plus a
  "Sin datos" warning badge when it has no company and type, document, phone,
  email and municipality are all empty), Tipo,
  Documento ("NIT 900123456"), Teléfono and Municipio, in the API's order
  and sortable on the client, with no pagination. Its empty states are "Sin
  clientes todavía" and, with filters, "Sin clientes que coincidan con la
  búsqueda" with "Limpiar filtros"; an error shows the `ApiError` message
  and "Reintentar". A muted line under the table counts the rows shown
  ("12 clientes"), in a polite live region so a search's result is heard.
- **Panel:** `SidePanel` titled with the customer's name, with the type and
  document as its description ("CLIENTE, CÉDULA 1032456789"), whose body is
  the edit form (React Hook Form + Zod, `features/customers/schemas.ts`),
  validated on blur and on submit. Its fields sit in three fieldsets:
  Identificación, Contacto and Ubicación. The type rules mirror
  `apply_type_rules`: Propietario/Poseedor only for `CLIENTE`, Dirección,
  Barrio and Municipio only for `GESTOR`/`CLIENTE`; a type that excludes a
  field disables and clears it. *Pertenece a* searches the customers that
  belong to nobody; it is off for one that has members, which are listed
  under the form as links ("Personas y sedes"). Under the form, "Tarjetas de propiedad"
  (shown for a stored `CLIENTE` or when cards exist) loads on its own. An
  unknown id shows "No encontramos este cliente" in the panel.
- **Save:** `PATCH` with only the dirty fields (a blank one as `null`). On
  success the response is written into `customerKeys.detail(id)`,
  `customerKeys.lists()` is invalidated (and the other details, when the name,
  document or company changed), the form resets to the saved values,
  "Cliente guardado" is a toast and the panel stays open.
- **Error placement:** a `400 invalid_fields` puts each `fields` message
  under its field (`ApiError.fields`, `lib/api/errors.ts`), a
  `409 customer_name_exists` goes under Nombre, anything else is one banner
  at the top of the panel, and the typed values are kept.
- **Acceso al portal:** under the form and the ownership cards, inside
  `<Can permission="customers.manage">`, a section that loads on its own
  (`PortalAccess`, `/api/customers/{id}/users`) and never blocks the form.
  Its header counts the users ("1 usuario", "3 usuarios"). Each row has the
  username (wrapped, never overflowing at 375 px), *Activo*/*Inactivo*,
  "Último ingreso dd/mm/yyyy HH:mm" or "Sin ingresos todavía", "Invitación
  pendiente" (with *Reenviar invitación* while active) or "Debe
  cambiar la contraseña", and *Desactivar* or *Activar*
  (a PATCH, a toast, and *Deshacer* after *Desactivar*). The list has a
  skeleton, an error line with *Reintentar* and an empty state ("Este
  cliente aún no tiene usuarios del portal." with *Invitar al primer
  usuario*, which focuses *Correo*).
  - *Enviar invitación*: *Correo*, filled with the customer's email unless a
    portal user already has it. The box that follows says whether the email
    went out and shows the link once, with *Copiar*, until *Listo*. It never
    takes the place of an open temporary password box: *Reenviar invitación*
    hides meanwhile, and one already on its way shows after *Listo*.
  - *Usar contraseña temporal* adds *Contraseña temporal* and turns the
    button into *Crear usuario*. Fields are validated on blur;
    `fields.*` and `409 email_exists` go
    under their field, anything else (`409 customer_not_eligible`
    included) in one banner. After a create, a box "Copia la contraseña
    ahora" shows the email and the temporary password, each with
    *Copiar*, until *Listo*. The password lives only in that component's
    state (never in the query cache, the URL, storage or a log; the create
    mutation is dropped from the mutation cache with `gcTime: 0`), so it is
    gone after *Listo*, when the panel closes or when another customer opens.
  - Eligibility mirrors `portal_ineligibility` of
    `app/customers/service.py` (`PORTAL_TYPES` and its two messages, in
    `features/customers/schemas.ts`), computed from the saved customer. An
    ineligible customer shows the reason in place of the form, with "Editar
    tipo" or "Completar documento", which focus *Tipo de cliente* or *Tipo
    de documento* in the panel's form; the list stays, so staff can still
    turn users off. A save that makes the customer eligible shows the form.
  - A toast's action (*Deshacer*) works over the open panel: the toaster
    takes pointer events and `SidePanel` ignores an outside click on a
    toast.

**Pilot lessons for the next domains.**

- One folder per feature works as described: `api/` (a key factory and one
  hook per endpoint), `components/` (one connected screen, one connected
  panel, the rest presentational with stories), `schemas.ts` and
  `index.ts`. No Context was needed: the URL holds the shared state and
  TanStack Query the server data.
- Put the vocabularies and the per-type rules next to the Zod schema, as
  constants equal to the back end's, and test them; the form, the PATCH body
  and the stories all read them.
- Send only the dirty fields. It keeps a save from overwriting a field
  another person changed meanwhile, and the API's partial update was made
  for it.
- Radix `Select` has no empty value: a sentinel stands for "Sin definir"
  (`features/customers/components/select-field.tsx`).
- A client screen that reads the URL renders inside `Suspense` in its
  `page.tsx` (`cacheComponents` is on), with `loading.tsx` as fallback.
- The e2e spec stubs the domain API with an in-memory store, so a save
  surviving a reload is tested without a backend; the redirect lives in
  `next.config.ts` for the same reason (it works under `next dev`).
- Moving a screen also meant: its `nav.ts` entry and an nginx route (today
  the proxy sends every page to Next, so a new screen needs neither).

### Prices (`/prices`)

The second migrated domain screen, `src/app/(app)/prices/` and
`src/features/pricing/`, for `pricing.manage` (a signed-in user without it
gets "Sin permiso para esta pantalla"). It reads and edits through the
pricing API (`docs/WEB.md`, "Pricing endpoints"). The old URL `/precios`
answers a 301 to `/prices` in `deploy/nginx/nginx.conf`.

- **List:** `DataTable` (List / Index pattern with no search, filters,
  sorting or pagination: the list is always the 7 plate types, in the API's
  order) with Tipo de placa (a chip in the plate's colours from
  `plateStyle(type)`, with the type as its text and tooltip), Precio
  (`formatCurrency`, right-aligned with tabular numbers, or "Sin tarifa" in
  muted text), Actualizado (`formatDateTime`) and Actualizado por; below the
  `md` breakpoint only Tipo de placa and Precio show (the chip wraps), so the
  table and the open editor fit 375 px without sideways scroll. Loading is
  7 skeleton rows in the table frame; a load error shows the `ApiError`
  message with "Reintentar" in the frame.
- **Inline edit:** each row has an icon button "Editar precio de <TIPO>"
  (tooltip "Editar precio"), and a click on the price does the same. The
  price swaps for a `MoneyInput` labelled "Precio de <TIPO>" in the same
  44 px box, focused and selected, with Guardar and Cancelar icon buttons in
  the slot of the edit button, so the row does not move. **Enter** saves,
  **Esc** cancels and restores the price; both return focus to the edit
  button. One row edits at a time; while saving every control is disabled.
  An unchanged price closes the editor without a request.
- **Undo:** a save shows "Precio de <TIPO> guardado" with "Deshacer", which
  PUTs the previous price back and shows "Precio de <TIPO> restaurado". A
  type that had no price gets no "Deshacer": the API can't clear a price.
- **Error placement:** an empty price or 0 is checked on the client with the
  API's messages, when focus leaves the editor and on save; a
  `400 invalid_fields` puts `fields.unit_price` under the field. Either keeps
  the editor open with the typed value, and a keystroke clears the message.
  Any other error (403, 404, network) is a toast and the editor stays open.
- **Cache:** the PUT's answer replaces its row in `priceKeys.list()`; the
  list is not fetched again.

**Lessons.**

- A cell that holds state (a typed value) must not be rendered by a column
  definition rebuilt on every change: `FlexRender` treats the `cell`
  function as a component, so a new function remounts the cell. Build the
  columns once and pass the changing state through a feature-scoped context
  (`features/pricing/context/price-editing-context.tsx`).
- Query helpers every feature needs live in `src/lib/api/`
  (`retryUnlessClientError` in `retry.ts`), since one feature may not import
  another's internals.
- An old Spanish URL keeps working with a 301 in `deploy/nginx/nginx.conf`
  (`absolute_redirect off`, so the Location stays relative).

### Inventory (`/inventory`)

The third migrated domain screen, `src/app/(app)/inventory/` and
`src/features/inventory/`, for `inventory.manage` (a signed-in user without
it gets "Sin permiso para esta pantalla"). It reads and writes through the
inventory API (`docs/WEB.md`, "Inventory endpoints"). The old Flask form URL
`/inventory/alistado` has no redirect: it was only a form target.

- **Pattern:** Dashboard / Overview. `PageHeader` "Inventario" with one line
  of help ("Disponible es lo alistado menos lo consumido.") and the primary
  button "Registrar alistamiento", the stock cards, then the supporting table
  "Alistamientos recientes".
- **Stock cards:** one per material in the API's order, then ORNAMENTAL (a
  dashed frame, the count and "placa hecha" / "placas hechas"). A card shows
  `available` as its large number with "disponible" under it (in the danger
  colour and with "Faltan alistamientos por registrar" when negative, so
  colour is never the only cue), a native `<progress>` of consumed over
  prepared capped at 100 % (danger past 100 %) with "N % consumido" (0 when
  nothing was prepared), and Alistado, Consumido and Desperdicio as a list;
  Desperdicio's info button has the tooltip and accessible name "Placas
  anuladas, incluidas en el consumido". Numbers use tabular figures. One
  column at 375 px, two from `sm`, four from `xl`.
- **Table:** `DataTable` with Fecha (`formatDate`, or "Sin fecha" muted),
  Categoría, Cantidad (right-aligned), Alistado por ("Sin nombre" muted) and
  Registrado (`formatDateTime`). Empty: "Sin alistamientos todavía" with
  "Registrar alistamiento"; a load error shows the `ApiError` message with
  "Reintentar" (the cards are hidden then).
- **Panel:** "Registrar alistamiento" opens a `SidePanel`; `?registrar=1`
  (`nuqs`) holds it open, so a reload keeps it. React Hook Form + Zod
  (`features/inventory/schemas.ts`, the API's messages as constants),
  validated on blur and on submit: Categoría (`Select`, nothing chosen at
  first), Cantidad (a number input, whole and from 1 to 100 000), Fecha
  (prefilled with `todayInBogota()`, clearable; blank stores NULL) and
  Alistado por (optional). A `400 invalid_fields` puts each message under its
  field; anything else is one banner at the top of the panel; the typed
  values stay.
- **Save:** on 201 "Alistamiento registrado" is a toast (no Undo: the API has
  no delete), the panel closes, the next form starts empty and
  `inventoryKeys.all` is invalidated, so the cards and the table refresh
  together without a reload. Focus returns to "Registrar alistamiento".

**Lessons.**

- A four-card row leaves each card about 230 px at 1280 px with the sidebar
  open: three stats side by side collide there, so the stats are a list of
  label and value rows.
- A bar whose width comes from data needs no inline style: a native
  `<progress>` styled through its `::-webkit-progress-*` and
  `::-moz-progress-bar` pseudo-elements keeps the "no inline styles" rule
  and is a progressbar for assistive tech.
- The form fields of one feature can't be imported by another, so this
  feature had its own small `FormField` (label, control, error); the users
  screen needed a third copy, so it moved to `src/components/form-field.tsx`
  (see "Shared form components").

### Users (`/users`)

The fourth migrated domain screen, `src/app/(app)/users/` and
`src/features/users/`, for `users.manage` (a signed-in user without it gets
"Sin permiso para esta pantalla"). It reads and writes through the users API
and the read-only roles list (`docs/WEB.md`, "Users endpoints" and "Roles
endpoints"). The old URLs answer a 301 in `deploy/nginx/nginx.conf`:
`/usuarios` to `/users`, `/usuarios/nuevo` to `/users?user=new` and
`/usuarios/<id>` to `/users?user=<id>`. "Roles y permisos" is its own
screen, `/users/roles` (below).

- **Pattern:** List / Index with create and edit in a `SidePanel`.
  `PageHeader` "Usuarios" with one line of help ("Un usuario no se borra: se
  desactiva."), a secondary "Roles y permisos" link (`next/link` to
  `/users/roles`) and the primary button "Nuevo usuario".
- **URL state** (`nuqs`): `q` (the username search, written 300 ms after
  the last keystroke), `role` (an internal role name, or empty for "Todos los
  roles"), `active` (`true` / `false`, or empty for "Todos") and `user` (a
  numeric id for the edit panel, `new` for the create panel; anything else
  opens nothing). The API takes no filters: `filterUsers` applies all three
  on the client over `GET /api/users`.
- **List:** `DataTable` in the API's order (by id), sortable on the client,
  with no pagination: Usuario (long names wrap anywhere), Roles (the labels
  from `GET /api/roles`, sorted and comma-separated, or "Sin roles" muted;
  never an internal name), Estado (`StatusBadge` "Activo" `success` or
  "Inactivo" `neutral`: inactive is a normal state, not an error) and Creado
  (`formatDate`, right-aligned, or "Sin fecha" muted). A row click or Enter
  opens `?user=<id>`; a polite live line counts the rows shown ("1 usuario"
  / "N usuarios"). Loading is skeleton rows in the table frame; an error of
  either query shows its message with "Reintentar"; empty is "Sin usuarios
  todavía" with "Nuevo usuario", or with filters "Sin usuarios que coincidan
  con los filtros" with "Limpiar filtros".
- **Create panel** (`?user=new`, "Nuevo usuario"): Usuario (help "De 3 a 50
  caracteres: letras, números, punto, guion o guion bajo."), Contraseña (help
  "Al menos 10 caracteres."), Repite la contraseña and Roles (a `fieldset`
  of full-row checkboxes). React Hook Form + Zod, validated on blur and on
  submit, with `app/auth/service.py`'s rules and messages as constants in
  `features/users/schemas.ts` (the username is trimmed first). "Crear
  usuario" posts; on 201 the toast "Usuario creado", the panel closes, the
  next form starts empty, `userKeys.lists()` is invalidated and focus
  returns to "Nuevo usuario".
- **Edit panel** (`?user=<id>`): titled with the username, its state as the
  description, with two independent forms. "Roles y estado" (the role
  checkboxes and an "Activo" `Switch`, `components/ui/switch.tsx`, hint "Un
  usuario inactivo no puede entrar.") sends a `PATCH` with only what changed
  (nothing changed: the toast without a request); on 200 the answer goes into
  `userKeys.detail(id)`, `userKeys.lists()` is invalidated, the form resets
  to it, "Cambios guardados" is a toast and the panel stays open. "Cambiar
  contraseña" (Nueva contraseña, Repite la contraseña, both
  `autocomplete="new-password"`) sends the `PUT`; on 204 both fields clear
  and "Contraseña actualizada" is a toast. An unknown id shows "No
  encontramos este usuario" with "Cerrar".
- **Error placement** (`placeApiError`): each `400 invalid_fields` message
  under its field, `409 username_exists` under Usuario,
  `409 cannot_remove_own_admin` and `last_active_admin` under Roles,
  `409 cannot_deactivate_self` under Activo, anything else (403, 404,
  network, `invalid_body`) one banner at the top of that form. The typed
  values stay, and a change to a field clears its message. The client never
  disables the own-admin checkbox or the own Activo switch: the API's 409 is
  the message.

**Lessons.**

- A screen with two kinds of panel keeps both behind one URL key
  (`?user=new` or `?user=<id>`) and one connected panel per kind
  (`CreateUserPanel`, `UserPanel`): each stays small, and the view keeps the
  last opened one mounted while it closes.
- A filter the API doesn't take is a pure function next to the Zod schema
  (`filterUsers`), tested on its own; the list is fetched once and filtered
  in memory, which is enough for a few dozen users.
- The API error to field mapping is one function per feature
  (`placeApiError`), so each form only names the fields it has, and a
  message for a field another form owns becomes that form's banner.
- An e2e that signs a new user in on `next dev` waits for the login page's
  `/api/auth/me` before typing: before hydration the form would submit
  natively.

### Roles (`/users/roles`)

The fifth migrated domain screen, `src/app/(app)/users/roles/` and
`src/features/roles/`, for `users.manage` (a signed-in user without it gets
"Sin permiso para esta pantalla"). It reads and writes through the roles
and permissions API (`docs/WEB.md`, "Roles endpoints"). The old URLs answer
a 301 in `deploy/nginx/nginx.conf`: `/usuarios/roles` to
`/users/roles`, `/usuarios/roles/nuevo` to `/users/roles?role=new` and
`/usuarios/roles/<name>` to `/users/roles?role=<name>`. It has no sidebar
entry: it is reached from the "Roles y permisos" link on `/users`, and
"Usuarios" stays highlighted on it.

- **Pattern:** List / Index with create and edit in a `SidePanel`.
  `PageHeader` "Roles y permisos" with one line of help ("Un usuario tiene
  los permisos de todos sus roles."), a secondary "Usuarios" link back to
  `/users` and the primary button "Nuevo rol".
- **URL state** (`nuqs`): `role` is `new` for the create panel, any other
  non-empty value is a role's internal name for the edit panel; empty opens
  nothing. An unknown name (404) shows "No encontramos este rol" with
  "Cerrar".
- **List:** `DataTable` in the API's order (system roles first, then by
  label): Rol (the label, wrapping anywhere, with a `neutral` `StatusBadge`
  "Del sistema" on seeded roles), Permisos ("Todos" for Administrador,
  otherwise "1 permiso" / "N permisos") and Usuarios (right-aligned). The
  counts come from `GET /api/roles` itself, so there is no request per row.
  A row click or Enter opens `?role=<name>`; a polite live line counts the
  rows ("1 rol" / "N roles"). Loading is skeleton rows in the table frame;
  an error shows its message with "Reintentar"; empty is "Sin roles
  todavía" with "Nuevo rol". The internal name is never shown.
- **Permissions:** `groupPermissions` (`features/roles/schemas.ts`) groups
  `GET /api/permissions` by the code's prefix into the sidebar's groups,
  in its order ("Ventas", "Producción", "Declaraciones", "Administración"),
  plus "Otros", last, for an unknown prefix; each group keeps the catalog
  order and an empty one isn't shown. Each group is a `fieldset` with its
  `legend` and full-row checkboxes labelled with the permission's label
  (never its code), inside one "Permisos" `fieldset` that carries the
  error.
- **Create panel** (`?role=new`, "Nuevo rol"): "Nombre del rol" (trimmed, 1
  to 60 characters) and the permissions (at least one). React Hook Form +
  Zod, validated on blur and on submit, with `app/auth/service.py`'s
  messages as constants. "Crear rol" posts; on 201 the toast "Rol creado",
  the panel closes, the next form starts empty, the lists are invalidated
  and focus returns to "Nuevo rol".
- **Edit panel** (`?role=<name>`), titled with the label. A custom role
  edits both fields; a system role shows its label disabled with the hint
  "El nombre de un rol del sistema no se cambia." and only ever sends
  `permissions`; Administrador is read-only ("El rol Administrador siempre
  tiene todos los permisos y no se puede editar.", every box ticked and
  disabled, no save or delete). "Guardar cambios" sends a `PATCH` with only
  what changed (nothing changed: the toast without a request); on 200 the
  answer goes into `roleKeys.detail(name)`, the lists are invalidated, the
  form resets to it, "Cambios guardados" is a toast and the panel stays
  open.
- **Delete:** "Eliminar rol" (destructive) under the form, on every role but
  Administrador. It is off, with its reason in place and linked by
  `aria-describedby`, on a system role ("No se puede eliminar un rol del
  sistema.") and on a role users hold ("No se puede eliminar: 1 usuario
  tiene este rol." / "N usuarios tienen este rol."). Otherwise it opens
  `ConfirmDialog` "Eliminar el rol <label>" ("Ningún usuario tiene este
  rol. No se puede deshacer.", confirm "Eliminar rol"); on 204 the toast
  "Rol eliminado", the dialog and the panel close, the detail leaves the
  cache and the lists are invalidated. A `409` (a user got the role
  meanwhile), `403` or network error closes the dialog and shows in the
  panel's banner.
- **Error placement** (`placeRoleApiError`): each `400 invalid_fields`
  message under its field, `409 role_label_exists` under "Nombre del rol",
  anything else (`admin_role_read_only`, `system_role`, `role_in_use`,
  `invalid_body`, 403, 404, network) one banner at the top of the form
  (`components/form-banner.tsx`, shared with `/users`). The typed values
  stay, and a change to a field clears its message.
- **Cache:** every create, update or delete also invalidates
  `userKeys.roles()` (through `@/features/users`), so the role checkboxes
  and filter on `/users` see the change.

**Lessons.**

- Counts a list needs (users per role, permissions per role) come in the
  list response, as additive fields, rather than one detail request per row.
- A grouping the API doesn't model (permissions by area) is a pure function
  over the codes, mapped to groups the user already knows (the sidebar's).
- A panel that can delete its own record keeps the last loaded record on
  screen while it closes, and stops querying once closed, so the deleted
  record is never fetched again.

## Writing the interface (UX copy)

Today's screens explain too much, in the wrong place, in the voice of
someone answering a question instead of an app. A few real examples and
what replaces them:

| Today | Replacement |
|---|---|
| "Revisá esto antes de guardar — los datos vienen del archivo, todavía no se guardó nada." | Banner: "Datos cargados del archivo. Revísalos antes de guardar." |
| "Ojo: esta(s) placa(s) ya existen — no se guardó nada todavía." plus a paragraph about replacing orders | Next to the field: "Ya está en el pedido 4127" (link) |
| Production intro: "Todas las órdenes creadas por el punto de venta. Cada orden pasa por Por realizar → …" | Removed: the board columns already say it |
| Cash summary intro: "Agrupado por fecha de la orden y forma de pago. No incluye placas anuladas — nunca se cobraron." | Removed; a tooltip on the total: "No incluye placas anuladas" |
| "Estas placas no tienen un precio asignado — asignale uno desde el pedido para que entren al cuadre." | "2 placas sin precio no están en el total. Ver pedidos" |
| "Subí el pedido (PDF o Excel) para revisar si esas placas ya existen — no se guarda nada." | The "Buscar por archivo" panel's one help line: "Sube un pedido para ver si sus placas ya están en otro pedido. No se guarda nada." |

Rules:

1. **Address the user as "tú", always.** Today the app mixes Argentine
   *voseo* ("Revisá", "elegí", "subí", "guardala") with "tú" (the public
   form). Colombian users expect "tú" (or "usted"); never *voseo*.
2. **Labels, not sentences.** A field is labeled with a noun ("Forma de
   pago"), a button with a verb and its object ("Guardar pedido",
   "Aprobar"). No "Haz clic aquí".
3. **One line of help at most**, and only where a person would otherwise
   get it wrong (a plate format, a file type). If a screen needs a
   paragraph to be understood, the screen is wrong.
4. **Never explain how the system works inside** (re-snapshotting prices,
   which table is updated). Say what happens to the user's work.
5. **Messages next to their cause.** A field error goes under the field; a
   page-level problem goes in one banner at the top; success is a toast.
6. **Errors say what happened and what to do**: "No pudimos leer el
   archivo. Sube un PDF o un Excel (.xlsx)." Never "Error" alone, never a
   stack trace, never blame ("Ingresaste mal…").
7. **Empty states:** one line and the next action ("Sin pedidos para hoy ·
   Nuevo pedido").
8. **Real plurals,** not "placa(s)", "orden(es)", "existe(n)".
9. **No "Ojo:", no em dashes, no exclamation marks** in interface text.
10. **Sentence case** ("Nuevo pedido", not "Nuevo Pedido"); business values
    stored in capitals (`CARRO PARTICULAR`, `EFECTIVO`) are shown as stored.
11. **One word per concept** (glossary below), used on every screen.

### Glossary (to confirm)

| Concept | Word on screen | Notes |
|---|---|---|
| `production_orders` row | **Pedido** | Today the UI mixes "orden" and "pedido". `client_order_number` ("PEDIDO #" on the paper form) then shows as "Referencia del cliente". |
| `production_orders.order_number` | **N.º de pedido** | |
| Order sent from the portal (`customer_pedidos`) | **Pedido de cliente** | Its number is the P-number (`P-0007`). |
| `requested_by` / `customers` | **Cliente** | |
| Blank metal sheet in inventory | **Lámina** | |
| `blank_preparations` | **Alistamiento** | |

## Visual identity

The front end follows the look of the public site,
https://www.ingse.co/ (WordPress + Elementor, "a13" theme). Values below were
read from that site's CSS and checked against screenshots (November 2026).

| Token | Value | Where the site uses it |
|---|---|---|
| `brand-yellow` | `#FFCC00` | Links, "LOGIN", cart icon, page titles on dark bars, primary call-to-action buttons |
| `ink-900` | `#141414` | Elementor "primary" global color; darkest text |
| `ink-800` | `#1E1E1E` / `#212121` | Footer and dark header bars |
| `ink-700` | `#222222` | Headings on light backgrounds; dark pill buttons ("Acceso", "Añadir al carrito") |
| `ink-600` | `#353535` | Page title bar background |
| `gray-600` | `#54595F` | Secondary text (Elementor "secondary") |
| `gray-500` | `#7A7A7A` | Body text (Elementor "text") |
| `gray-200` | `#E5E5E5` / `#EEEEEE` | Borders, dividers |
| `surface` | `#FFFFFF`, `#F9F9F9` | Content background, subtle panels |

- **Typography:** the system font stack, no web font:
  `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`.
  Headings weight 600; large page titles (about 60px) in `brand-yellow` on a
  dark bar.
- **Layout:** dark top bar with the shield logo on the left and a light,
  thin navigation on the right; light content area; dark footer with the
  logo centered, address and phone on the right.
- **Buttons:** pill shaped (`border-radius: 9999px`). Default: `ink-700`
  fill, white text. Primary: `brand-yellow` fill.
- **Logo:** the INGSE shield, `https://www.ingse.co/wp-content/uploads/2021/06/logo_ingse.png`
  (114×143). Ask for the original vector file before shipping, and commit
  it to `frontend/public/`.
- **Accessibility adjustments** (deliberate differences from the site):
  white text on `brand-yellow` (the site's cookie button) is about 1.6:1
  contrast, so primary buttons use `ink-900` text instead; yellow text is
  only used on dark backgrounds, never on white.
- The tokens live in one place, the CSS variables in
  `frontend/src/styles/globals.css`, each mapped into the Tailwind theme
  (`@theme inline`, `--color-<name>`), so every screen uses them by name
  (`bg-brand-yellow`, `text-ink-900`, `bg-plate-trailer`). No other file
  under `frontend/src` holds a hex color. Besides the table above
  (`canvas` is `#F9F9F9`, the content background; `surface` is white,
  for cards):

  | Token | Value | Use |
  |---|---|---|
  | `brand-yellow-foreground` | `#141414` | Text on `brand-yellow` (primary buttons); never changes with the theme |
  | `brand-red` | `#E53935` | The login slogan only |
  | `brand-panel-muted` | `#A3A3A3` | Muted text on the brand panel |
  | `hazard-stripe` | `brand-yellow` at 6% | The diagonal stripes of `bg-hazard-stripes` |
  | `success` / `success-tint` | `#1A8F55` / `#E7F6EE` | Status color and its tint background |
  | `warning` / `warning-tint` | `#B45309` / `#FFF4E0` | Same |
  | `danger` / `danger-tint` | `#C62828` / `#FDECEC` | Same; invalid fields and the destructive button |
  | `info` / `info-tint` | `#3957FF` / `#EEF1FF` | Same |
  | `plate-particular` | `brand-yellow` | `PARTICULAR` and `ORNAMENTAL` plates |
  | `plate-public` | `#E4E4E0` | `PÚBLICO` plates |
  | `plate-trailer`, `-foreground`, `-border` | `#1E7A3C`, white, `#0F4D24` | `REMOLQUE` plates |
  | `plate-ink` | `#141414` | Text and border of yellow and public plates |
  | `top-bar`, `-foreground`, `-muted`, `-border` | `ink-800`, `#F2F2F2`, `brand-panel-muted`, `ink-600` | The app shell's top bar, the same in both themes (`top-bar-scheme` utility) |

  The shadcn variables point at these tokens: `--background` is `canvas`,
  cards and popovers `surface`, `--primary` `brand-yellow` with
  `brand-yellow-foreground` text, the focus `--ring` `brand-yellow` (as in
  the prototypes). Decisions: `--destructive` uses `danger`, not
  `brand-red` (white on `#E53935` is about 4:1, below AA); muted text
  (`--muted-foreground`) is `gray-600`, not `gray-500` (`#7A7A7A` on
  white is about 4.3:1), and `gray-500` is kept for borders of inputs and
  other non-text uses.

### Dark mode

Light is the default; dark mode follows the operating system until the user
picks one with the toggle in the top bar (remembered per browser). The theme
is handled by `next-themes` (`ThemeProvider` in `src/app/providers.tsx`,
`dark` class on `<html>`, choice stored in `localStorage` under `theme`,
set before the first paint), and the toggle is `ThemeToggle` in
`src/components/theme-toggle.tsx` (a shared composite, not `components/ui`,
because it carries Spanish copy). It is
built from the same tokens: the theme only redefines the CSS variables
(`--surface`, `--canvas`, grays, text inks and the status tints) under a
`dark` class, so components never hard-code a color for one theme. Things
that represent physical objects keep their real colors in both themes:
plates, and the dark text on the yellow brand color. In dark, `ink-900`
(the text ink) turns light and `ink-700` lifts to a lighter dark gray, so
the default button stays visible on the canvas; `danger` turns light for
text and borders, while `--destructive` keeps a deep red so the white text
of the destructive button stays above 4.5:1. Every screen is
checked in both themes during the review (contrast included).

### Login screen

The brand panel carries the slogan **"Una buena señal para ti"** in red
(`--brand-red`, `#E53935`, large bold text on the dark panel).

- The panel is `bg-ink-800` in both themes, under a layer of
  `bg-hazard-stripes`: faint diagonal yellow stripes, like road signage or
  caution tape, masked to fade toward the bottom so the slogan stays
  readable. The utility lives in `globals.css`.
- On wide screens it is a column with the logo (64px tall) at the top, and
  the slogan (30px) above the plain line "Señalización vial en Palmira
  desde 1987." at the bottom left. On narrow screens it is a compact
  header with a smaller logo and the slogan at 20px, and no bottom line.
- A 1px `brand-yellow` line separates the panel from the form, so the two
  halves stay distinct in dark mode too.
- The stripes are the one bold element; the rest stays quiet. The form side
  has the heading, one muted line "Ingresa con tu cuenta de INGSE.", the field *Usuario o correo*,
  the button "Entrar", a show/hide toggle in the password field, and the link
  "¿Olvidaste tu contraseña?" to `/password-reset`.
- A field is validated when it first loses focus, then on every keystroke
  (React Hook Form `mode: "onTouched"`), so an error clears as soon as it
  is fixed. A refused sign-in shows "Usuario o contraseña incorrectos.
  Revísalos e inténtalo de nuevo." and clears and focuses the password.
- The browser's own reveal button (Edge's `::-ms-reveal`, and its
  `::-ms-clear`) is hidden in `src/styles/globals.css`, so the password
  field shows only our toggle.
- Focus: the password toggle and the primary button draw an ink
  (`foreground`) outline, because a yellow ring disappears against the
  yellow button and the white field.
- The logo PNG has a light grey gloss on the left edge of the shield. It is
  part of the only export there is (the prototype uses the same file);
  replace it with the vector file when the owner sends it.

## Prototypes

> **These are prototypes, not specifications.** They were built quickly to
> discuss direction (layout, flows, tone, visual identity) and the owner has
> already found errors and missing pieces in them. Nothing in `prototypes/`
> is a source of truth for behavior, validation, data or permissions: the
> source of truth is this document, [`MIGRATION_PLAN.md`](MIGRATION_PLAN.md),
> [`CUSTOMER_PORTAL.md`](CUSTOMER_PORTAL.md),
> [`SIIGO_INTEGRATION.md`](SIIGO_INTEGRATION.md) and today's behavior of the
> app.

Clickable, static prototypes of every screen (fake data, no backend) are in
`prototypes/`: open `prototypes/index.html` in a browser. The moon button in
the top bar switches to dark mode.

### Mandatory review before and while building each screen

Every screen built in phase 4 (and the portal in phase 7) goes through an
**exhaustive review** before its PR is approved. The prototype is only a
starting point; the review checks the real screen against the real
requirements:

1. **Parity with today.** List every field, action, validation, message,
   permission check and edge case of the current Jinja screen and of its
   route in its domain package; each one is present in the new screen or
   its removal is a documented decision. Nothing is dropped because the
   prototype did not show it.
2. **Every state of every component:** empty, loading, error, long text,
   many rows, zero and one item (singular/plural), disabled, read-only,
   without permission, on a narrow screen and on a tablet.
3. **Every flow end to end** against the API, including failures (network
   error, `409`, `403`, expired session).
4. **Keyboard and accessibility:** tab order, focus visible, shortcuts, labels,
   contrast (`axe` clean).
5. **Writing rules** of this document (voice, plurals, glossary).
6. **Components in Storybook** with each of their states, reviewed on their
   own before they are used in a screen.

The issue of each screen carries this checklist, and the PR description
states how each point was verified.

### A base, not a ceiling

The prototypes, and the designs in this document, are a **starting point**.
When a screen is actually built and an improvement shows up (a clearer
flow, fewer steps, a better component, a pattern that fits the real data
better, an accessibility or performance gain), it **must be made**, not
skipped because "the prototype did it this way". Record the change and the
reason in the PR description, and update this document when the change
affects other screens or the shared rules.

## Design workflow

Every screen or shared component that is designed, redesigned or reviewed
goes through four steps. The precedence when they disagree: what the owner
asks for, then this document, then `.ux-profile.md`, then the skills.

1. **Inspiration: [21st.dev](https://21st.dev).** A catalog of React,
   Tailwind and shadcn components (the same stack as `frontend/`), reached
   through the `21st` MCP server. Run several searches (the screen's
   purpose, its layout, its key control, its mood), open the preview images
   (`previewUrl`) and keep 3 to 5 references, recorded (name, URL, what
   each one is a reference for) in the spec, `build.md` or the review.
2. **Direction: the `frontend-design` skill.** Before coding, a short design
   plan (colours from the tokens, type, an ASCII wireframe, alignment, the
   one memorable element), checked against the skill's list of generic
   "AI-generated" tells and revised where it reads like a template.
3. **Rules: the VectorLab UX skills** (): layout and
   taste (`anti-slop`, `colour-palette`, `typography`, `spacing`,
   `viewports`, `page-patterns`), interaction (`forms`, `keyboard`,
   `surfaces`, `defaults`, `icon-buttons`), feedback (`loaders`,
   `empty-states`), voice (`verbs`, `errors`, `labels`) and motion
   (`motion`, `transitions`, `reduced-motion`). The project profile they
   read is `.ux-profile.md` at the repo root.
4. **Audit: `ux-audit`** with screenshots at 375 and
   1280 px, light and dark. Applicable hard-rule fails are fixed before the
   work is called done.

Who does what in the factory: `factory-spec` finds the references and names
the page pattern; `factory-build` writes the design plan, applies the rules
and runs the audit; the `ui` lens of `factory-review` re-runs the visual
audit and compares with the references; its `ux` lens checks the interaction
and voice rules.

- **Inspiration, not source.** Take layout, hierarchy, spacing and
  interaction ideas from 21st. Don't install its packages or paste its code
  (the factory uses only `mcp__21st__find`, and call it with a text query, never
  with an `id`, which fetches a component's code): build with this
  project's tokens and shared components.
- **INGSE identity wins.** Ink panels, `brand-yellow`, the yellow diagonal
  stripes, the red slogan, the logo and Spanish copy stay; drop what doesn't
  fit an internal staff tool (social sign-in, testimonials, "create
  account", pricing). The skills' copy examples are English; the writing
  rules of this document win.
- Send no business data, customer data or code to 21st: only a
  description of the UI being looked for. That rules out the 21st `check`
  tool (it uploads the files to review) and `create`; no agent is given
  them.
- The skills live in this repo, in `.claude/skills/`, so every checkout and
  every factory agent has the same version: `frontend-design` (Anthropic,
  Apache 2.0) and the VectorLab UX skills (MIT); sources, versions and
  licenses are in `.claude/skills/THIRD_PARTY.md`. To update one, copy the
  new upstream version over it in a PR. The `21st` MCP server is not in the
  repo (it needs a personal API key): install it in Claude Code with
  `claude mcp add --transport http --scope user 21st https://21st.dev/api/mcp --header "x-api-key: <key>"`.

## Process

1. Build the tokens and the shared components in Storybook first, and
   review them before any screen.
2. Clickable prototypes of the point of sale and the production board,
   reviewed with the people who use them, before building those screens.
3. Then the screens, in the domain order of the migration plan.
