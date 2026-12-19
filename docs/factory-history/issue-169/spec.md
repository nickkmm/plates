# Route every page to Next, narrow the access cookie to /api, drop the migration shims

> Issue #169: Route everything to Next, narrow the access cookie and drop the migration shims

## Summary
- The proxy's default `location /` goes to Next (`$front`). Only `/api/` and `= /healthz` still go to Flask. Every old-URL 301 from `deploy/nginx/routes/*.conf` moves inline into `deploy/nginx/nginx.conf`, and the `routes/` folder is deleted. This follows intake: no new `redirects.conf`, because a new file would need a new bind mount in files the factory may not edit.
- The `access_token` cookie is set at `Path=/api`. Login and refresh also expire any old `access_token` at `Path=/`, and logout clears both paths.
- Removed: `GET /api/auth/refresh/continue` and its tests, the redirect branch of `_refuse` (a missing or expired token is always the JSON 401), the `legacy` flag of the shell nav and palette, and the cookie-forwarding `frontend/src/lib/api/server.ts`.
- Docs record phase 6 as done and add the new rule: user data is fetched client-side only.
- High risk: a mistake here signs everyone out or breaks old links, so tests pin the cookie headers and the full redirect list.

## Context
**Proxy.** `deploy/nginx/nginx.conf` (server block, `listen 8000`) works like this today:
- `$web` (`http://plates-web:8000`) and `$front` (`http://plates-front:3000`) are variables, resolved per request by `resolver 127.0.0.11`.
- The four pass-through `proxy_set_header` lines are set once at server level. A location that sets its own header drops all four, and `antispam.client_ip` needs `X-Real-IP`.
- `location /api/`, `location = /healthz` and `location /` go to `$web`. `location /_next/` goes to `$front`.
- `include /etc/nginx/routes/*.conf;` pulls in 14 files from `deploy/nginx/routes/`, plus that folder's `README.md`.

What the route files do:
- `cash-summary.conf`, `customers.conf`, `declarations.conf`, `duplicates.conf`, `inventory.conf`, `login.conf`, `orders.conf`, `pos.conf`, `prices.conf`, `production.conf`, `public-declaration.conf`, `roles.conf`, `shell.conf` and `users.conf` send their Next path to `$front`.
- Some of them also answer the old URLs with `absolute_redirect off; return 301 ...;`:

| Old URL | 301 target |
|---|---|
| `= /precios` | `/prices` |
| `= /produccion` | `/production` |
| `~ ^/produccion/(\d+)$` | `/production?order=$1` |
| `= /declaraciones` | `/declarations` |
| `~ ^/declaraciones/(\d+)$` | `/declarations?declaration=$1` |
| `= /cuadre` | `/cash-summary?from=$arg_desde&to=$arg_hasta` |
| `= /cuadre/pdf` | `/api/cash-summary/pdf?from=$arg_desde&to=$arg_hasta` |
| `= /usuarios` | `/users` |
| `= /usuarios/nuevo` | `/users?user=new` |
| `~ ^/usuarios/(\d+)$` | `/users?user=$1` |
| `= /usuarios/roles` | `/users/roles` |
| `= /usuarios/roles/nuevo` | `/users/roles?role=new` |
| `~ ^/usuarios/roles/([A-Za-z0-9_]+)$` | `/users/roles?role=$1` |
| `= /records` | `/orders$is_args$args` |
| `~ ^/records/(\d+)(?:/edit)?$` | `/orders?order=$1` |
| `= /records/search-pdf` | `/orders?lookup=1` |
| `= /review` | `/orders/duplicates` |
| `= /ingest` | `/orders/new$is_args$args` |
| `= /ingest/pdf` | `/orders/new` |

`/declaracion` reaches Next, where `frontend/next.config.ts` rewrites it to `/declaration`. `next.config.ts` also copies some of these redirects for `next dev`. That stays as it is.

**Proxy tests.** `tests/test_nginx_conf.py` reads the config as text:
- It has helpers `_without_comments`, `_location_bodies` and `_compose_services`.
- Today it has one test per route file (`ROUTES_DIR`), and `test_resolver_body_size_and_routes_include` asserts the `include` line.
- `tests/test_compose.py` imports `_compose_services` from it, so that helper must stay.
- `docker-compose.yml` (proxy service, line ~203) and `.github/workflows/test.yml` (nginx `-t` job, line ~131) bind-mount `./deploy/nginx/routes`. The factory can't edit either file (see Out of scope).

