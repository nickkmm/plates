VERDICT: PASS

## Summary
- Adds a `plates-front` container (Next standalone, non-root `node` user, `internal` network only, no published port) and a `plates-proxy` nginx that takes over the `plates_web` alias on `edge`.
- The proxy passes `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` and `Host` through unchanged and never swaps in `$remote_addr`. `antispam.client_ip` therefore still sees the IP set by the informes nginx, and a static test plus a CI `nginx -t` job protect that.
- Every new port is bound to localhost (`127.0.0.1:8090`). `web` keeps `127.0.0.1:8000` and its existing `edge` attachment, so the trust boundary for the header has not moved.
- No secrets, `.env`, `dozzle_users.yml` or business data are committed. No new application dependencies: the new images are pinned (`nginx:1.30.8-alpine`, `node:26.14.0-alpine`), and the new CI job uses the existing SHA-pinned checkout.
- No route, login, role check, SQL or the public form's logic changed. The `antispam.py` change only touches the docstring.

## Findings
None.

## Notes
- `web.Dockerfile` now writes the client IP (`%({x-real-ip}i)s`) into the gunicorn access log, which Dozzle shows. The spec asks for this, and the informes nginx already logs client IPs, but an IP can count as personal data under Ley 1581. Keep the log retention short (json-file at 10m x 3 already does this) and limit Dozzle access to staff.
- `plates-web` stays on `edge` without an alias, as the spec requires. Other containers on `informes_informes_net` can still reach it as `plates-web:8000` and could send their own `X-Real-IP`. This was already true before this change (it used to be reachable as `plates_web`), so it is not a regression. Removing `web` from `edge` later would narrow who can spoof the anti-spam IP.
- `/_next/` now reaches Next, including `/_next/image`. `next.config.ts` sets no `images.remotePatterns`, so the image optimizer cannot fetch remote URLs. Keep it that way, or set strict patterns if remote images are ever needed.
- The `front` service's `API_INTERNAL_URL` comment correctly warns that the server client forwards cookies, so it must never point to an external host. Keep that rule when the screen tasks wire up server-side calls.
- Optional hardening for later (out of scope here): `server_tokens off;` in `deploy/nginx/nginx.conf` to hide the nginx version in error pages and headers.
