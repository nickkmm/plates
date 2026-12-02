STATUS: READY

# Build: API client with token refresh, session provider and permission helpers

## Summary
- The browser `api` client now refreshes the session on a 401 (single-flight `POST /api/auth/refresh`, one retry, no refresh on the auth endpoints) and redirects once to `/login?next=<safe path>` when the refresh is refused.
- New typed `ApiError` (API body, `unexpected_response`, `network_error`) with `unwrap()`, and a server-only `getServerApi()` that forwards cookies to `API_INTERNAL_URL`.
- New `src/lib/auth/`: `SessionProvider`, `useSession`, `usePermission`, `<Can>`, mounted in `providers.tsx`.
- Vitest coverage for every criterion; lint, typecheck, gen:api:check, build and checks.sh pass. Draft PR #208.

## Changes
- `frontend/src/lib/api/client.ts`: refresh middleware (request clone per id, shared refresh promise cleared on settle, retry via plain `fetch` so a second 401 is returned as is, network failures mapped through `onError`); `fetch` looked up per call.
- `frontend/src/lib/api/errors.ts` (new): `ApiError`, `apiErrorFromBody`, `apiErrorFromResponse`, `networkError`, `unwrap`, `toNetworkError` (onError helper; passes AbortError through).
- `frontend/src/lib/api/login-redirect.ts` (new): `safeNextPath`, `loginRedirectPath` (null on `/login`), `redirectToLogin` (`window.location.assign`).
- `frontend/src/lib/api/server.ts` (new): `import "server-only"`, `getServerApi()`.
- `frontend/src/lib/auth/` (new): `session-keys.ts`, `session-provider.tsx` (private context, `SessionProvider`, `useSession`), `use-permission.ts`, `can.tsx`, `index.ts`; `.gitkeep` removed.
- `frontend/src/app/providers.tsx`: `refetchOnWindowFocus: true`, `SessionProvider` inside `QueryClientProvider`, command palette placeholder comment, updated header comment.
- `frontend/package.json`, `package-lock.json`: `server-only` dependency.
- `frontend/test/`: new `api-client.test.ts`, `api-errors.test.ts`, `api-server.test.ts`, `session.test.tsx`; `page.test.tsx` mocks `/api/auth/me`; `setup.ts` makes `Request` resolve relative URLs against the jsdom page (Node's `Request` rejects them).
- `frontend/README.md` ("API client"), `docs/FRONTEND.md` ("Folder structure").

## Acceptance criteria
1. [x] `npm ci && npm run test -- --run` passes (21 files, 104 tests); `api-client.test.ts` "refreshes once for three parallel 401s and retries all of them" asserts one refresh, 6 `/me` calls, all three resolve with retried data.
2. [x] Passing: "retries once after a refresh and returns the retry's data", "returns a second 401 as is, without a second refresh", "never refreshes on a 401 from POST /api/auth/{refresh,login,logout}", "redirects once to /login with the current path" (`/login?next=%2Frecords%3Fpage%3D2`), `safeNextPath` returns `/` for `//evil.com`, `/\\evil.com`, `https://evil.com`, empty (plus tab trick and `records`) and keeps `/records?page=2`.
3. [x] "sends X-Requested-With on a POST and on a GET" passes.
4. [x] `session.test.tsx`: "throw outside SessionProvider" (useSession, usePermission, Can), Can hides while loading, hides without the permission, shows with it.
5. [x] `api-errors.test.ts` (API body, HTML/empty/unexpected JSON, network message) and `api-server.test.ts` (cookies `access_token=abc; theme=dark` sent to `http://web:8000/api/auth/me` with trailing slash trimmed, no refresh on 401, throws without `API_INTERNAL_URL`) pass; the browser client test also checks a rejected fetch gives `ApiError` status 0 / `network_error` / the Spanish message.
6. [x] `npm run lint`, `typecheck`, `gen:api:check` ("schema.d.ts matches openapi.json"), `build` pass; `git diff origin/main --stat -- frontend/src/lib/api/schema.d.ts openapi.json` is empty.
7. [x] `head -1 frontend/src/lib/api/server.ts` prints `import "server-only";`; `package.json` dependencies list `"server-only": "^0.0.1"`.
8. [x] `grep -rn createContext frontend/src/lib/auth` shows only `session-provider.tsx:23: const SessionContext = ...` (not exported); `grep -rn "export.*Context\b"` finds nothing; `index.ts` exports `SessionProvider`, `useSession`, `usePermission`, `Can`.
9. [x] `providers.tsx`: `SessionProvider` inside `QueryClientProvider`, `refetchOnWindowFocus: true`, `ThemeProvider`, `NuqsAdapter`, `<Toaster />` kept, `TODO(command palette)` comment.
10. [x] README "API client" covers `API_INTERNAL_URL`, the refresh behaviour and `ApiError`; FRONTEND.md tree lists `client.ts`, `server.ts`, `errors.ts` (and `login-redirect.ts`) under `lib/api/` and the auth helpers.
11. [x] PR #208 description has "Improvements over the issue and docs", starting with X-Requested-With on every request, each with its reason.

## Validation
- `cd frontend && npm ci`: ok.
- `npm run test -- --run`: pass (104/104).
- `npm run lint`: pass (no warnings). `npm run typecheck`: pass. `npm run gen:api:check`: pass. `npm run build`: pass.
- `TEST_POSTGRES_DB=plates_test_32 bash factory/checks.sh`: exit 0 (713 passed; DB tests skipped locally, Postgres not reachable; no Python change in this branch).

## Log
### Round 1
- Set up `.venv` and `npm ci` in the worktree; built the spec in three commits (client/errors/server, session, docs), pushed and opened draft PR #208.
- Design notes: the redirect happens inside the shared refresh promise, so it fires once however many requests failed; the retry uses a clone taken in `onRequest` and bypasses the middleware, so a second 401 can't refresh again; `redirectToLogin` lives in `login-redirect.ts` so tests mock it with `vi.mock`.
- `test/setup.ts` gained a `Request` shim because Node's `Request` rejects the client's same-origin relative URLs under jsdom.
