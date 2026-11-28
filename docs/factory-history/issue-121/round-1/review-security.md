VERDICT: PASS

## Summary
- The app is now a flask-openapi3 `OpenAPI` instance, and the four JSON `/api/auth` endpoints sit on an `APIBlueprint`. The new `python -m app.openapi_export` writes the committed `openapi.json`, and `--check` reports when it is stale.
- Login, refresh, logout, me and the `/continue` handlers are unchanged. Login still validates its body by hand, CSRF is still exempted by blueprint name, the `X-Requested-With` rule still applies and `Cache-Control: no-store` is still set.
- Swagger UI and the served spec exist only when `OPENAPI_DOCS` is exactly `1`. Otherwise the library registers no doc routes, so production exposes nothing new.
- The export sets placeholder secrets only in its own process, with `setdefault`. The app's startup checks for `SECRET_KEY` and `JWT_SECRET` are not weakened.
- There are two new pinned dependencies from the established, maintained flask-openapi3 project. No secrets or business data are committed.

## Findings
None.

## Notes
- `flask_openapi3.OpenAPI.__init__` only calls `_init_doc()` (spec JSON, UI blueprints) when `doc_ui` is true. With `OPENAPI_DOCS` unset, no `/api/docs/*` or `/openapi` route is registered, and `tests/api/test_openapi.py::test_docs_are_off_by_default` checks this. `validate_response` defaults to off, and no view declares request models. The library's view wrapper therefore passes requests straight through, and the hand validation in `login` still produces `400 invalid_body`.
- `APIBlueprint` subclasses `flask.Blueprint`, so `csrf.exempt(auth_api_bp)` still matches by name. The Jinja blueprints are still registered with `register_blueprint`, so CSRF still covers them.
- When docs are on, `/api/docs` redirects to a fixed path (`/api/docs/swagger`), so it cannot be used as an open redirect. The served spec and UI would have no login, which is acceptable only because the switch is meant for local development. `.env.example` and the docs say to leave it empty in production. Keep it out of `docker-compose.yml` and the deploy env.
- `openapi.json` contains only schema names, field titles and generic status descriptions. It has no internal ids, emails, hosts or secrets, which matters because the repo is public.
- The library also adds an `openapi` Flask CLI command. It is harmless: it only reads the spec.
- `flask-openapi3-swagger` ships the Swagger UI static assets that the app serves only when docs are on.
