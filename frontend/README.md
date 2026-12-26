# plates front end

The Next.js front end that replaces the Jinja screens, one domain at a time
(see [`docs/MIGRATION_PLAN.md`](../docs/MIGRATION_PLAN.md)). The stack, the
folder structure and the rules are in [`docs/FRONTEND.md`](../docs/FRONTEND.md).
It serves the login page, `/login` (`src/app/(auth)/login/` and
`src/features/auth/`), and `/`, the home dashboard *Inicio* (`src/app/(app)/` and
`src/features/dashboard/`) inside the app shell (`src/features/shell/`),
and `/customers`, the first migrated domain screen (`src/app/(app)/customers/`
and `src/features/customers/`), followed by the other domain screens, the
point of sale `/orders/new` (`src/features/orders/`) among them; the paths no
screen has moved yet are still Flask pages.
`/declaracion`, the public declaration form (rewritten to `src/app/(public)/declaration/`,
`src/features/declarations/`, no login).
It ships as the `plates-front` container, built from
[`frontend.Dockerfile`](../frontend.Dockerfile) and served behind
`plates-proxy`; see [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md#deployment-docker-compose)
and [`docs/LOCAL_DEVELOPMENT.md`](../docs/LOCAL_DEVELOPMENT.md#front-end-frontend).

## Prerequisites

Node.js, the major in [`.nvmrc`](.nvmrc) (also pinned in `package.json`
`engines.node`), and npm, which comes with it. With nvm: `nvm use`.

## Setup and dev server

```sh
cd frontend
npm ci
npm run dev        # http://localhost:3000
```

`npm ci` installs exactly what `package-lock.json` lists; use `npm install`
only to add or update a dependency, and commit the lockfile with it.

## API client

`src/lib/api/schema.d.ts` holds the TypeScript types that
`openapi-typescript` generates from `../openapi.json`, the contract the
Flask API exports. Never edit it by hand. `src/lib/api/client.ts` creates the
`openapi-fetch` client typed with it: same-origin `/api` paths, cookies
included, and the `X-Requested-With: XMLHttpRequest` header that
[`docs/WEB.md`](../docs/WEB.md) requires for `/api`, on every request (GET
included).

**Token refresh.** The access token lives 5 minutes. When a request answers
`401`, the client's middleware calls `POST /api/auth/refresh` and retries the
request once with its original method, URL, headers and body. The refresh is
single-flight: every request that gets a `401` while one is running waits for
that same refresh, because the refresh token is rotated and two parallel
refreshes would revoke the session. A retry that answers `401` again is
returned as is (no second refresh). A `401` from `/api/auth/refresh`,
`/api/auth/login` or `/api/auth/logout` never triggers a refresh. When the
refresh is refused, the browser goes to `/login?next=<current path and query>`
(once, and never from `/login`, `/password-reset`, `/set-password` or the public `/declaracion`); `next` is kept only when it is a
same-origin relative path (`safeNextPath` in `src/lib/api/login-redirect.ts`),
otherwise it is `/`. A
refresh that fails at the network level does not log the user out: the request
fails with the network error below.

**Errors.** `src/lib/api/errors.ts` exports `ApiError { status, code, message }`.
An API error body `{"error": {"code", "message"}}` keeps the API's code and
Spanish message; any other body (HTML, empty, unexpected JSON) becomes
`unexpected_response` with "Algo salió mal. Intenta de nuevo en unos
minutos."; a failed fetch becomes `status: 0`, `network_error` with "No pudimos
conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." In a
TanStack Query `queryFn`, `return unwrap(await api.GET(...))` returns the data
or throws the `ApiError`. The client never shows a toast itself: each screen
decides how to show the error.

**No server client.** User data is fetched in the browser only: the
`access_token` cookie is on `Path=/api`, so a page request never carries it
and no server component or route handler calls the API for the user (see
`docs/FRONTEND.md`, "Rules").

**Session.** `src/lib/auth/` loads `GET /api/auth/me` through TanStack Query in
`SessionProvider` (mounted in `src/app/providers.tsx`) and exposes
`useSession()` (`{ user, permissions, status }`, `status` one of `loading`,
`authenticated`, `unauthenticated`, `error`), `usePermission(code)` and
`<Can permission="...">`, which renders its children only when the permission
is held (nothing while the session loads). Import them from `@/lib/auth`.

When an `/api` endpoint or model changes, regenerate both files from the repo
root and commit them together:

```sh
python -m app.openapi_export     # writes openapi.json
cd frontend && npm run gen:api   # writes src/lib/api/schema.d.ts
```

`npm run gen:api:check` generates the client into a temporary folder and fails
when it differs from the committed `schema.d.ts`, telling you to run
`npm run gen:api`.

## Checks

```sh
npm run lint            # ESLint: Next.js rules and the boundaries rule
npm run typecheck       # tsc --noEmit (TypeScript strict)
npm run test -- --run   # Vitest + Testing Library, once (npm run test watches)
npm run gen:api:check
npm run build           # next build, standalone output in .next/standalone
```

## Storybook

`npm run storybook` starts the component catalog on http://localhost:6006,
with the accessibility addon (`parameters.a11y.test = "error"`). Stories
(`src/**/*.stories.tsx`) sit next to each component. The toolbar's theme
switcher (`@storybook/addon-themes`) toggles the `dark` class, so every
story can be checked in light and dark.

`npm run build-storybook` writes the static catalog to `storybook-static/`
(ignored by git). The accessibility scan runs on that build:

```sh
npx playwright install chromium   # once
npm run build-storybook
npm run storybook:a11y
```

`storybook:a11y` uses `playwright.storybook.config.ts`: it serves
`storybook-static` with `vite preview` (port 6007, or `STORYBOOK_PORT`) and
runs `e2e-storybook/stories.spec.ts`, which reads `storybook-static/index.json`
and runs `axe` on every story in light and in dark. Any violation fails it.
It is not part of `npm run e2e`.

## End-to-end tests (Playwright)

```sh
npx playwright install chromium   # once, downloads the browser
npm run e2e
```

The config starts `npm run dev` itself (port 3000, or `PORT`) and runs the
tests in `e2e/`, which include an `axe` accessibility scan.

**Login e2e.** `e2e/login.spec.ts` signs in for real and checks the Flask page
it lands on, so it runs against the whole stack behind the proxy, never
`next dev`. Without the variables below its tests are skipped. From the repo
root, start the stack (see
[`docs/LOCAL_DEVELOPMENT.md`](../docs/LOCAL_DEVELOPMENT.md#front-end-frontend)),
make sure a user exists in that database, then run:

```sh
docker compose up -d --build
cd frontend
E2E_BASE_URL=http://localhost:8090 E2E_USERNAME=... E2E_PASSWORD=... npm run e2e
```

**Shell e2e.** `e2e/shell.spec.ts` runs on `next dev` and stubs
`/api/auth/me`, `/api/auth/refresh` and `/api/auth/logout` with
`page.route`, so it needs no backend: the sidebar per permission, the
`Control+K` palette, the not-found state (with `axe` in light and dark), the
*Inicio* entry and its link to the first screen, "Cerrar sesión", the drawer at 375px and the collapsed sidebar.
With `E2E_BASE_URL` set the config starts no dev server and this spec is
skipped.

**Dashboard e2e.** `e2e/dashboard.spec.ts` runs the same way, with
`/api/dashboard` answering only the blocks the stubbed permissions open: the
login landing, the blocks per user, the links to the filtered board, the
chart by keyboard and as a table, and `axe` and the page width in light and
dark.

**Customers e2e.** `e2e/customers.spec.ts` runs the same way, with
`/api/customers*` stubbed by an in-memory store, so a save is seen after a
reload: search, edit and save, the `/customers/<id>` redirect, a `409`
under Nombre and `axe` on the list and the open panel in light and dark.

**Duplicates review e2e.** `e2e/duplicates.spec.ts` runs the same way, with
`/api/plates*` stubbed by an in-memory store: the three actions with the next
plate and *Deshacer*, the keyboard and the focus, failed writes, the
permission, 375px and `axe` in light and dark. `e2e/review-cases.spec.ts` does
the same for the doubtful data, over `/api/review-cases*`.

**Point of sale e2e.** `e2e/orders-new.spec.ts` runs the same way, with
`/api/orders*`, `/api/customers*` and the prices stubbed: an order with a new
customer, the early warnings, both conflicts and *Reemplazar*, the draft
(reload, discard, another user, logout), the shortcuts, failed saves, the
permissions, 375px and `axe` in light and dark.

**Declaration e2e.** `e2e/declaration.spec.ts` runs the same way at 375px, with
`/api/public/declaration-form` stubbed and the session refused (`401`): no
redirect to the login, the reload that restores what was typed without the
consents, errors and focus, the photos, the signature, the summary, a single
send, each refusal of the API, Turnstile, *Borrar mis datos*, the form that is
off or fails to load, and `axe` in light and dark.
`e2e/declaration-stack.spec.ts` sends a real declaration with two cards and
finds it in `/declarations`; like the login spec it needs the full stack
(`E2E_BASE_URL`, `E2E_USERNAME`, `E2E_PASSWORD`) with `TURNSTILE_BYPASS=1`.

**Customer pedidos e2e.** `e2e/customer-pedidos.spec.ts` runs on `next dev`
with `/api/customer-pedidos*` stubbed: tabs and reload, the keyboard, the
return dialog, 375px and `axe` in light and dark.
`e2e/customer-pedido-stack.spec.ts` needs the full stack and an admin: it
creates an order and a portal user, then takes one pedido from the portal to
its signed delivery, so never point it at production.

## Dependency direction (boundaries)

`eslint.config.mjs` enforces the rule from FRONTEND.md with
`eslint-plugin-boundaries`:

- `app` → `features` → `components` → `components/ui`, and every layer may
  import `lib`. Never the other way.
- `components/ui` does not import `src/lib/api`.
- A feature imports another feature only through its `index.ts`.

A violation is a lint error, so it fails CI. `test/boundaries.test.ts` lints
fixture code in `test/fixtures/boundaries/` to prove the rule keeps working;
that folder is excluded from the real lint and never reaches the build.
