# Deploy the front end behind an in-stack nginx proxy

> Issue #123: Deploy the front end: plates-front container and an in-stack nginx proxy

## Summary
- Adds a `plates-front` container that runs the Next.js standalone build, and a `plates-proxy` nginx container inside this compose stack.
- The proxy takes over the `plates_web` alias on the `edge` network. The informes nginx keeps proxying to `plates_web:8000` and needs no change.
- Routing: `/api/`, `/healthz` and everything else go to Flask. `/_next/` goes to Next. Per-screen switches go in `deploy/nginx/routes/*.conf`, which holds only a README for now.
- The proxy passes `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` and `Host` through unchanged, so the public form's anti-spam check keeps seeing the real client IP. A pytest test checks the config statically, and a documented curl check confirms it end to end.
- CI gets a job that runs `nginx -t` in the pinned image. ARCHITECTURE.md and LOCAL_DEVELOPMENT.md are updated.

## Context
- `docker-compose.yml` has three services: `db` (`plates-db-1`), `web` (`plates-web`, built from `web.Dockerfile`, published on `127.0.0.1:8000`, networks `internal` and `edge`, with the `edge` alias `plates_web`) and `dozzle` (`plates-dozzle`, alias `plates_dozzle`). Every service uses the same `logging` block (json-file, `max-size: "10m"`, `max-file: "3"`). `edge` is the external network `informes_informes_net`, which the informes stack's nginx shares. That nginx proxies `placas.ingse.co` to `plates_web:8000` and handles TLS.
- **Name-collision gotcha** (comment on `web` in `docker-compose.yml`, and `docs/ARCHITECTURE.md`, "Deployment"): on `edge`, plain service names like `db` can resolve to the informes stack's containers. A container on `edge` (the proxy will be one) must reach its upstreams by their unique container names, `plates-web` and `plates-front`, and never by `web` or `front`.
- `web.Dockerfile` runs gunicorn on `0.0.0.0:8000` with `--timeout 120` and `--access-logfile -`. Its access log uses gunicorn's default format, which does not show `X-Real-IP`.
- `app/web/app.py` serves `GET /healthz`, which returns `{"status": "ok"}`. `MAX_CONTENT_LENGTH` is 12 MB. `app/declarations/public_routes.py` raises the limit to `MAX_REQUEST_BYTES = 40 * 1024 * 1024` for the public form. Staff can download PDFs and zips through `send_file` in `app/declarations/routes.py` and `app/shared/uploads.py`.
- `app/declarations/antispam.py` `client_ip()` trusts `X-Real-IP` before `request.remote_addr`. Its docstring explains that this is safe because the app is reachable only through the shared nginx. `tests/web/test_antispam.py` covers it.
- `frontend/` is the Next 16 app from #122. `frontend/next.config.ts` sets `output: "standalone"`, `frontend/.nvmrc` is `26`, and `package.json` has `npm run build`. There is no `frontend/public/`, so all of Next's static assets live under `/_next/`. `frontend/src/lib/api/client.ts` uses `baseUrl: ""` (same origin), and nothing in `frontend/src` reads `API_INTERNAL_URL` yet.
- `.dockerignore` does not exclude `frontend/node_modules`, `frontend/.next`, `.venv` or `.worktrees`.
- CI: `.github/workflows/test.yml` has the jobs `test` (Python) and `frontend`. `deploy.yml` reuses that workflow with `needs: test`, and runs `docker compose up -d --build` on the VPS, so new services start on the next deploy. All actions are pinned to a SHA. `.github/dependabot.yml` has a `docker` entry for `/` whose comment names `web.Dockerfile`.
- Docs: `docs/ARCHITECTURE.md` ("Deployment (Docker Compose)" mermaid diagram and port list, "CI/CD" table, Dependabot paragraph) and `docs/LOCAL_DEVELOPMENT.md` ("Infra gotchas" ports, "Front end"). `docs/PRODUCTION.md` covers the **Producción** screen (plate production), not deployment.
- `docs/MIGRATION_PLAN.md`, "Phase 3" and "Decisions" (Deployment row): `/api/*` goes to Flask, and a screen goes to Next only once it has been migrated.

