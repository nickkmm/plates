# API client with token refresh, session provider and permission helpers

> Issue #127: Add the API client with token refresh, the session provider and permission helpers

## Summary
- Turn the bare `openapi-fetch` client in `frontend/src/lib/api/client.ts` into the app's one browser client: `X-Requested-With` on every request, single-flight `POST /api/auth/refresh` on a `401`, one retry, and a redirect to `/login?next=<safe path>` when refresh fails.
- Add a server-only client (`src/lib/api/server.ts`) that calls `API_INTERNAL_URL` with the incoming request's cookies, and a typed `ApiError { status, code, message }` mapped from the API's `{"error": {"code", "message"}}` body.
- Add `SessionProvider`, `useSession`, `usePermission` and `<Can>` in `src/lib/auth/`, loaded from `GET /api/auth/me` through TanStack Query, and mount it in `src/app/providers.tsx`.
- High risk (auth layer): the spec pins down no refresh loops, no repeated retries, a same-origin `next` only and no server client in browser bundles.
- Vitest tests with mocked fetch cover single-flight refresh, retry, redirect, the header, the hooks and `<Can>`; no backend, schema or `openapi.json` change.

## Context
- **Browser client today**: `frontend/src/lib/api/client.ts` exports `api = createClient<paths>({ baseUrl: "", credentials: "include", headers: { "X-Requested-With": "XMLHttpRequest" } })`. It has no middleware, no refresh and no error handling. `openapi-fetch` is `^0.17.0` (it supports `client.use({ onRequest, onResponse, onError })` middleware). `src/lib/api/schema.d.ts` is generated (`npm run gen:api`) and must not be edited.
- **Auth API** (`app/auth/api.py`, documented in `docs/WEB.md`, "JSON API (`/api`)"):
  - `GET /api/auth/me`: 200 `MeResponse { user: { id, username }, permissions: string[] }`, 401 `ErrorResponse` without a valid access token.
  - `POST /api/auth/refresh`: reads the `refresh_token` cookie (path `/api/auth`), 200 with `LoginResponse` and both cookies reissued (the refresh token is rotated, so reusing an old one revokes the whole family: two parallel refreshes would log the user out), 401 `not_authenticated` and both cookies cleared on failure.
  - `POST /api/auth/login`, `POST /api/auth/logout`: public, never refreshed.
  - Access token lifetime 5 minutes; the `access_token` cookie is `HttpOnly`, path `/`.
- **Error body** (`app/shared/api.py`): every `/api` error is `{"error": {"code": "<english code>", "message": "<Spanish message>"}}` (`ErrorResponse` / `ErrorDetail` in `schema.d.ts` `components["schemas"]`). A POST/PUT/PATCH/DELETE without `X-Requested-With: XMLHttpRequest` gets 403 `missing_requested_with`. The 500 message is "Algo salió mal. Intenta de nuevo en unos minutos.".
- **Safe `next`**: the Flask side uses `is_safe_next` (`app/shared/auth.py`) for the same purpose: only same-origin relative paths.
- **Providers today**: `frontend/src/app/providers.tsx` (client component) wraps `ThemeProvider` > `QueryClientProvider` (a `new QueryClient()` held in `useState`) > `NuqsAdapter` > children + `<Toaster />` (`src/components/toaster.tsx`). Its comment says the session provider is still to come. `test/page.test.tsx` renders `<Home />` inside `<Providers>`.
- **`src/lib/auth/`** holds only `.gitkeep`. `docs/FRONTEND.md` ("Folder structure", Rules 8 and 10) says it holds the session from `/api/auth/me` and the permission helpers, behind `useSession` / `usePermission` / `<Can>`; a context exports a Provider and a hook that throws outside it, never the raw context, with a memoized value; server data stays in TanStack Query.
- **Boundaries** (`frontend/eslint.config.mjs`, tested by `test/boundaries.test.ts`): `app -> features -> components -> components/ui`, every layer may import `lib`; `lib` must not import `app`, `features` or `components`; `components/ui` must not import `lib/api`. So `src/lib/auth/` and `src/lib/api/` may only import `lib` and packages.
- **Tests**: Vitest + Testing Library in `frontend/test/` (`vitest.config.mts`, jsdom, `test/setup.ts`, alias `@` -> `src`). Test files sit in `test/`, not next to the source.
- **Docs**: `frontend/README.md`, "API client" section, describes the client; `API_INTERNAL_URL` is not mentioned anywhere in the repo yet. There is no front-end Dockerfile or compose service yet.
- `frontend/next.config.ts` has `cacheComponents: true`; in Next 16 `cookies()` from `next/headers` is async.