**Access cookie.** `app/auth/login.py`:
- Sets `_ACCESS_PATH = "/"` and `_REFRESH_PATH = "/api/auth"`.
- `_set_cookie` and `_delete_cookie` (httpOnly, SameSite=Lax, Secure by `COOKIE_SECURE`) do the work.
- `set_token_cookies` sets both cookies. `clear_access_cookie` and `clear_token_cookies` clear them.

Callers in `app/auth/api.py`:
- `_signed_in` (login), `refresh` (`clear_token_cookies` on a 401) and `logout` (`clear_token_cookies`).
- `refresh_continue` (lines ~124-146). It is the only user of `login_url` outside `app/shared/auth.py`.

**Auth guard.** `app/shared/auth.py`:
- `_refuse()` answers `http_error_response(401)` for an `/api` request. Otherwise it redirects to `auth_api.refresh_continue` when the token expired, or to `login_url(_next_target())`.
- Only that branch uses `_next_target`, `login_url`, `LOGIN_PATH`, `g.access_token_expired` and the `ExpiredTokenError` and `redirect`/`url_for` imports.
- `is_safe_next` and `login_url` have unit tests in `tests/core/test_auth.py`. `app/main.py` (line ~26) mentions `refresh/continue` in its docstring.

**Auth tests.**
- `tests/api/test_auth_api.py` asserts `Path=/` on the access cookie at login (line ~59, ~97) and at refresh (~212). Its `_set_cookies` helper keys cookies by name, so it can't see two `access_token` headers yet.
- `tests/api/test_token_flow.py` holds the `refresh_continue` tests (lines ~49-110).
- `tests/api/_helpers.py` `set_access_token` sets the test cookie at `path="/"`. That still reaches `/api`, so it may stay.

**Front end.**
- `frontend/src/features/shell/nav.ts`: `NavEntry.legacy`, set to `false` on every entry. `isLegacyHref(href)` returns `activeNavEntry(pathname)?.legacy ?? true`, which today means "plain `<a>` when no nav entry matches".
- `index.ts` re-exports `isLegacyHref`.
- `components/app-link.tsx` uses `isLegacyHref`.
- `components/nav-link.tsx` renders `item.legacy ? <a> : <Link>`.
- `components/nav-link.stories.tsx` sets `legacy: false`.
- `commands.ts`: `Command.legacy?`.
- `components/command-palette.tsx`: `COMMANDS` entries with `legacy: false`, and `handleSelect` uses `window.location.assign` when legacy.
- `components/command-palette-view.stories.tsx` sets `legacy: false`.
- `frontend/src/features/orders/components/story-fixtures.ts` has `delivery.legacy`, an unrelated API field that stays.
- `frontend/src/lib/api/server.ts` (`getServerApi`) forwards the request cookies to Flask. Nothing imports it. The browser client `frontend/src/lib/api/client.ts` already refreshes on 401 in the browser.
- There is no `middleware.ts`, and no server component reads cookies.

**Docs that describe the old state.**
- `docs/MIGRATION_PLAN.md`: the Decisions rows "Token storage in the browser" and "Server-rendered Next pages", and "Phase 6: cleanup".
- `docs/ARCHITECTURE.md`: the "In-stack proxy" paragraph, around line 200.
- `docs/WEB.md`:
  - the auth flow, lines ~100-135;
  - the `refresh/continue` row, ~219;
  - the CSRF paragraph, ~262;
  - the API section, ~286;
  - "Public routes", ~718;
  - and every `deploy/nginx/routes/...` mention, such as the `/declarations` row at ~61.
- `docs/FRONTEND.md`: the `server.ts` line in the layout (~69) and the `deploy/nginx/routes/*.conf` mentions (~355, 403, 519, 739, 802, 875, 927, 1063, 1105, 1168, 1245).
- `docs/LOCAL_DEVELOPMENT.md`: line ~64, and the paragraph after it about Flask redirecting to `/login`.

## Requirements
1. **Proxy routing.** In `deploy/nginx/nginx.conf`:
   - `location /api/` and `location = /healthz` keep `proxy_pass $web;`.
   - `location /` becomes `proxy_pass $front;`.
   - `location /_next/` may stay or be dropped, since `/` covers it.
   - No other location proxies to `$web`.
   - The `include /etc/nginx/routes/*.conf;` line is removed.
   - The header comment describes the new routing.