## Requirements
1. **`frontend.Dockerfile`** at the repo root, built with compose `context: .`:
   - Multi-stage, on a pinned Node 26 image (same major as `frontend/.nvmrc`). Stage one runs `npm ci` with `frontend/package.json` and `frontend/package-lock.json`. Stage two builds with `npm run build`.
   - The runtime stage copies only `.next/standalone` and `.next/static` (into `.next/static` next to `server.js`).
   - At runtime: a non-root user, `EXPOSE 3000`, `ENV PORT=3000 HOSTNAME=0.0.0.0 NODE_ENV=production NEXT_TELEMETRY_DISABLED=1`, and `CMD ["node", "server.js"]`.
2. **`.dockerignore`** also excludes `frontend/node_modules`, `frontend/.next`, `.venv` and `.worktrees`, so build contexts stay small and a host `node_modules` never leaks into the image.
3. **`docker-compose.yml`, service `front`:**
   - Builds `frontend.Dockerfile` into `container_name: plates-front`, with `restart: unless-stopped`.
   - Runtime environment `API_INTERNAL_URL: http://plates-web:8000`.
   - Network `internal` only, no published port, and the same `logging` block as the other services.
   - A comment explains its role.
4. **`docker-compose.yml`, service `proxy`:**
   - Image pinned to an exact current stable nginx tag (for example `nginx:1.29.x-alpine`, never `latest` or a floating major). `container_name: plates-proxy`, `restart: unless-stopped`, the same `logging` block.
   - Mounts `./deploy/nginx/nginx.conf:/etc/nginx/nginx.conf:ro` and `./deploy/nginx/routes:/etc/nginx/routes:ro`.
   - Networks: `internal`, and `edge` with `aliases: [plates_web]`.
   - Published on `127.0.0.1:8090:8000`.
   - Comments explain the alias move and the localhost-only port.
5. **`web` service:** the `aliases: [plates_web]` entry is removed, but `web` stays on `edge` without an alias. The `DB_HOST` comment and the ambiguous-name problem still apply, and staying on `edge` keeps the change minimal. `web` keeps `127.0.0.1:8000:8000`. Its port comment is updated: production now reaches it through `plates-proxy`. `dozzle` and `plates_dozzle` are unchanged.
6. **`deploy/nginx/nginx.conf`** is a complete `nginx.conf` (`events` and `http` blocks) with one `server` listening on `8000`:
   - `resolver 127.0.0.11 valid=10s;`. Upstreams are set in variables (`set $web http://plates-web:8000;` and `set $front http://plates-front:3000;`) and used as `proxy_pass $web;` and `proxy_pass $front;`, with no URI part, so the original request URI is passed unchanged.
   - `location /api/` and `location = /healthz` go to `$web`.
   - `location /_next/` goes to `$front`.
   - `include /etc/nginx/routes/*.conf;` inside the `server` block, before the default location.
   - `location /` goes to `$web`.
   - `client_max_body_size 40m;`, with a comment pointing to `MAX_REQUEST_BYTES`.
   - `proxy_read_timeout` and `proxy_send_timeout` of at least `120s`, so long PDF and zip responses and uploads are not cut before gunicorn's own `--timeout 120`.
   - Header pass-through, set once at `server` or `http` level and inherited (no location may set its own `proxy_set_header`, because that would drop the inherited ones):
     - `proxy_set_header Host $http_host;`
     - `proxy_set_header X-Real-IP $http_x_real_ip;`
     - `proxy_set_header X-Forwarded-For $http_x_forwarded_for;`
     - `proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;`
   - The file must not use `$remote_addr` or `$proxy_add_x_forwarded_for` in any header, and must not use the `real_ip_header` or `set_real_ip_from` directives.
   - A short comment explains why: `antispam.client_ip` trusts `X-Real-IP`.
