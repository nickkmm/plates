VERDICT: PASS

## Summary
- Adds the Next app shell (sidebar, top bar, Ctrl/Cmd+K palette, status pages) and routes `/` to Next through `deploy/nginx/routes/shell.conf`.
- The change is front end only. There is no backend, API, schema or dependency change, and the only network calls are to the existing `/api/auth/me` and `/api/auth/logout`.
- Authorization stays on the server. Hiding nav entries by permission is only a convenience, and every legacy Flask page still checks permissions itself.
- No secrets, `.env`, `data/` or `*.xlsx` files are committed. `frontend/package.json` is unchanged.

## Findings
None.

## Notes
- `/` was Flask's login-protected `index()`. Now it is a static Next page that shows no data. An unauthenticated visitor sees only the skeleton until the API client's 401 handling sends them to `/login`, so no protected content becomes reachable.
- The landing redirect target comes only from `nav.ts` (`landingItem(permissions)`), never from the URL or the query, so there is no open redirect. Palette `href`s come from hard-coded nav entries and actions. `registerCommands` sources are internal code with no source registered yet. Later sources that build an `href` from server data should keep it a same-origin path, so that a `javascript:` or external URL can never reach `window.location.assign`.
- Logout goes through the typed `api` client (`POST /api/auth/logout`, which already exists). The full navigation to `/login` happens only after the server has cleared the cookies. On a failure the user is told and stays signed in, which is the correct direction.
- `(app)/error.tsx` logs the error to the browser console only and renders generic copy, so no internal error text appears in the UI. The username is the only session field rendered.
- `localStorage` holds only the sidebar's collapsed flag, which is not sensitive.
- The new nginx location `location = /` follows `routes/README.md` (no `proxy_set_header`), so the inherited `X-Real-IP` passthrough that the anti-spam relies on is unchanged.
