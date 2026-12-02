ESCALATE

## Summary
- Builds issue #127: the browser API client now does one shared token refresh when a request gets a 401, retries it once, and redirects to `/login?next=<safe path>` when the refresh is refused. It also adds a typed `ApiError`, a server-only `getServerApi()`, and `SessionProvider` / `useSession` / `usePermission` / `<Can>`.
- Gate round 1 passed (checks.sh exit 0), and the code and security reviews both say PASS with no findings. Their Notes are minor.
- All 11 acceptance criteria are met. I re-ran the four new Vitest files myself: 35/35 pass.
- I recommend holding the merge because project policy requires a person to check this: it touches the front-end session and login redirect, adds a new environment variable (`API_INTERNAL_URL`) and adds a dependency (`server-only`).

## Why
The work is complete, stays inside intake's Scope (front end only; no backend, `openapi.json`, schema, migration or deploy change) and is well tested. Even so, it is the front end's auth and session layer. It also introduces a new environment variable and a new npm dependency. Each of these requires escalation and a person's check before merging, because every push to `main` deploys.

## Acceptance criteria
1. Three parallel 401s cause one refresh and are all retried: met. The test is in `frontend/test/api-client.test.ts`, and I re-ran it: it passes.
2. One retry after a refresh, no second refresh, no refresh on the auth endpoints, the redirect and the `safeNextPath` cases: met. The tests pass. I read `login-redirect.ts`: it rejects `//`, `/\\` and any path that leaves the origin once parsed, which also covers the tab and newline tricks.
3. `X-Requested-With` on non-GET requests (and on GET): met (test passes; the header is set on the client by default).
4. `useSession` throws outside the provider, and `<Can>` hides its children while loading and without the permission and shows them with it: met (`session.test.tsx` passes).
5. `ApiError` mapping and `getServerApi` forwarding cookies and throwing without `API_INTERNAL_URL`: met (`api-errors.test.ts` and `api-server.test.ts` pass).
6. lint, typecheck, gen:api:check and build pass, and there is no schema or `openapi.json` diff: met. I took the passing commands from build.md. I confirmed myself that `git diff origin/main...HEAD -- openapi.json frontend/src/lib/api/schema.d.ts` is empty.
7. `server.ts` starts with `import "server-only"`, and `package.json` lists `server-only`: met (checked).
8. The context is not exported and `index.ts` exports the four helpers: met. The grep for a raw `Context` export finds nothing.
9. `providers.tsx` has the session provider inside the query provider, `refetchOnWindowFocus` and the placeholder: met (build.md and the code review).
10. Docs updated (`frontend/README.md` "API client", `docs/FRONTEND.md` folder tree): met (both are in the diff).
11. The PR description lists the improvements: met according to build.md. I did not check the PR text myself.

## For the human
Recommendation: don't merge yet

The work looks correct and complete. Merge it once you have checked the points below; project policy asks for that check because the change:
- **touches sessions and the login redirect** (refresh-token rotation and the `next` parameter). Look at the single-flight refresh and the retry in `frontend/src/lib/api/client.ts`, and at the open-redirect guard in `frontend/src/lib/api/login-redirect.ts`.
- **adds an environment variable**, `API_INTERNAL_URL`, which `frontend/src/lib/api/server.ts` reads. It is not set in any deploy file yet. That is in line with the spec, since no front-end container exists, but when it is set it must point to the internal Flask API, never an external host: the server client forwards every incoming cookie to it.
- **adds a dependency**, `server-only` (`^0.0.1`, the official Next.js package), in `frontend/package.json` and `package-lock.json`.

Optional follow-up from the security review, not a blocker: `server.ts` rebuilds the `Cookie` header from the decoded `cookies().getAll()` values. Forwarding the raw incoming header (or `cookieStore.toString()`) would send the cookies exactly as they arrived.

Files: `frontend/src/lib/api/client.ts`, `login-redirect.ts`, `errors.ts`, `server.ts`, `frontend/src/lib/auth/session-provider.tsx`, `frontend/src/app/providers.tsx`, `frontend/test/setup.ts` (it patches the global `Request` for all tests).