7. **`deploy/nginx/routes/README.md`** (English) explains the pattern:
   - One `<screen>.conf` file per migrated screen, holding `location` blocks that `proxy_pass $front;`.
   - The files are included inside the `server` block, so they can use `$front` and `$web`.
   - They must not set `proxy_set_header`.
   - Adding or removing a file is the switch, it ships as a normal PR, and `nginx -t` in CI checks it.
   - It includes an example `location` block, shown in the README but not as a real `.conf` file.
8. **CI:** a new job `nginx` in `.github/workflows/test.yml` (so `deploy.yml` gates on it) with `permissions` inherited (`contents: read`). It checks out the repo (same pinned `actions/checkout` SHA) and runs `nginx -t` in the **same image tag** as the compose `proxy` service, with `deploy/nginx/nginx.conf` and `deploy/nginx/routes` mounted at the same paths as in compose.
9. **Gunicorn access log shows `X-Real-IP`:** `web.Dockerfile` adds `--access-logformat` with gunicorn's default fields plus `%({x-real-ip}i)s`, and its comment is updated. Behind two proxies, the default `%(h)s` is only the proxy's address. This makes requirement 11 observable and keeps client IPs in Dozzle.
10. **Static test** `tests/test_nginx_conf.py` (pytest, no Docker, no database) reads `deploy/nginx/nginx.conf` and asserts:
    - The four `proxy_set_header` lines from requirement 6 are present.
    - `$remote_addr`, `$proxy_add_x_forwarded_for`, `real_ip_header` and `set_real_ip_from` are absent.
    - `proxy_set_header` appears nowhere inside a `location` block.
    - `resolver 127.0.0.11` and `client_max_body_size 40m` are present.
    - `include /etc/nginx/routes/*.conf` is present.
    - The nginx image tag in `docker-compose.yml` (`proxy` service) equals the one used in `.github/workflows/test.yml`.
    - In `docker-compose.yml`, `plates_web` appears only as an alias of `proxy` (parse with PyYAML if it is already a dependency, otherwise check the text).
11. **Documented end-to-end check** in `docs/LOCAL_DEVELOPMENT.md`: bring the stack up, run `curl -s -H 'X-Real-IP: 203.0.113.7' 127.0.0.1:8090/healthz`, then `docker logs plates-web --tail 5`. The access-log line shows `203.0.113.7`.
12. **`app/declarations/antispam.py`:** the `client_ip` docstring is updated to say the app is reached through `plates-proxy`, which passes the informes nginx's `X-Real-IP` through unchanged. Behaviour is unchanged.
13. **Docs:**
    - `docs/ARCHITECTURE.md`, "Deployment":
      - The mermaid diagram shows `plates-proxy` (on `internal` and `edge`, alias `plates_web`, `127.0.0.1:8090→8000`) between the informes nginx and `plates-web` / `plates-front` (`internal`, port 3000).
      - A paragraph covers the routing rules, `deploy/nginx/routes/`, the resolver and variables reason, the header pass-through rule, and the rule to reach upstreams by container name.
      - The port list adds `8090`.
    - `docs/ARCHITECTURE.md`, "CI/CD": the table row for `test.yml` mentions the `nginx` job, and the Dependabot sentence names `frontend.Dockerfile`.
    - `docs/LOCAL_DEVELOPMENT.md`:
      - "Infra gotchas" lists `plates-front` (no host port) and `plates-proxy` (host `8090`).
      - The "Front end" section says how to run the whole stack locally (`docker network create informes_informes_net` once, `docker compose up -d --build`, open `http://127.0.0.1:8090`), and that `/_next/` is served by `plates-front`.
      - The check from requirement 11 is included.
    - `.github/dependabot.yml`: the `docker` entry's comment names `frontend.Dockerfile` too.
    - `frontend/README.md`: one line pointing to `frontend.Dockerfile` and the docs above.
    - `docs/MIGRATION_PLAN.md` Phase 3: no status change is required.
14. The PR description lists the improvements made over the issue (at least requirements 2, 9 and 12, and the container-name upstreams) with their reasons, or says there were none.