2. **Redirects inline.** Every old-URL redirect in the Context table is a `location` block in `nginx.conf` with the same match (exact or regex), `absolute_redirect off;` and the same `return 301 <target>;`. Query handling stays the same: `/records` and `/ingest` keep `$is_args$args`, and `/cuadre` and `/cuadre/pdf` map `desde`/`hasta` to `from`/`to`. A short comment in `nginx.conf` keeps the useful notes from the deleted files:
   - why `absolute_redirect off`;
   - that the `/usuarios/<id>` regex is digits-only, so it leaves `/usuarios/roles...` alone;
   - that `/declaracion` is rewritten by `next.config.ts`.
   - The per-screen `proxy_pass $front` blocks are not copied, because `location /` covers them.
3. **No per-location headers.** No location in `nginx.conf` sets `proxy_set_header`. The four server-level pass-through headers, `resolver 127.0.0.11`, `client_max_body_size 40m` and the proxy timeouts are unchanged.
4. **Delete `deploy/nginx/routes/`**, every `.conf` file and its `README.md` included.
5. **Proxy tests.** Rewrite `tests/test_nginx_conf.py`:
   - Drop `ROUTES_DIR` and every per-file test. Keep `_compose_services`, which `tests/test_compose.py` imports, and keep the header, compose and CI-image tests.
   - Add one test that parses every `location` of `nginx.conf` and checks the full list of old URLs and targets in the Context table, in a single table in the test. Each old URL must map to a block whose body is exactly `absolute_redirect off; return 301 <target>;`.
   - Add one test that checks sample paths against the regex locations. Matches: `/records/42` and `/records/42/edit` give `42`, `/usuarios/12`, `/usuarios/roles/point_of_sale`, `/produccion/7`, `/declaraciones/7`. Non-matches: `/usuarios/roles` for the users regex, `/records/search-pdf`, `/records/42/save`.
   - Add tests that assert `location /` and `location /api/` / `= /healthz` route as in requirement 1, and that the `include` line is gone.
6. **Access cookie path.** In `app/auth/login.py`, set `_ACCESS_PATH = "/api"`.
   - `set_token_cookies` sets `access_token` at `Path=/api` and also expires `access_token` at `Path=/`, using the same `_delete_cookie` attributes. Login and refresh therefore send both headers.
   - `clear_access_cookie` / `clear_token_cookies` clear `access_token` at both `/api` and `/`, and the refresh cookie at `/api/auth`.
   - Name the legacy path in one constant with a comment saying it cleans up cookies left from before phase 6.
   - Update the module docstring.
7. **Remove `refresh/continue`.** Delete `refresh_continue` from `app/auth/api.py`, its imports that become unused (`login_url`, `redirect`, `urlparse`, `BaseResponse`, if nothing else uses them) and its tests in `tests/api/test_token_flow.py`. Keep the 401/403 guard tests, the Flask-has-no-`/login` tests and `test_me_with_an_expired_token_is_still_a_json_401`, and update that file's docstring.
8. **`_refuse` is always the JSON 401.** In `app/shared/auth.py`, `_refuse()` returns `http_error_response(401)` for every request.
   - Remove what only the redirect branch used: `_next_target`, `login_url`, `LOGIN_PATH`, the `access_token_expired` bookkeeping in `_load`, and the `ExpiredTokenError`, `redirect`, `url_for` and `urlencode` imports.
   - `is_safe_next` is removed too if nothing outside its tests uses it.
   - Their tests in `tests/core/test_auth.py` go with them.
   - The module docstring and `app/main.py`'s docstring no longer mention the redirects or `refresh/continue`.
   - `ruff` and `mypy` stay clean.
9. **OpenAPI.** `refresh/continue` is registered with `doc_ui=False`, so `openapi.json` should not change. Run `python -m app.openapi_export` and `npm run gen:api:check`. If either reports a change, regenerate and commit it.
10. **Remove the `legacy` flag.**
    - Remove `legacy` from `NavEntry` and every entry in `frontend/src/features/shell/nav.ts`, and update the config comment.
    - `NavLink` always renders `next/link`.
    - Remove `legacy` from `Command` (`commands.ts`), from `COMMANDS` in `command-palette.tsx` and from the two stories. `handleSelect` always calls `router.push`.
    - Rename `isLegacyHref` to `isFullPageHref` with the same behaviour as today: true when no nav entry matches the href's path, such as `/api/...` downloads. Update `index.ts` and `app-link.tsx` to match.
    - Leave `delivery.legacy` and the generated `schema.d.ts` alone.
    - After this, `rg -n "legacy" frontend/src -g '!**/schema.d.ts'` lists only `delivery.legacy` uses.
