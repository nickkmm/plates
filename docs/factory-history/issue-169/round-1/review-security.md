VERDICT: PASS

## Summary
- The proxy now sends `/api/` and `/healthz` to Flask and every other path to Next. The 19 old-URL 301s are inline in `nginx.conf`. They use fixed relative targets and digit-only or `[A-Za-z0-9_]` captures, so none of them can redirect off the site.
- The `access_token` cookie moves to `Path=/api` and keeps HttpOnly, SameSite=Lax and Secure. Login and refresh expire any old cookie left at `/`, and logout and a failed refresh clear it at `/`, `/api` and `/api/auth`. Tests read the raw `Set-Cookie` headers to check this.
- `GET /api/auth/refresh/continue` is gone. That was a public GET that rotated tokens and redirected to a `next` URL, so removing it also removes an open-redirect risk. `_refuse` now always returns the JSON 401, and `is_safe_next` and `login_url` were only used on the removed path.
- Every Flask blueprint is under `/api`, so narrowing the cookie path leaves no authenticated Flask route without its token. Permission checks, the public declaration API, Turnstile and upload limits are unchanged.
- No new dependencies, secrets or business data in the diff. The cookie-forwarding `server.ts`, which nothing imported, is deleted.

## Findings
None.

## Notes
- Commit 7b76788 edits `docker-compose.yml` and `.github/workflows/test.yml` to remove the `./deploy/nginx/routes` bind mounts. The spec puts both files out of scope and says a person makes those removals by hand. The change itself is harmless for security: it only drops a mount of a folder this branch deletes. But it goes against the job's scope rules, and the PR description should not still say these removals are manual. The spec and approval reviewers should decide what to do.
- During the switch, a browser may still hold a live `access_token` at `/`. It reaches `/api` only until the next login or refresh, which expires it, and the JWT inside lasts 5 minutes anyway. Werkzeug's `request.cookies.get` takes the first cookie, and browsers send the longer-path `/api` cookie first, so the new cookie wins. This adds no exposure.
- `$arg_desde`, `$arg_hasta` and `$args` go into the `Location` header without decoding, after a fixed path (behaviour carried over from the old route files). nginx does not decode them there, so header injection or a host change is not possible.
- Minor and outside security: the docstring at `app/shared/auth.py:4` still says `@authenticated` is used "for `/`", but Flask no longer serves `/`.
