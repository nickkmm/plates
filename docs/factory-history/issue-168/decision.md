ESCALATE

## Summary
- Flask is now a JSON-only API at `app/main.py` (`app.main:app`): `app/web/`, Jinja, Flask-WTF, the Flask session, `POST /logout` and `/api/auth/logout/continue` are removed, and every HTTP error answers the JSON error.
- The gate passed on 464abe4 (2510 tests, ruff, mypy), and all four reviews (code, security, UI, UX) say PASS with no findings.
- The `web.Dockerfile` CMD now runs `app.main:app`. The orchestrator committed this at the owner's request, and the builder built the image and got `/healthz` 200 from the container.
- Escalated by project rule: the change edits `web.Dockerfile`, removes CSRFProtect and the session, and touches login and session code. A push to `main` deploys straight to production.

## Why
Every spec criterion is met, the gate and reviews are clean, and the change stays inside intake's Scope. But it changes the production entrypoint (`web.Dockerfile`) and the CSRF/session layer around login. This project requires a person to check those before merging.

## Acceptance criteria
1. `app/web`, `tests/web` and `app/auth/routes.py` are gone and `app/main.py` exists: met. I re-ran the `test` chain in the worktree myself and it printed ok.
2. No `render_template|flask_wtf|session[` in `app`, and no Flask-WTF in `requirements.txt`/`pyproject.toml`: met. I re-ran the rg check (no matches) and the diff removes `Flask-WTF==1.3.0`.
3. The Dockerfile CMD is `"app.main:app"` and there is no `app.web`: met. I checked lines 14 and 30 myself.
4. The url_map outside `/api/` is only `/healthz` (+ static), and the app raises without `SECRET_KEY`: met, according to build.md. The new `tests/api/test_app.py` pins it, and the gate ran it.
5. `/healthz` returns 200, `/nope` and `POST /logout` return a JSON 404 with no-store: met (build.md, run on port 5870). I also read the diff: `_handle_http_error` no longer falls back to HTML.
6. `POST /api/orders` returns 403 `missing_requested_with` without the header, and 401 with it but no cookie: met (build.md).
7. `openapi.json` is unchanged and `gen:api:check` passes: met (build.md). The diff has no change to `openapi.json`.
8. The test moves and the new `test_app.py` are in place: met (diff stat shows the moves into `tests/core` and `tests/api`).
9. The Requirement 17 greps find nothing: met (build.md). The only match is an old comment in an applied migration, which must not be edited.
10. `CLAUDE.md` CSRF bullet and run command are updated: met (build.md, and the diff touches `CLAUDE.md`).
11. `docs/WEB.md` has no Templates section or Flask-WTF CSRF section: met (build.md).
12. `.env.example` and `LOCAL_DEVELOPMENT.md` explain what `SECRET_KEY` is for: met (build.md, and the security review confirms it).
13. `docker build` succeeds and the container answers `/healthz`: met (build.md: port 5871, then the container and image were removed).
14. The PR description lists the improvements and the follow-ups: met (build.md). PR #275 is a draft, and its head is 464abe4.

## For the human
Recommendation: don't merge yet. Nothing found is wrong, but project rules require you to check `web.Dockerfile`, the CSRF and session removal, and the login/session code before merging. Once you have checked them, the evidence supports merging.

What to check:
- `web.Dockerfile`: the CMD's last argument is `"app.main:app"`. If this is wrong, production will not start after the deploy. The builder built the image and `/healthz` answered from gunicorn. After the merge, watch the deploy until `/healthz` is green.
- `app/main.py`: confirm it keeps the `SECRET_KEY` and `JWT_SECRET` startup checks, `COOKIE_SECURE`, `MAX_CONTENT_LENGTH`/`MAX_FORM_MEMORY_SIZE`, Sentry, `init_api` and all 15 `register_api` calls. The anti-spam token of the public declaration form (`app/declarations/submission.py`) still signs with `SECRET_KEY`.
- `app/shared/api.py` (`_handle_http_error` now answers JSON for every path) and `app/shared/auth.py` (`session.clear()` removed from `_refuse()`). With CSRFProtect gone, the `X-Requested-With` check on `/api` writes is the only CSRF defence. `/healthz` (GET) is the only route outside `/api/`, and `tests/api/test_app.py` pins that.
- `app/auth/api.py`: `logout_continue` is removed, and `refresh_continue` now redirects to the literal `"/"`. Logout still goes through `POST /api/auth/logout`.
- After deploy, a mistyped non-`/api` URL that reaches Flask through nginx's default `location /` now shows raw JSON instead of the old HTML 404 page. This is the spec's choice. Changing the nginx route belongs to the follow-up task (cookie path to `/api`).
- No migration, no new environment variable, no `docker-compose.yml` change and no new dependency (Flask-WTF is removed).