11. **Frontend test.** Add a Vitest test next to `nav.ts` for `isFullPageHref`:
    - `/orders`, `/orders/new?x=1` and `/` return false;
    - `/api/cash-summary/pdf?from=` returns true.
12. **Server-side fetch.** Delete `frontend/src/lib/api/server.ts`. Nothing imports it, and with the cookie at `/api` it can't carry the user. Remove its line from the `docs/FRONTEND.md` layout. If removing it leaves `server-only` unused in `package.json`, leave the dependency in place.
13. **Docs.**
    - `docs/MIGRATION_PLAN.md`:
      - mark phases 1 to 6 done;
      - the "Token storage in the browser" row says the access cookie is at `/api` (with the `/` cleanup);
      - the "Server-rendered Next pages" row says user data is fetched client-side only, because the access cookie isn't sent to page URLs;
      - the Phase 6 text says the cookie-path half is done.
    - `docs/FRONTEND.md`: add that rule under "Rules": no server component or route handler fetches user data, it goes through the browser client and TanStack Query. Replace every `deploy/nginx/routes/<x>.conf` mention with `deploy/nginx/nginx.conf`.
    - `docs/ARCHITECTURE.md`: rewrite the "In-stack proxy" routing sentences. `/api/` and `/healthz` go to Flask, everything else to Next, and the old-URL 301s are in `nginx.conf`. Note that the `routes` bind mount in `docker-compose.yml` is left over and is removed by hand.
    - `docs/WEB.md`: the auth flow says without a valid token every request gets the JSON 401. Remove the `refresh/continue` row and mentions, including CSRF, API and "Public routes". The cookie is described at `Path=/api` with the `/` cleanup. `deploy/nginx/routes/...` mentions point to `nginx.conf`.
    - `docs/LOCAL_DEVELOPMENT.md`: line ~64 says the proxy sends every page to Next. Drop the paragraph about Flask redirecting to `/login`.
    - `CLAUDE.md` needs no change unless a sentence there says otherwise. Check it with `rg -n "routes/|refresh/continue|legacy" CLAUDE.md`.
14. **PR description.** It says that the `./deploy/nginx/routes` bind mounts in `docker-compose.yml` (proxy service) and `.github/workflows/test.yml` (nginx job) are now unused and must be removed by hand. Docker creates an empty folder for a missing source, so both keep working until then. It also lists the improvements made over the issue (or "none"), each with its reason (issue AC 6).

