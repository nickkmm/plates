ESCALATE

## Summary
- Adds a `plates-front` container (Next standalone, non-root) and a `plates-proxy` nginx (`nginx:1.30.8-alpine`) that takes over the `plates_web` alias, so all production traffic now goes through the new proxy.
- The gate passed at 8d27188 (1942 tests). The code and security reviews both passed with no findings, and the build log covers all 9 acceptance criteria.
- The owner wrote the `docker-compose.yml` and `web.Dockerfile` edits in 3221d09, after the permission system blocked the builder twice. The rest of the work stays inside the intake's Scope.
- This is escalated, and the recommendation is not to merge yet: the PR changes deploy and hosting config (compose, both Dockerfiles, the CI workflow) and adds two new pinned images. Every push to `main` deploys to production.

## Why
On the merits the work is solid. All the spec's criteria are met, the gate and both reviews pass, and I re-ran `tests/test_nginx_conf.py` myself (6 passed). The diff also matches the spec on the header pass-through, the resolver and variables, and the alias move. But it changes `docker-compose.yml`, `web.Dockerfile`, a new `frontend.Dockerfile` and `.github/workflows/test.yml`, and it reroutes every production request through a new container. Project rules require a person to check that before it merges, and a mistake here would take down the whole site or weaken the public form's anti-spam IP check.

## Acceptance criteria
1. `docker compose config` is valid, `plates_web` is only under proxy, and the ports are right: met. build.md records it, and the compose diff I read shows the alias removed from `web` and the ports `127.0.0.1:8000` and `127.0.0.1:8090`.
2. `nginx -t` passes in the pinned tag, and CI uses the same tag: met. build.md shows `nginx -T` re-run with `MSYS_NO_PATHCONV=1` (the round 1 run had checked the image's default config instead of ours). The static test enforces that the compose and CI tags match.
3. `pytest tests/test_nginx_conf.py` passes, and `$remote_addr` makes it fail: met. I re-ran it (6 passed), and build.md records the 2 failures with the mutated config.
4. `/healthz` and `/_next/static/` go through the proxy to Flask and Next: met, but on a private Docker network with the same aliases and mounts, not on the real compose stack. Next answered `/_next/static/` with its own 308, and a built chunk returned 200 `application/javascript`.
5. `X-Real-IP: 203.0.113.7` appears in the plates-web access log: met. build.md quotes the log line, which ends in `203.0.113.7`.
6. `/login` returns the Flask login page: met (build.md).
7. `plates-front` runs with a non-zero UID: met (`id -u` printed `1000`).
8. `deploy/nginx/routes/` holds only README.md: met. I checked this myself.
9. The docs mention `plates-proxy`, `plates-front`, 8090 and the `203.0.113.7` check: met (build.md, and the diff stat shows both docs changed). The PR body also lists the improvements, as requirement 14 asks.

## For the human
Recommendation: don't merge yet. The work looks correct, but it changes deploy and hosting config and adds two container images, and a merge to `main` deploys straight to production. Please check the following first:

1. **The alias move in `docker-compose.yml`.** `plates_web` now sits only on `proxy`. `web` stays on `edge` with no alias, and `front` is only on `internal` with `API_INTERNAL_URL: http://web:8000`, as feedback-1 asked. Confirm the informes nginx on the VPS really reaches `plates_web:8000` by that alias, so the cutover needs no change outside this repo.
2. **`deploy/nginx/nginx.conf`.** The proxy sets `X-Real-IP $http_x_real_ip` and the other headers once, at `server` level. It never uses `$remote_addr`. Only `/_next/` goes to Next. `antispam.client_ip` depends on this.
3. **`web.Dockerfile`.** The new `--access-logformat` adds the client IP to the gunicorn logs that Dozzle shows. The security review notes this is personal data under Ley 1581: keep log retention short and Dozzle staff-only.
4. **`frontend.Dockerfile`, `.github/workflows/test.yml` (the new `nginx` job) and `.dockerignore`.** The first deploy will build a Node image on the VPS. Check there is enough disk and memory there, and the time it takes.
5. **No real-stack test yet.** End-to-end checking was done on a private network, not with `docker compose up -d --build`. Before merging, consider running the stack locally (`docker compose up -d --build`, then `curl 127.0.0.1:8090/healthz`, `/login` and the `203.0.113.7` check from `docs/LOCAL_DEVELOPMENT.md`), and watch the first production deploy.

Optional follow-ups from the security review: `server_tokens off;`, and later removing `web` from `edge`.

Files: `docker-compose.yml`, `deploy/nginx/nginx.conf`, `deploy/nginx/routes/README.md`, `web.Dockerfile`, `frontend.Dockerfile`, `.github/workflows/test.yml`, `tests/test_nginx_conf.py`, `docs/ARCHITECTURE.md`, `docs/LOCAL_DEVELOPMENT.md`.
