DECISION: ACCEPT
RISK: high
SURFACES: ui, security
RESCOPED: yes

## Summary
- Accepted the last cleanup task of the migration: the proxy sends everything except `/api/*` and `/healthz` to Next, the access cookie moves to path `/api`, and the leftover migration pieces are removed.
- Its dependency #168 is merged: Flask is JSON only now (`app/main.py`), so nothing but the proxy default and the old redirect branch still points page URLs at Flask.
- Rescoped one detail: the old URL redirects go into `deploy/nginx/nginx.conf` itself, not into a new `redirects.conf`. Any new file would need a new mount in `docker-compose.yml` and `.github/workflows/test.yml`, and the factory may not edit those two files.
- Rated high risk: it changes the auth cookie and the production proxy, and a mistake signs everyone out or breaks old links.

## Scope
Build:
- **Proxy.** In `deploy/nginx/nginx.conf`, `/api/` and `= /healthz` go to Flask (`$web`). `location /` (and so `/_next/` and every page) goes to Next (`$front`). Every redirect in today's `deploy/nginx/routes/*.conf` moves into `nginx.conf` with the same behaviour: `/precios`, `/produccion` and `/produccion/<id>`, `/declaraciones` and `/declaraciones/<id>`, `/cuadre` and `/cuadre/pdf` (range kept), `/usuarios`, `/usuarios/nuevo`, `/usuarios/<id>`, `/usuarios/roles`, `/usuarios/roles/nuevo`, `/usuarios/roles/<name>`, `/records` (query kept), `/records/<id>` and `/records/<id>/edit`, `/records/search-pdf`, `/review`, `/ingest` (query kept) and `/ingest/pdf`. They stay 301s with `absolute_redirect off`. The `/declaracion` path keeps reaching Next, where `next.config.ts` rewrites it. The `include /etc/nginx/routes/*.conf` line is removed and every file under `deploy/nginx/routes/` (README included) is deleted. Its useful notes go into a comment in `nginx.conf` or into the docs. No new `proxy_set_header` in any location.
- **Tests for the redirects.** `tests/test_nginx_conf.py` is rewritten to match: one test goes through the full list of old URLs and checks each maps to its target. Today's `routes/` checks become checks on `nginx.conf`.
- **Access cookie.** Login and refresh set `access_token` with `Path=/api`. On the same responses they also expire any `access_token` at `Path=/`, so the browser doesn't keep two. Logout and every other place that clears the cookie clear both paths. One API test shows that after login the only live access cookie has `Path=/api` and the `Path=/` one is expired. Another test does the same for refresh.
- **Removals.** Remove `GET /api/auth/refresh/continue` and its tests, and the non-`/api` redirect branch of `_refuse` in `app/shared/auth.py`: a missing or expired token is always a JSON 401. Then remove whatever only that branch used. Remove the `legacy` flag from `frontend/src/features/shell/nav.ts` and from what reads it (the nav link, the command palette and its stories). Leave the unrelated `delivery.legacy` field of orders alone.
- **Server-side fetch.** `frontend/src/lib/api/server.ts` forwards the request's cookies, and the access cookie won't reach page URLs anymore. Nothing imports it today, so remove it, or rewrite its comment so nobody uses it for user data.
- **Docs.** `docs/MIGRATION_PLAN.md` marks phases 1 to 6 done and updates the cookie and server-rendering decisions. The new rule goes in `docs/FRONTEND.md`: user data is fetched client-side only, because the access cookie isn't sent to page URLs. Also update `docs/ARCHITECTURE.md`, `docs/WEB.md` (the `refresh/continue` rows and the auth flow) and the comments in `docker-compose.yml` only if a person makes that edit (see below). Regenerate `openapi.json` and the typed client if the contract changes.

Left out:
- New screens (out of scope in the issue).
- Removing the now-unused `./deploy/nginx/routes` bind mounts in `docker-compose.yml` (proxy service) and `.github/workflows/test.yml` (the `nginx -t` job). The factory may not edit those files. Docker creates an empty folder for a missing bind source, so both keep working, but @nickkmm should remove those two lines by hand in a follow-up (or on this PR before merging). The PR description must say so.

## Why
The code has the pieces the issue names, and each is small. `nginx.conf` sends the default `location /` to Flask and pulls in 14 per-screen files from `deploy/nginx/routes/`. `app/auth/login.py` sets the access cookie through `_ACCESS_PATH`. `refresh_continue` in `app/auth/api.py` is only reached from `_refuse` in `app/shared/auth.py`, and `nav.ts` has `legacy: false` on every entry. Done as one PR, the change is easy to review. It is still high risk because it changes the production cookie and proxy. The `routes` directory is bind-mounted in `docker-compose.yml` and `test.yml`, which the factory can't change, so the redirects go inline in `nginx.conf`.