## Requirements
1. **Browser client** (`src/lib/api/client.ts`) keeps exporting `api`, an `openapi-fetch` client typed with `paths` from `@/lib/api/schema`, `baseUrl: ""` (same origin), `credentials: "include"`.
2. Every request the browser client sends carries `X-Requested-With: XMLHttpRequest`, GET included (intake decision; the issue's "non-GET" is a subset of this).
3. On a `401` response to any request except `POST /api/auth/refresh`, `/api/auth/login` and `/api/auth/logout`, the client calls `POST /api/auth/refresh` (with `X-Requested-With` and cookies). All requests that get a 401 while a refresh is in flight wait for that same refresh (one shared promise, single-flight); once it settles, the shared promise is cleared so a later expiry triggers a new refresh.
4. After a successful refresh, each waiting request is retried exactly once with its original method, URL, headers and body (the body must be preserved, e.g. by cloning the request before it is sent). A retried request that answers 401 again is returned as is: no second refresh, no further retry.
5. When the refresh answers with a non-2xx status, the client navigates the browser to `/login?next=<encoded current path and query>`, at most once even when several requests failed together, and the original requests resolve with their 401 (which maps to an `ApiError`) instead of hanging. If the current path is already `/login`, it does not navigate. When the refresh call itself fails at the network level, there is no redirect and the original request surfaces as the network `ApiError` (requirement 8).
6. `next` is built from `window.location.pathname + window.location.search` and is used only if it starts with a single `/` (not `//`, not `/\\`) and contains no scheme; otherwise `next` is `/`. It is passed through `encodeURIComponent`. Put this check in a small exported pure function (e.g. `safeNextPath`) so it is unit-tested. The navigation goes through one small function the tests can mock (e.g. a module-level `redirectToLogin` using `window.location.assign`).
7. **Errors** (`src/lib/api/errors.ts`): export `class ApiError extends Error` with readonly `status: number`, `code: string`, `message: string`, and helpers that:
   - build an `ApiError` from a response whose body matches `{ error: { code: string, message: string } }`, using the API's code and Spanish message;
   - for a response with any other body (HTML, empty, unexpected JSON), give `code: "unexpected_response"` and the message "Algo salió mal. Intenta de nuevo en unos minutos.", never the raw body;
   - for a network failure (fetch rejects), give `status: 0`, `code: "network_error"` and the message "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
   - let a caller turn an `openapi-fetch` result into data or a thrown `ApiError` (e.g. `unwrap({ data, error, response })`), so TanStack Query `queryFn`s throw `ApiError`. The browser client maps network failures through `onError` middleware (or an equivalent wrapper) so callers never see a raw `TypeError`.
8. **Server client** (`src/lib/api/server.ts`): starts with `import "server-only"` (add the `server-only` package to `dependencies` and update `package-lock.json`). Exports an async factory (e.g. `getServerApi()`) that, per call, reads `API_INTERNAL_URL` from `process.env`, reads the incoming cookies with `await cookies()` from `next/headers`, and returns a new `openapi-fetch` client typed with `paths`, `baseUrl` = `API_INTERNAL_URL` (trailing slash trimmed), sending the `Cookie` header with the incoming cookies and `X-Requested-With: XMLHttpRequest`. No module-level client, cookie or cache is shared between requests. No refresh on the server: a 401 maps to an `ApiError` through the same helpers. A missing `API_INTERNAL_URL` throws an `Error` with a clear English message naming the variable (developer-facing).
9. **Session** (`src/lib/auth/`): a `SessionProvider` that loads `GET /api/auth/me` with `useQuery` (key from a small factory, e.g. `sessionKeys.me()`; `queryFn` uses the browser `api` client and throws `ApiError`; no TanStack retry on 4xx `ApiError`s). It provides through a context that is not exported:
   - `useSession()`: `{ user, permissions, status }` where `user` is `MeUser | null`, `permissions` a `ReadonlySet<string>` or array, and `status` one of `"loading" | "authenticated" | "unauthenticated" | "error"` (plus the `ApiError` when `"error"`);
   - `usePermission(code: string): boolean`: true only when the session is loaded and holds `code`; false while loading;
   - `<Can permission="...">children</Can>`: renders children only when `usePermission(permission)` is true, otherwise nothing (no fallback prop);
   - `useSession`, `usePermission` and `<Can>` throw an `Error` when used outside `SessionProvider`;
   - the context value is memoized (`useMemo`); the `/me` data is not copied into React state;
   - a public `src/lib/auth/index.ts` exports only `SessionProvider`, `useSession`, `usePermission`, `Can` and their types (and the key factory if needed); one component per file.
10. **Providers** (`src/app/providers.tsx`): `QueryClient` created with `defaultOptions.queries.refetchOnWindowFocus: true`; `SessionProvider` inside `QueryClientProvider`; theme, nuqs adapter and `<Toaster />` kept; a clearly marked comment placeholder where the command palette provider will go; the stale "session provider comes with the login screen" comment updated. `test/page.test.tsx` keeps passing (mock `fetch` there if the session request needs it).
11. All new code respects the boundaries rule (`src/lib/**` imports only `lib` and packages) and TypeScript strict; no `any`.
12. **Tests** (Vitest, `frontend/test/`, `fetch` mocked with `vi.fn` / `vi.stubGlobal`, no real network):
    - three parallel requests answering 401 trigger exactly one `POST /api/auth/refresh` and all three are retried and resolve with the retried data;
    - a single 401 followed by a successful refresh is retried once and returns the retry's data; a retry that answers 401 again does not cause a second refresh;
    - a 401 on `/api/auth/refresh`, `/api/auth/login` or `/api/auth/logout` never triggers a refresh;
    - a failed refresh redirects once to `/login?next=<encoded path and query>`; `safeNextPath` returns `/` for `//evil.com`, `/\\evil.com`, `https://evil.com` and an empty value, and keeps `/records?page=2`;
    - a POST request carries `X-Requested-With: XMLHttpRequest` (and a GET does too);
    - an API error body maps to `ApiError` with the API's status, code and message; an HTML body maps to `unexpected_response`; a rejected fetch maps to `status 0`, `network_error` and the Spanish connection message;
    - `useSession()` outside `SessionProvider` throws;
    - `<Can permission="x">` renders nothing without `x`, renders children with `x`, and renders nothing while `/me` is loading;
    - `getServerApi()` sends the incoming cookies to `API_INTERNAL_URL` (mock `server-only` and `next/headers` with `vi.mock`) and throws when `API_INTERNAL_URL` is unset.
13. **Docs**:
    - `frontend/README.md`, "API client": describe the refresh middleware (single-flight, one retry, excluded auth paths, redirect with a safe `next`), `ApiError` and its messages, the server client and the `API_INTERNAL_URL` environment variable (what it points to, server-only), and the session helpers in `src/lib/auth/`.
    - `docs/FRONTEND.md`, "Folder structure": list the new files under `lib/api/` (`client.ts`, `server.ts`, `errors.ts`) and `lib/auth/` in the tree comments.

## Acceptance criteria
1. `cd frontend && npm ci && npm run test -- --run` passes, and the output includes a test showing three parallel 401 requests cause exactly one `POST /api/auth/refresh` and are all retried (requirement 12, first bullet).
2. `cd frontend && npm run test -- --run` includes passing tests for: retry once after refresh with no second refresh on a repeated 401; no refresh on the auth endpoints; redirect to `/login?next=...` on refresh failure and the `safeNextPath` cases listed in requirement 12.
3. `cd frontend && npm run test -- --run` includes a passing test that a non-GET request carries `X-Requested-With: XMLHttpRequest`.
4. `cd frontend && npm run test -- --run` includes passing tests that `useSession()` outside `SessionProvider` throws and that `<Can>` hides its children without the permission and while loading and shows them with it.
5. `cd frontend && npm run test -- --run` includes passing tests for the `ApiError` mapping (API body, HTML body, network error with the message "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.") and for `getServerApi()` forwarding cookies to `API_INTERNAL_URL` and throwing without it.
6. `cd frontend && npm run lint && npm run typecheck && npm run gen:api:check && npm run build` pass; `git diff origin/main -- frontend/src/lib/api/schema.d.ts openapi.json` is empty.
7. `frontend/src/lib/api/server.ts` starts with `import "server-only"`, and `frontend/package.json` lists `server-only` in `dependencies`.
8. `grep -rn "createContext" frontend/src/lib/auth` shows the context is created in a file whose context object is not exported (`grep -rn "export.*Context\b" frontend/src/lib/auth` finds no raw context export), and `frontend/src/lib/auth/index.ts` exports `SessionProvider`, `useSession`, `usePermission` and `Can`.
9. `frontend/src/app/providers.tsx` renders `SessionProvider` inside `QueryClientProvider`, sets `refetchOnWindowFocus: true`, keeps `ThemeProvider`, `NuqsAdapter` and `<Toaster />`, and has a comment marking where the command palette provider goes.
10. `frontend/README.md` mentions `API_INTERNAL_URL`, the refresh behaviour and `ApiError`; `docs/FRONTEND.md` "Folder structure" lists `client.ts`, `server.ts` and `errors.ts` under `lib/api/`.
11. The PR description lists the improvements made over the issue and the docs (at least the "X-Requested-With on every request" decision), each with its reason, or says there were none.

## Out of scope
- The login page, the app shell, the navigation menu and the command palette itself (only a placeholder comment).
- Any backend, `openapi.json`, `schema.d.ts` or database change; any change to the Jinja pages or `/api/auth/refresh/continue`.
- A front-end Dockerfile, compose service, nginx routing or setting `API_INTERNAL_URL` in any deployment file.
- Proactive refresh before expiry (a timer on `expires_at`), refresh on the server side, or retrying non-401 failures.
- A `fallback` prop on `<Can>`, role checks, or any feature folder under `src/features/`.
- Toasting errors automatically from the client (screens decide how to show an `ApiError`).
- Adding state libraries (`zustand`) or HTTP libraries other than `openapi-fetch`.

## Assumptions
- `X-Requested-With` goes on every request, GET included: intake decided it, and it is what the client already does and `docs/WEB.md` describes.
- Only a non-2xx refresh response redirects to `/login`; a network failure during refresh surfaces as the network `ApiError` instead: logging someone out over a connection blip would lose their work.
- No redirect when already on `/login`: avoids a redirect loop once the Next login page exists.
- The redirect target is `/login` as a full navigation (`window.location.assign`), not the Next router: during the migration `/login` is still served by Flask, and `lib` must not depend on `app`.
- `next` includes the query string: the user returns to the same filtered list; it is still restricted to same-origin relative paths.
- Unexpected (non-API-shaped) error bodies reuse the API's 500 message "Algo salió mal. Intenta de nuevo en unos minutos." with code `unexpected_response`: one generic Spanish message across the app, no new copy.
- `usePermission` returns false and `<Can>` renders nothing while the session is loading: hiding an action briefly is safer than flashing one the user can't use.
- The session query does not retry on 4xx: the refresh middleware already handled the 401, and repeating it would hammer `/api/auth/refresh`.
- `server-only` is added as a dependency (it is not installed today) because the intake requires the server client to be unimportable from client code, and it is the standard Next.js mechanism.
- A test for the server client is required even though the issue doesn't list one: cookie forwarding is the security-relevant part of it and is cheap to test with mocks.