## Acceptance criteria
1. `docker compose config` exits 0 (after `docker network create informes_informes_net` if missing). In its output, `plates_web` appears only under `services.proxy.networks.edge.aliases`, `web` still publishes `127.0.0.1:8000`, and `proxy` publishes `127.0.0.1:8090`.
2. `docker run --rm -v "$PWD/deploy/nginx/nginx.conf:/etc/nginx/nginx.conf:ro" -v "$PWD/deploy/nginx/routes:/etc/nginx/routes:ro" <pinned tag> nginx -t` prints `syntax is ok` and `test is successful`. `.github/workflows/test.yml` contains a job that runs this check with the same tag as `docker-compose.yml`.
3. `pytest tests/test_nginx_conf.py` passes. Changing `X-Real-IP $http_x_real_ip` to `X-Real-IP $remote_addr` in the config makes it fail.
4. With the stack up (`docker compose up -d --build`), `curl -s 127.0.0.1:8090/healthz` returns `{"status":"ok"}`, and `curl -sI 127.0.0.1:8090/_next/static/` returns a response from Next (a 404 from Next is fine; an `X-Powered-By: Next.js` header or a Next error page body shows it, and the `plates-front` logs or headers confirm it). The builder records both outputs for the PR.
5. `curl -s -H 'X-Real-IP: 203.0.113.7' 127.0.0.1:8090/healthz` followed by `docker logs plates-web --tail 5` shows an access-log line containing `203.0.113.7`.
6. `curl -s 127.0.0.1:8090/login` returns the Flask login page (the default route goes to Flask).
7. `docker exec plates-front id -u` prints a non-zero UID.
8. `deploy/nginx/routes/` contains `README.md` and no `.conf` file.
9. `docs/ARCHITECTURE.md` and `docs/LOCAL_DEVELOPMENT.md` mention `plates-proxy`, `plates-front` and `8090`. `docs/LOCAL_DEVELOPMENT.md` contains the `203.0.113.7` check.

## Out of scope
- Routing any screen to Next (no `.conf` file in `deploy/nginx/routes/`). Next's `/` stays unreachable through the proxy.
- Any change to the informes stack's nginx, TLS, or the VPS outside this repo.
- Making front-end code use `API_INTERNAL_URL`, forwarding cookies from server-rendered pages, or any other change under `frontend/src`.
- Changing `client_ip` logic, gunicorn workers or timeouts, or `MAX_CONTENT_LENGTH`.
- Changes to `deploy.yml`. `docker compose up -d --build` already starts the new services.
- Removing `web` from the `edge` network or dropping its `127.0.0.1:8000` port.
- Adding a Dependabot `docker-compose` ecosystem, healthchecks, caching, gzip, security headers or rate limiting in the proxy.
- Editing `docs/PRODUCTION.md`.
- Editing `factory/checks.sh` or `factory/config.json`.

## Assumptions
- `docs/PRODUCTION.md` is left unchanged, and the deployment docs go in `docs/ARCHITECTURE.md`. That file documents the Producción screen, not deployment, so the issue most likely meant the deployment docs.
- Upstreams are the container names `plates-web` and `plates-front`, not the service names. The proxy sits on `edge`, where service names can collide with the informes stack (the `db` incident).
- Only `/_next/` goes to `front` for "Next's static files". `frontend/` has no `public/` folder and no root icons, so every Next asset is under `/_next/`.
- The header pass-through is covered by a static pytest test plus a documented manual check that uses the gunicorn access log. The issue accepts "a test or documented check", and a CI container test would add a lot of machinery for little gain.
- Gunicorn's access log gains `X-Real-IP`. It is a one-line change that makes the required check observable and keeps client IPs in the logs once two proxies sit in front.
- `web` stays on `edge` without the alias. This is the smallest change, and it keeps the existing `DB_HOST` reasoning valid.
- Proxy timeouts are set to at least 120s to match gunicorn. The default buffering and temp-file limits (1 GB) exceed any response the app produces today.
- `API_INTERNAL_URL` is set only as runtime environment on `front`, with no code reading it yet. The scaffold has no server-side API calls, and wiring them belongs to the screen tasks.
