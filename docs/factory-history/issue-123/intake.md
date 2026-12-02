DECISION: ACCEPT
RISK: high
SURFACES: security
RESCOPED: no

## Summary
- Accepted as written: a `plates-front` container for the Next.js app and a `plates-proxy` nginx in front of Flask and Next.
- The dependency (#122, the Next.js scaffold) is merged, and `frontend/next.config.ts` already builds the standalone output this needs.
- Rated high risk: every push to `main` runs `docker compose up -d --build` on the VPS, so this changes how all production traffic reaches the app.
- Marked security because the proxy must pass `X-Real-IP` through unchanged. The public form's anti-spam check (`antispam.client_ip`) relies on it.

## Scope
Build what the issue specifies:
- `frontend.Dockerfile`: a multi-stage build of the Next standalone output. Runs as a non-root user on port 3000 with `HOSTNAME=0.0.0.0`. Server-side API calls go to `API_INTERNAL_URL=http://plates-web:8000`.
- `docker-compose.yml`:
  - New `front` service (container `plates-front`, network `internal`, same log rotation as the other services).
  - New `proxy` service (pinned nginx image, container `plates-proxy`, networks `internal` and `edge`, listening on 8000, published on `127.0.0.1:8090`).
  - The `plates_web` alias on `edge` moves from `web` to `proxy`. `web` keeps `127.0.0.1:8000`.
  - `dozzle` and its `plates_dozzle` alias stay unchanged.
- `deploy/nginx/nginx.conf`:
  - Docker's resolver (`127.0.0.11 valid=10s`), with upstreams in variables so recreated containers are found without a reload.
  - `/api/` and `/healthz` go to `web`; `/_next/` and Next's static files go to `front`; everything else (`location /`) goes to `web`.
  - `include /etc/nginx/routes/*.conf` for per-screen switches. The routes folder holds only a README that explains the pattern.
  - `client_max_body_size 40m`.
  - `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` and `Host` from the informes nginx are passed through unchanged. The proxy never replaces `X-Real-IP` with its own peer address.
  - Long requests (PDF and zip downloads, uploads) must not hit a timeout or buffer limit that Flask reached directly does not hit today.
- CI: a step that runs `nginx -t` on the config in the pinned image.
- A test or documented check that a request through the proxy with `X-Real-IP: 203.0.113.7` reaches Flask with that same value.
- Docs: `docs/ARCHITECTURE.md` (diagram and deployment), `docs/PRODUCTION.md`, `docs/LOCAL_DEVELOPMENT.md` (ports, running the stack locally).

Left out, as the issue says: routing any screen to Next, changes to the informes nginx, and TLS.

## Why
The request is concrete and fits the migration plan (docs/MIGRATION_PLAN.md, phase 3). The pieces it needs are already in place: `frontend/next.config.ts` sets `output: "standalone"`, `docker-compose.yml` has the `edge` network with the `plates_web` alias on `web`, and `app/declarations/antispam.py` reads `X-Real-IP`. It fits in one PR, but `.github/workflows/deploy.yml` deploys every merge straight to production. A wrong alias, resolver setting or header rule would break the whole site or weaken the anti-spam check, so the review should check those three closely.

## Questions
