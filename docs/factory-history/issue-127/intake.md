DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: the typed API client with single-flight token refresh, a server-side client, typed API errors, and the session provider with `useSession`, `usePermission` and `<Can>`.
- The dependency (#126, the shared form components) is merged, and the backend endpoints this needs (`/api/auth/me`, `/api/auth/refresh`) and the error shape already exist.
- Rated high risk because it is the front end's auth and session layer: a refresh loop, a leaked session, or an open redirect through `next` would be costly.
- Small clarifications below (X-Requested-With on every request, no refresh loop, a safe `next`) so the build matches what the API already enforces.

## Scope
Build, in `frontend/`:
- **Browser client** (`src/lib/api/client.ts`, which today is a bare `openapi-fetch` client): same origin, cookies included, typed on the generated schema. Middleware:
  - Sends `X-Requested-With: XMLHttpRequest`. The issue says "every non-GET request"; the current client already sends it on every request and docs/WEB.md requires it on `/api` calls, so keep it on all requests (acceptance criterion 3 still holds). Record this in the PR description.
  - On a `401`, calls `POST /api/auth/refresh` once for every request waiting at that moment (single-flight), then retries each original request once. A request that gets 401 again after the retry is not refreshed again.
  - Never tries to refresh on the refresh call itself or on `/api/auth/login` / `/api/auth/logout` (no loops).
  - When refresh fails, sends the user to `/login?next=<current path and query>`; `next` is always a same-origin relative path (starts with a single `/`), never an absolute or protocol-relative URL.
- **Server client** (`src/lib/api/server.ts`): for server components and route handlers, calls `API_INTERNAL_URL` from the environment and forwards the incoming request's cookies. It must never be importable from client code (mark it server-only) and never share state between requests. No refresh on the server; a 401 there surfaces as an `ApiError`.
- **Error mapping**: a typed `ApiError { status, code, message }` built from the API body `{ "error": { "code", "message" } }` (`app/shared/api.py`), using the API's Spanish message. Network failures become an `ApiError` with the message "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." Unexpected bodies get a generic Spanish message, never a raw stack or HTML.
- **Session** (`src/lib/auth/`): `SessionProvider` loads `GET /api/auth/me` through TanStack Query; exposes `useSession()` (user, permissions, loading state), `usePermission(code)` (boolean) and `<Can permission="...">` (renders children only when the permission is held, nothing while loading). Hooks throw outside the provider; the raw context is not exported; the value is memoized.
- **Providers** (`src/app/providers.tsx`): add the `SessionProvider` inside the existing `QueryClientProvider` (set refetch on window focus), keep the toaster, theme and nuqs adapter, and leave a clearly marked placeholder for the command palette provider.
- **Tests** (Vitest, mocked fetch): three parallel 401s cause exactly one refresh and are all retried; retry after refresh succeeds; refresh failure redirects with a safe `next`; a non-GET request carries `X-Requested-With`; `useSession()` outside the provider throws; `<Can>` hides content without the permission and shows it with it; network error maps to the Spanish message.
- `lint`, `typecheck`, `test -- --run` and `build` pass; the PR description lists improvements made (or says there were none).

Left out (as the issue says): the login page and the app shell/navigation menu. No backend, schema or `openapi.json` changes are expected.

## Why
The request is a well-defined slice of docs/MIGRATION_PLAN.md phase 3 and fits one PR: `frontend/src/lib/api/client.ts` exists but has no refresh or error handling, `src/lib/auth/` is an empty placeholder, and `src/app/providers.tsx` already notes the session provider is pending. The API side is ready: `openapi.json` has `/api/auth/me` and `/api/auth/refresh`, and `app/shared/api.py` defines the error body this maps.
