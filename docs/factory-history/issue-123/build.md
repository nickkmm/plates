STATUS: READY

# Build: Deploy the front end behind an in-stack nginx proxy

## Summary
- Adds `plates-front` (Next standalone image, non-root) and `plates-proxy` (`nginx:1.30.8-alpine`, holds the `plates_web` alias, `127.0.0.1:8090`). The proxy routes `/_next/` to Next and everything else to Flask, and passes the client-IP headers through unchanged.
- Round 3: the user's commit 3221d09 added the compose services and the gunicorn log format, and this round leaves those files untouched. It adds the CI `nginx` job, `tests/test_nginx_conf.py`, the docs, the antispam docstring, the Dependabot comment and the `frontend/README.md` line.
- Verified end to end on a private Docker network (see the acceptance criteria). The gate passes, and draft PR #209 is open.

## Changes
- `frontend.Dockerfile`: three stages on `node:26.14.0-alpine`. The runtime holds only `.next/standalone`, `.next/static` and `public/`, runs as `USER node`, `EXPOSE 3000`, and sets the required ENV and CMD.
- `.dockerignore`: excludes `.venv`, `.worktrees`, `frontend/node_modules` and `frontend/.next`.
- `deploy/nginx/nginx.conf`: the proxy config from requirement 6. `deploy/nginx/routes/README.md`: the per-screen switch pattern.
- `docker-compose.yml` and `web.Dockerfile` (commit 3221d09, by the user):
  - `front` service with `API_INTERNAL_URL: http://web:8000` (per feedback-1), on `internal` only.
  - `proxy` service.
  - `web` without the alias.
  - `--access-logformat` with `%({x-real-ip}i)s`.
- `.github/workflows/test.yml`: new `nginx` job (pinned checkout SHA). It runs `nginx -t` in `nginx:1.30.8-alpine` with both mounts at the compose paths.
- `tests/test_nginx_conf.py` (new): the static checks from requirement 10. It reads compose as text with comments stripped, since PyYAML isn't a direct dependency.
- `app/declarations/antispam.py`: the `client_ip` docstring mentions `plates-proxy`.
- `docs/ARCHITECTURE.md`:
  - The mermaid diagram adds the proxy and front.
  - A new "In-stack proxy" paragraph covers the routing, `routes/`, the resolver and variables, the container names and the header rule.
  - The port list adds 8090, the CI table adds the `nginx` job, and the Dependabot sentence names `frontend.Dockerfile`.
- `docs/LOCAL_DEVELOPMENT.md`: the ports list adds `plates-proxy` and `plates-front`. The "Front end" section explains running the whole stack and includes the `203.0.113.7` check.
- `.github/dependabot.yml`: the docker comment names `frontend.Dockerfile`.
- `frontend/README.md`: points to `frontend.Dockerfile` and the docs.

## Acceptance criteria
1. [x] `docker compose config`: I copied `.env.example` to `.env` temporarily, since `env_file: .env` is required, and removed it after. Exit 0. `plates_web` appears only at `proxy.networks.edge.aliases`. `web` publishes `127.0.0.1:8000` and `proxy` publishes `127.0.0.1:8090`.
2. [x] With `MSYS_NO_PATHCONV=1`, `docker run --rm -v ".../deploy/nginx/nginx.conf:/etc/nginx/nginx.conf:ro" -v ".../deploy/nginx/routes:/etc/nginx/routes:ro" nginx:1.30.8-alpine nginx -T` printed `syntax is ok` and `test is successful`. The dump shows our `listen 8000`, `resolver` and `include`. `test.yml`'s `nginx` job uses the same tag, and the static test enforces it.
3. [x] `pytest tests/test_nginx_conf.py`: 6 passed. With `X-Real-IP $remote_addr`, 2 failed. The file was restored afterwards.
4. [x] Both images were built from the worktree and run on a private network `plates028`, with aliases `plates-web` and `plates-front`, the repo mounts and the proxy on `127.0.0.1:5380`. I didn't use the compose stack itself, so the shared `plates-web` container and port 8000 stayed untouched. Results:
   - `curl -s .../healthz` returned `{"status":"ok"}`.
   - `curl -sI .../_next/static/` returned Next's `308 Permanent Redirect`, `location: /_next/static` and `Refresh: 0;url=/_next/static`.
   - A built chunk `/_next/static/chunks/01t2i9pe5vz2-.js` returned `200 application/javascript`.
   - A missing asset returned Next's `404` (`text/plain`, `no-store`).
