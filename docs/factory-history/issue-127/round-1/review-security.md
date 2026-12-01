VERDICT: PASS

## Summary
- The branch is front-end only. It adds the browser API client's 401 handling (one shared `POST /api/auth/refresh` at a time, one retry, then a redirect to `/login?next=`), a typed `ApiError`, a server-only client that forwards cookies to `API_INTERNAL_URL`, and the session and permission helpers.
- The refresh runs once even when many requests fail together, so the rotating refresh token isn't reused and the session isn't revoked. `/api/auth/refresh`, `/login` and `/logout` never trigger a refresh, and a retried request is never refreshed again, so there are no refresh loops.
- `safeNextPath` rejects `//host`, `/\\host`, absolute URLs and tab or newline tricks, so the login redirect can't be turned into an open redirect.
- Error mapping never shows a raw response body to the user. There are no secrets in the change. The only new dependency is `server-only` (MIT, the official Next.js package, with a lockfile integrity hash).

## Findings
None.

## Notes
- frontend/src/lib/api/server.ts:20 builds the `Cookie` header from `cookies().getAll()` as `name=value` pairs. Next decodes cookie values when it parses them, so a value that contained an encoded `;` or `=` would be sent to Flask in a different shape. The only person who could set such a cookie is the caller, against their own session, so this isn't exploitable today. Forwarding the raw header (`(await headers()).get("cookie")`) or `cookieStore.toString()` would send the cookies exactly as they arrived.
- The server client forwards every incoming cookie (theme and so on) to the internal API. This is acceptable because `API_INTERNAL_URL` is trusted, server-only configuration. It must never be set to an external host.
- `<Can>` and `usePermission` only hide parts of the screen. Access is still enforced by Flask's `permission_required` on every `/api` route, and future screens must not treat `<Can>` as access control.
- The refresh redirect uses `window.location.assign` with a path built from `encodeURIComponent(safeNextPath(...))`, and the target is always `/login?next=...` on the same origin.
