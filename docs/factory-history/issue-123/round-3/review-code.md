VERDICT: PASS

## Summary
- Adds the `plates-front` image, the `plates-proxy` nginx config with the routes README, a CI `nginx` job, a static pytest test, the gunicorn X-Real-IP log field and the docs.
- The proxy config meets requirement 6. It uses variable upstreams on container names, passes the four headers through at server level, and has no `$remote_addr`, no real_ip directives and no per-location `proxy_set_header`.
- The CI job uses the same pinned tag as compose (`nginx:1.30.8-alpine`), and the static test enforces that.
- The gate passed (1942 tests). The build log records the acceptance checks run on a private network.
- Compose and `web.Dockerfile` were committed by the owner, as feedback-2 describes, and the diff matches the spec.

## Findings
None.

## Notes
- `API_INTERNAL_URL` is `http://web:8000` where the spec text said `plates-web:8000`. Feedback-1 from the owner asks for this, and `front` is only on `internal`, so the service name cannot collide with the informes stack. This is fine.
- `frontend.Dockerfile` also copies `public/`, which main added after the spec was written. This is correct, since standalone output does not include it.
- The PR body should list the improvements over the issue (requirements 2, 9, 12 and the container-name upstreams), as requirement 14 asks.