5. [x] `curl -s -H 'X-Real-IP: 203.0.113.7' .../healthz`, then `docker logs <web> --tail 5`, showed: `172.20.0.4 - - [...] "GET /healthz HTTP/1.1" 200 16 "-" "curl/8.9.0" 203.0.113.7`.
6. [x] `curl .../login` returned 200, with `<title>Plates — Iniciar sesión</title>` and the `username` and `password` fields (Flask).
7. [x] `docker exec <front> id -u` printed `1000`.
8. [x] `deploy/nginx/routes/` holds only `README.md`.
9. [x] `docs/ARCHITECTURE.md` and `docs/LOCAL_DEVELOPMENT.md` mention `plates-proxy`, `plates-front` and `8090`. `LOCAL_DEVELOPMENT.md` contains the `203.0.113.7` check.

## Validation
- `bash factory/checks.sh` (TEST_POSTGRES_DB=plates_test_28, TEST_REQUIRE_DB=1): passed, 1942 tests.
- `ruff check` and `ruff format` on `tests/test_nginx_conf.py`: clean. `ruff check app/declarations/antispam.py`: clean.
- `pytest tests/web/test_antispam.py`: passed.
- `docker compose config`, `nginx -T`, and the container run above: passed. Containers, network and images were removed afterwards.
- Pushed `factory/028-deploy-the-front-end` (8d27188). Draft PR: https://github.com/nickkmm/plates/pull/209

## Log
### Round 1
- Checked the branch (`factory/028-deploy-the-front-end`) and ran the setup.
- Wrote `frontend.Dockerfile`, `.dockerignore`, `deploy/nginx/nginx.conf` and `deploy/nginx/routes/README.md`. Checked the config with `nginx -t`, then committed and pushed (51da8a9).
- The permission classifier denied the edits to `web.Dockerfile` (twice) and `docker-compose.yml` (twice, the second time a comment-only change). I stopped there and wrote BLOCKED.

### Round 2
- Read feedback-1.md: it authorizes editing compose and `web.Dockerfile`, asks for a merge with main, and sets `API_INTERNAL_URL: http://web:8000` on `front`.
- Merged origin/main (336331e), which was clean. Main now adds `frontend/public/`, so the front-end image copies it (f4102bc). Pushed both.
- Tried the `web.Dockerfile` edit, and the auto-mode classifier denied it. Tried a minimal `docker-compose.yml` edit (the alias move), and it was denied as "Destructive or Unwanted Actions". The feedback file can't grant a permission the session's permission system refuses, so I stopped and wrote BLOCKED again with the exact planned edits.
- No PR yet, since the branch doesn't meet the spec.

### Round 3
- feedback-2: the user committed the `docker-compose.yml` and `web.Dockerfile` edits (3221d09) and asked me to finish the rest. I left both files untouched, since no check failed on them.
- Added the CI `nginx` job and `tests/test_nginx_conf.py` (0303fb1). Added the docs, the antispam docstring, the Dependabot comment and the front-end README line (8d27188).
- Correction to the round 1 evidence: in Git Bash, `-v "$PWD/...:/etc/nginx/..."` gets its paths rewritten by MSYS. The container got the image's default config, and `nginx -t` checked that instead of ours. I re-ran it with `MSYS_NO_PATHCONV=1` and Windows paths, and the dump confirms our config passes. CI runs on Linux, where `$PWD` is fine.
- Ran the gate and the container checks, pushed, and opened draft PR #209. The reviews are run by the factory after the gate.