## Acceptance criteria
1. **The access cookie is at `/api` after login.** A new test in `tests/api/test_auth_api.py` reads the raw `Set-Cookie` headers of `POST /api/auth/login`, not a dict keyed by name. It shows one live `access_token` with `Path=/api` (`HttpOnly`, `SameSite=Lax`) and one `access_token` at `Path=/` that is expired (`Max-Age=0` or a past `Expires`). Run `pytest tests/api/test_auth_api.py`.
2. **The same holds after refresh.** A test of `POST /api/auth/refresh` checks the same two headers, in the same file.
3. **Logout and a failed refresh clear both paths.** `POST /api/auth/logout` and a failed refresh expire `access_token` at both `/api` and `/`, and `refresh_token` at `/api/auth`, checked by a test in the same file. Existing assertions of `Path=/` for the live access cookie now expect `Path=/api`.
4. **`refresh/continue` is gone.** `rg -n "refresh_continue|refresh/continue" app tests frontend/src docs/WEB.md docs/ARCHITECTURE.md docs/FRONTEND.md docs/MIGRATION_PLAN.md openapi.json` finds nothing, and `GET /api/auth/refresh/continue` answers 404 (a test in `tests/api/test_token_flow.py`).
5. **A token-less non-`/api` request is a JSON 401.** A test calls a view behind `@permission_required` or `@authenticated` without the `/api` marker, with no token and with an expired token. It gets a JSON 401, never a 302. `rg -n "_next_target|access_token_expired|LOGIN_PATH" app` finds nothing.
6. **The `routes/` folder is gone.** `git ls-files deploy/nginx/routes` prints nothing, and `rg -n "include /etc/nginx/routes" deploy` finds nothing.
7. **Pages go to Next, the API to Flask.** In `deploy/nginx/nginx.conf`, `location /` has `proxy_pass $front;` and only `location /api/` and `location = /healthz` have `proxy_pass $web;`. `tests/test_nginx_conf.py` asserts this.
8. **Every old URL redirects to its Next page.** `tests/test_nginx_conf.py` has one test over the full old-URL table in Context (19 entries) that checks each maps to its relative 301 target, and a test of the regex samples in Requirement 5. Run `pytest tests/test_nginx_conf.py tests/test_compose.py`.
9. **No location sets its own headers.** `test_no_location_sets_its_own_headers` still passes, and the four pass-through headers are present.
10. **The `legacy` flag is gone.** `rg -n "legacy" frontend/src -g '!**/schema.d.ts'` lists only `delivery.legacy` lines (the orders story fixture and the orders feature). `rg -n "isLegacyHref" frontend/src` finds nothing.
11. **`isFullPageHref` has a test.** The new Vitest test passes: `cd frontend && npm run test -- --run`.
12. **No server-side client is left.** `frontend/src/lib/api/server.ts` does not exist, and `rg -n "getServerApi|lib/api/server" frontend/src docs` finds nothing.
13. **The rule is documented.** `docs/FRONTEND.md` contains the rule that user data is fetched client-side only because the access cookie is on `/api`. `docs/MIGRATION_PLAN.md` marks phases 1 to 6 done and its Decisions table has no "Forward the user's cookies" text. `rg -n "deploy/nginx/routes" docs README.md CLAUDE.md` finds nothing, except the one ARCHITECTURE.md note about the leftover bind mount.
14. **The contract is unchanged or regenerated.** `python -m app.openapi_export` leaves `openapi.json` unchanged (or the change is committed), and `cd frontend && npm run gen:api:check` passes.
15. **The front end still builds.** `cd frontend && npm run lint && npm run typecheck && npm run build` pass.
16. **The PR description is complete.** It states the two hand-removals (the `docker-compose.yml` and `test.yml` bind mounts) and lists the improvements made, or says there were none.

## Out of scope
- Editing `docker-compose.yml` or `.github/workflows/*`, including removing the `./deploy/nginx/routes` bind mounts or their comments. A person does that by hand. Leave `web.Dockerfile` and migrations alone too.
- A new `deploy/nginx/redirects.conf` or any other new file under `deploy/nginx/`, since it would need a new mount.
- New screens, or any visible UI change.
- Changing `frontend/next.config.ts`: its dev redirects and the `/declaracion` rewrite stay.
- The refresh-cookie path (`/api/auth`), token lifetimes, SameSite or Secure.
- Server-side rendering of user data, or a Next middleware that reads cookies.
- The `delivery.legacy` field of orders.
- Adding a curl or Playwright job to CI.
- Changing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- **The redirects go inline in `nginx.conf`, not in `redirects.conf`.** Intake's binding rescope: a new file needs a mount the factory can't add.
- **The `/api` access cookie is read first during the switch.** A browser that still holds an old `access_token` at `Path=/` sends it to `/api` until its next login or refresh. Browsers send the longer-path cookie first, and Werkzeug's `request.cookies.get` takes the first, so the new `/api` cookie wins once it exists. Nobody is signed out by the deploy.
- **`isFullPageHref` keeps today's behaviour** (a plain `<a>` only when no nav entry matches) instead of "`/api/` only". It is the smallest change with no behaviour change, and `/api` downloads still get a full page load.
- **`server.ts` is deleted, not just re-commented.** Nothing imports it, and keeping a cookie-forwarding client invites the mistake the new rule forbids.
- **`/_next/` may be folded into `location /`.** Both go to `$front`, so the builder's choice changes nothing.
- **No 21st.dev search and no page pattern.** The UI part of this job removes a dead flag with no visible change, so `docs/FRONTEND.md`'s design workflow doesn't apply.
- **`is_safe_next` and `login_url` are removed if `refresh_continue` and `_refuse` were their only users.** Leaving them would be dead code that `ruff` won't flag but reviewers would.
