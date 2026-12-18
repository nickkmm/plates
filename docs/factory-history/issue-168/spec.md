# Make Flask a JSON-only API at app/main.py

> Issue #168: Remove Jinja, Flask-WTF, the session and HTML helpers from the back end

## Summary
- Phase 6 cleanup of \`docs/MIGRATION_PLAN.md\`. The Flask app moves from \`app/web/app.py\` to \`app/main.py\` (\`app.main:app\`), and \`app/web/\` is deleted with its templates, \`navigation.py\`, \`csrf.py\` and \`helpers.py\`.
- These go too: Flask-WTF, the session config, the Jinja \`POST /logout\` and its \`/api/auth/logout/continue\` landing, Flask's \`/\` index, and the HTML 404 and CSRF pages. Every HTTP error now answers the existing JSON error.
- \`SECRET_KEY\` stays, because the public form's anti-spam token signs with it. \`.env.example\` and the docs say so.
- \`tests/web/\` goes away. Tests that still cover live code move to \`tests/api/\` or \`tests/core/\`. A new test pins the JSON 404 and pins that \`/healthz\` is the only non-\`/api\` route.
- Deploy-critical: the \`web.Dockerfile\` CMD must become \`app.main:app\` in this PR, or production will not start.

## Context
**The app object.** \`app/web/app.py\` creates the flask-openapi3 app (\`_PlatesOpenAPI\`) and holds the rest of the setup:
- Sentry, the logger level, and the \`SECRET_KEY\` / \`JWT_SECRET\` / \`get_storage()\` startup checks.
- \`csrf.init_app(app)\` plus 15 \`csrf.exempt(...)\` calls, then \`init_api(app)\` and the 15 \`register_api(...)\` calls.
- \`register_blueprint(auth_routes_bp)\`, the Jinja \`POST /logout\` in \`app/auth/routes.py\`.
- \`app.config.update(...)\`, which sets \`COOKIE_SECURE\`, \`SESSION_COOKIE_HTTPONLY/SAMESITE/SECURE\`, \`MAX_CONTENT_LENGTH\`, \`MAX_FORM_MEMORY_SIZE\` and \`WTF_CSRF_TIME_LIMIT\`.
- The \`CSRFError\` and 404 handlers, which render \`csrf_error.html\` and \`not_found.html\`.
- A Jinja context processor, the \`cop\` and \`bogota\` filters, \`index()\` on \`/\` (\`@authenticated\`; it uses \`landing_url()\` from \`navigation.py\` or renders \`no_permissions.html\`), and \`/healthz\`.

**The rest of \`app/web/\`.** \`app/web/\` holds only that file, \`csrf.py\` (\`CSRFProtect\`), \`helpers.py\` (\`format_cop\`, used only as the Jinja filter), \`navigation.py\` (\`NAV_ITEMS\`, \`landing_url\`, \`nav_url\`) and 4 templates. No domain package imports anything from \`app/web/\`.

**Session use.** The Flask session is used only in two places:
- \`app/auth/routes.py\`, which calls \`session.clear()\`.
- \`app/shared/auth.py\` \`_refuse()\`, which calls \`session.clear()\` on the non-\`/api\` redirect path.

**Index and auth routes.**
- \`app/auth/api.py\` \`refresh_continue()\` ends with \`redirect(url_for("index"))\`. That call breaks once \`index\` is gone.
- \`logout_continue()\` exists only as the landing of the Jinja \`POST /logout\`.
- Both are \`doc_ui=False\`, so they are not in \`openapi.json\`.
- Nothing in \`frontend/src\` calls \`/logout\`, \`/api/auth/logout/continue\` or \`/api/auth/refresh/continue\`. The front end logs out with \`POST /api/auth/logout\`.

**JSON errors.** \`app/shared/api.py\` \`init_api()\` registers \`_handle_http_error\`, which answers \`http_error_response(status)\` only when \`is_api_request()\`, and otherwise returns the Werkzeug exception. It also adds the \`X-Requested-With\` check for \`/api\` writes, which is the API's CSRF defence.

**nginx.** nginx sends \`= /\` to Next (\`deploy/nginx/routes/shell.conf\`). Unknown paths still reach Flask through the default \`location /\`.

**References to \`app/web\` or \`app.web\` outside \`app/web/\`:**
- \`web.Dockerfile\`: the CMD \`"app.web.app:app"\` and its comment, which also cites \`app/auth/routes.py\`.
- \`app/openapi_export.py\`: \`from app.web.app import app\`, plus its docstring.
- \`setup.cfg\`: the mutmut \`also_copy\` entry \`app/web\`.
- \`pyproject.toml\`: the mypy override listing \`flask_wtf.*\`.
- \`requirements.txt\`: \`Flask-WTF==1.3.0\`.
- Docstrings: \`app/shared/api.py\`, \`app/shared/__init__.py\`, \`app/shared/tokens.py\`, \`app/auth/__init__.py\` (the \`app.web.navigation\` exception), \`app/auth/login.py:121\` and \`app/dashboard/__init__.py\`.
- The "exempt from Flask-WTF CSRF (app/web/app.py)" lines in every \`api.py\`, \`users_api.py\`, \`roles_api.py\`, \`drafts_api.py\`, \`plates_api.py\` and \`public_api.py\`.
- \`app/cash_summary/service.py:205\`, a comment about \`format_cop\`.
- Tests: \`tests/conftest.py\`, \`tests/api/conftest.py\` (sets \`WTF_CSRF_ENABLED\`), \`tests/api/test_auth_api.py:156\` (asserts \`WTF_CSRF_ENABLED\`), \`tests/api/test_*_api.py\` and \`tests/public_declaration_fixtures.py\` (\`from app.web.app import app\`), and \`tests/api/test_production_api.py:46\` (imports \`png_bytes\` and \`signed_png\` from \`tests.web.test_uploads\`).
- Front-end comments: \`frontend/src/features/shell/nav.ts:78\` (\`LANDING_ORDER\` "mirrors NAV_ITEMS in app/web/navigation.py"), the test name at \`frontend/test/shell-nav.test.ts:61\`, and \`frontend/src/lib/order-draft-storage.ts:4\` (\`_nav.html\`).
- Docs:
  - \`CLAUDE.md\`: the \`app/web/\` bullet, the \`app/auth/\` bullet ("shared by the Jinja \`/login\`"), the CSRF bullet, and the "Checking a page" run command \`--app app.web.app:app\`.
  - \`docs/WEB.md\`: the title, the intro, the Routes table rows for \`/\`, \`/logout\` and \`/api/auth/logout/continue\`, the 404 bullet, "CSRF protection", "Public routes", "Templates" and the "Registration ... \`csrf.exempt\`" step of "Domain API pattern".
  - \`docs/ARCHITECTURE.md\`: lines 46, 96-97 and 314.
  - \`docs/LOCAL_DEVELOPMENT.md\`: the env var table, lines 173-181.
  - \`docs/FRONTEND.md\`: lines 334 and 1055.
  - \`docs/DOMAINS.md\`: lines 313 and 897.
  - \`docs/README.md:25\`: the \`WEB.md\` row.
  - \`.env.example\`: the \`SECRET_KEY\` comment ("sign session cookies") and the \`COOKIE_SECURE\` comment ("session cookie").

**Tests today.** \`tests/web/\` holds:
- Pure unit tests of live code: \`test_antispam.py\`, \`test_copy_uploads_to_bucket.py\`, \`test_storage.py\`, \`test_uploads.py\` and \`test_auth.py\` (\`app/shared/auth.py\`, \`app/auth/login.py\`).
- Route and role tests through the app: \`test_login.py\`, \`test_permissions.py\`, \`test_roles.py\`, \`test_token_flow.py\` and \`test_public_routes.py\`. Their fixtures \`client\`, \`authenticated_client\`, \`produccion_client\` and \`punto_venta_client\` live in \`tests/web/conftest.py\`, and their helpers live in \`tests/web/_helpers.py\`.
- Tests that only cover deleted HTML or retired routes: \`test_csrf.py\`, \`test_helpers.py\`, \`test_nav_logout.py\`, \`test_not_found.py\`, \`test_production.py\` and \`test_records.py\`.

\`tests/api/\` has its own \`conftest.py\` (\`client\`) and \`_helpers.py\` (\`api_post\`, \`api_login\`). \`tests/core/\` holds the unit tests of the domain modules.

## Requirements
1. **Create \`app/main.py\`.** It holds what \`app/web/app.py\` does today, minus the parts listed for removal in this list:
   - The module docstring, rewritten for a JSON-only app.
   - Sentry, \`_PlatesOpenAPI\` and the \`OPENAPI_DOCS\` Swagger setup.
   - The logger level.
   - The \`SECRET_KEY\` check and \`app.secret_key\`, with a comment that the anti-spam form token of \`app/declarations/submission.py\` signs with it.
   - The \`JWT_SECRET\` check and \`get_storage()\`.
   - \`init_api(app)\` and the 15 \`register_api(...)\` calls.
   - \`app.config.update(COOKIE_SECURE=..., MAX_CONTENT_LENGTH=..., MAX_FORM_MEMORY_SIZE=...)\`.
   - \`/healthz\`.
   
   The \`gunicorn\` target is \`app.main:app\`.
2. **Delete \`app/web/\` entirely**: \`__init__.py\`, \`app.py\`, \`csrf.py\`, \`helpers.py\`, \`navigation.py\` and \`templates/\`.
3. **Remove from the app:** every \`csrf\` / \`CSRFError\` use, the context processor, the Jinja filters, the \`index()\` route on \`/\`, the 404 HTML handler, \`SESSION_COOKIE_*\` and \`WTF_CSRF_TIME_LIMIT\`. \`PERMANENT_SESSION_LIFETIME\` is not set anywhere; keep it unset.
4. **Delete \`app/auth/routes.py\`** (\`POST /logout\`). Also delete \`logout_continue()\` (\`GET /api/auth/logout/continue\`) from \`app/auth/api.py\`, because its only caller was \`POST /logout\`.
5. **Change \`refresh_continue()\`** in \`app/auth/api.py\`: replace \`redirect(url_for("index"))\` with \`redirect("/")\` and update its docstring. Keep the route itself; the next task removes it with the cookie-path change.
6. **Remove the Flask session from \`app/shared/auth.py\`**: drop the \`session\` import and the \`session.clear()\` in \`_refuse()\`, and keep the rest of \`_refuse()\` unchanged. After this, \`rg -n "from flask import.*session|session\.|session\[" app\` finds nothing.
7. **\`app/shared/api.py\`: every HTTP error answers JSON.**
   - \`_handle_http_error\` answers \`http_error_response(...)\` for every path, not only under \`/api\`. A \`GET /does-not-exist\` therefore answers 404 \`{"error": {"code": "not_found", ...}}\` with \`Cache-Control: no-store\`.
   - The \`X-Requested-With\` check stays limited to \`/api\` writes.
   - Update the module docstring to match, and change the \`MAX_CONTENT_LENGTH\` comment to point at \`app/main.py\`.
8. **Remove Flask-WTF** from \`requirements.txt\`, and \`flask_wtf.*\` from the mypy override in \`pyproject.toml\`. The issue also names \`pyproject.toml\` as a dependency file, but it has no dependency list, so the mypy override is the only change there.
9. **\`app/openapi_export.py\` imports \`app.main\`** (docstring included). \`python -m app.openapi_export\` must produce a byte-identical \`openapi.json\`. If it does not, commit the regenerated file and run \`npm run gen:api\` in \`frontend/\`.
10. **\`web.Dockerfile\`:** the CMD's last argument becomes \`"app.main:app"\`. Update its comment, which also cites \`app/auth/routes.py\`, to match. Auto mode blocks agent edits to this file; if the edit is blocked, stop and have the owner make this one-line change. The PR must not be opened without it.
11. **\`setup.cfg\`:** the mutmut \`also_copy\` entry \`app/web\` becomes \`app/main.py\`.
12. **Repoint every remaining \`app/web\` / \`app.web\` / Flask-WTF mention** in \`app/\` (docstrings and comments listed in Context) at \`app/main.py\`, or drop it.
    - The \`api.py\` docstrings now say that the \`X-Requested-With\` check (\`app/shared/api.py\`) is the API's CSRF defence, with no mention of Flask-WTF.
    - \`app/auth/__init__.py\` drops the \`app.web.navigation\` exception.
    - \`app/shared/__init__.py\` drops "nor today's app.web".
    - \`app/dashboard/__init__.py\` says "only app/main.py, which registers it".
13. **Front-end comments** (comment and test-name text only, no behaviour change):
    - \`nav.ts\` says \`LANDING_ORDER\` is the one source of the landing order, with no Python mirror.
    - The \`shell-nav.test.ts\` test name drops \`app/web/navigation.py\`.
    - \`order-draft-storage.ts\` drops the \`_nav.html\` reference.
14. **Tests.** Delete \`tests/web/\`. For each file in it:
    - **Move these to \`tests/core/\` unchanged except for imports:** \`test_antispam.py\`, \`test_copy_uploads_to_bucket.py\`, \`test_storage.py\`, \`test_uploads.py\` and \`test_auth.py\`.
      - In \`test_auth.py\`, drop the \`logout_continue\` stand-in in \`guarded_app\`, and \`app.secret_key\` if nothing needs it.
      - Point \`tests/api/test_production_api.py\` at the new home of \`png_bytes\` / \`signed_png\`.
    - **Move these to \`tests/api/\`, keeping every test whose subject still exists:** \`test_login.py\`, \`test_permissions.py\`, \`test_roles.py\`, \`test_token_flow.py\` and \`test_public_routes.py\`.
      - Rewrite a test that checked access through \`/\` or the nav to check it through \`GET /api/auth/me\` (its \`permissions\`) or an \`/api\` route.
      - Drop a test whose only subject is deleted: the \`/\` landing or redirect, \`landing_url\`, nav links, the session, \`POST /logout\`, \`logout/continue\`, the 403 page, or the stale-session cleanup.
      - Merge the still-used helpers of \`tests/web/_helpers.py\` (\`log_in\`, \`log_in_without_permissions\`, \`set_access_token\`, \`expire_access_token\`, and \`make_row\` / \`_insert_order\` if still used) into \`tests/api/_helpers.py\`, without \`NAV_ITEMS\` / \`nav_links\`.
      - Add the \`authenticated_client\`, \`produccion_client\` and \`punto_venta_client\` fixtures to \`tests/api/conftest.py\`, built on its \`client\`.
      - The \`TestNoDatabaseOnGuardedPages\` test uses an \`/api\` route that needs only the token instead of \`/\`.
    - **Delete these:** \`test_csrf.py\`, \`test_helpers.py\`, \`test_nav_logout.py\`, \`test_not_found.py\`, \`test_production.py\` and \`test_records.py\`. Requirement 15's tests cover what remains of them.
    - **In \`test_public_routes.py\`:** remove \`/logout\` and \`/api/auth/logout/continue\` from \`PUBLIC_RULES\`.
    - **Fixtures and docstrings:**
      - \`tests/api/conftest.py\` stops reading or setting \`WTF_CSRF_ENABLED\`.
      - Remove the \`WTF_CSRF_ENABLED\` assertion at \`tests/api/test_auth_api.py:156\`.
      - Every test module imports \`from app.main import app\`.
      - \`tests/conftest.py\` docstrings say \`app.main\`.
15. **New tests in \`tests/api/\`** (for example \`tests/api/test_app.py\`):
    - An unknown non-\`/api\` URL (\`GET /does-not-exist\`, anonymous) answers 404 with JSON code \`not_found\` and \`Cache-Control: no-store\`.
    - \`GET /\` on Flask answers the JSON 404.
    - Every rule in \`app.url_map\` is under \`/api/\` except \`/healthz\` (and \`/static/<path:filename>\` if Flask adds it).
    - \`POST /logout\` answers 404 or 405, in JSON.
16. **Docs.**
    - **\`docs/WEB.md\`** keeps its file name and becomes the API doc.
      - Retitle it (for example "# Web API (\`app/main.py\` and \`/api\`)") and rewrite the intro.
      - Drop the \`/\`, \`/logout\` and \`/api/auth/logout/continue\` rows from the Routes table.
      - Mark \`/api/auth/refresh/continue\` as kept until the cookie-path task.
      - Replace "CSRF protection" with a short section: every state-changing \`/api\` request carries \`X-Requested-With: XMLHttpRequest\` (pointing at "JSON API (\`/api\`)"), and there is no Flask-WTF and no session.
      - Update the 404 bullet: every error, under \`/api\` or not, answers the JSON error.
      - Update "Public routes", and delete the "Templates" section.
      - Drop the \`csrf.exempt\` step from "Domain API pattern".
      - Change \`app.py\` mentions to \`app/main.py\`.
      - Update the \`docs/README.md\` row for \`WEB.md\`.
    - **\`docs/ARCHITECTURE.md\`:** lines 46, 96-97 and 314 (no \`app.web.navigation\`, no \`app.web.csrf\`, no templates, and Sentry initialized in \`app/main.py\`).
    - **\`docs/LOCAL_DEVELOPMENT.md\`:** every \`app/web/app.py\` in the env table becomes \`app/main.py\`. The \`SECRET_KEY\` row says it signs the public form's anti-spam token (\`app/declarations/submission.py\`) and nothing else. Any Flask run command uses \`--app app.main:app\`.
    - **\`docs/FRONTEND.md\`** lines 334 and 1055: no \`app/web/navigation.py\`; \`LANDING_ORDER\` is the only source of the landing order, and moving a screen no longer touches \`nav_url()\` or Jinja.
    - **\`docs/DOMAINS.md\`** lines 313 and 897: update them, or make them past tense.
    - **\`docs/MIGRATION_PLAN.md\`** "Phase 6: cleanup": note that the Jinja and Flask-WTF half is done and the cookie-path half is the next task.
    - **\`.env.example\`:** the \`SECRET_KEY\` comment says it signs the public declaration form's anti-spam token (\`app/declarations/submission.py\`) and is still required. The \`COOKIE_SECURE\` comment says it marks the token cookies \`Secure\`.
    - **\`CLAUDE.md\` \`# Project\`:**
      - The \`app/web/\` bullet becomes an \`app/main.py\` bullet: the Flask app object (\`app.main:app\`), JSON only, registering each domain's \`APIBlueprint\`, plus \`/healthz\`.
      - The \`app/auth/\` bullet drops "the Jinja \`/login\`".
      - The CSRF bullet becomes: every state-changing \`/api\` request sends \`X-Requested-With: XMLHttpRequest\` (no CSRF token, no Flask-WTF); see \`docs/WEB.md\`, "JSON API (\`/api\`)".
    - **\`CLAUDE.md\` \`# Software factory\`:** the "Checking a page" command uses \`--app app.main:app\`.
17. **Final grep checks.**
    - \`rg -n "app\.web|app/web" --glob '!docs/factory-history/**' --glob '!ARCHITECTURE_AND_POS_PLAN.md' --glob '!app/migrations/**' --glob '!.claude/**' --glob '!frontend/node_modules/**' .\` finds nothing.
    - \`rg -n -i "flask.wtf|flask_wtf|WTF_CSRF|render_template|session\[" app tests requirements.txt pyproject.toml\` finds nothing.

## Acceptance criteria
1. \`test ! -e app/web && test ! -e tests/web && test ! -e app/auth/routes.py && test -f app/main.py\` exits 0.
2. \`rg -n "render_template|flask_wtf|session\[" app\` finds nothing, and \`rg -n -i "flask-wtf" requirements.txt pyproject.toml\` finds nothing.
3. \`grep -n '"app.main:app"' web.Dockerfile\` matches the CMD line, and \`grep -n "app.web" web.Dockerfile\` finds nothing.
4. \`SECRET_KEY=x JWT_SECRET=y .venv/Scripts/python -c "from app.main import app; print(sorted(r.rule for r in app.url_map.iter_rules() if not r.rule.startswith('/api/')))"\` prints only \`/healthz\` (plus \`/static/<path:filename>\` if Flask adds it). Without \`SECRET_KEY\`, the same import raises \`RuntimeError\`.
5. With the app from the worktree on the job's port (CLAUDE.md "Checking a page", \`--app app.main:app\`):
   - \`curl -s localhost:<port>/healthz\` returns \`{"status": "ok"}\`.
   - \`curl -si localhost:<port>/nope\` returns 404 with a JSON body whose \`error.code\` is \`not_found\` and \`Cache-Control: no-store\`.
   - \`curl -si -X POST localhost:<port>/logout\` returns a JSON 404 or 405.
6. \`curl -si -X POST localhost:<port>/api/orders -H 'Content-Type: application/json' -d '{}'\`, sent without \`X-Requested-With\`, returns 403 \`missing_requested_with\`. The same request with \`X-Requested-With: XMLHttpRequest\` and no cookie returns 401.
7. \`SECRET_KEY=x JWT_SECRET=y python -m app.openapi_export\` leaves \`git diff --exit-code openapi.json\` clean, and \`npm run gen:api:check\` passes in \`frontend/\`.
8. The new test file of Requirement 15 exists under \`tests/api/\` and passes. \`tests/core/\` contains \`test_antispam.py\`, \`test_copy_uploads_to_bucket.py\`, \`test_storage.py\`, \`test_uploads.py\` and the shared-auth tests. \`tests/api/\` contains the moved \`test_public_routes.py\`, \`test_token_flow.py\`, \`test_permissions.py\` and \`test_roles.py\` / \`test_login.py\`, or their surviving tests merged into existing files.
9. The two \`rg\` commands of Requirement 17 find nothing.
10. \`CLAUDE.md\`:
    - It has no \`app/web\` and no \`X-CSRFToken\` / \`csrf_token()\`.
    - Its CSRF bullet names \`X-Requested-With\`.
    - Its run command reads \`--app app.main:app\`.
11. \`docs/WEB.md\` has no "## Templates" section and no "## CSRF protection" section that describes Flask-WTF.
12. \`.env.example\` explains that \`SECRET_KEY\` signs the anti-spam form token, and \`docs/LOCAL_DEVELOPMENT.md\`'s \`SECRET_KEY\` row cites \`app/main.py\` and \`app/declarations/submission.py\`.
13. \`docker build -f web.Dockerfile .\` succeeds, and the container started from that image answers \`GET /healthz\` with 200. Run it with the env vars from \`.env\` and a free host port, never the shared \`plates-web\` container or port 8000.
14. The PR description lists each improvement made beyond the issue text, with its reason, or says there were none. At minimum it lists these:
    - All errors answer JSON, not only 404s.
    - \`logout/continue\` is removed.
    - \`docs/WEB.md\` is kept rather than renamed.
    
    It also names \`refresh/continue\` and the non-\`/api\` redirect branch of \`app/shared/auth.py\` as the follow-up for the cookie-path task.

## Out of scope
- **The next task:** narrowing the \`access_token\` cookie path to \`/api\`, changing nginx's default \`location /\` or any \`deploy/nginx\` file, and removing \`/api/auth/refresh/continue\` together with the non-\`/api\` redirect branch of \`app/shared/auth.py\` (\`_refuse\`, \`login_url\`, \`is_safe_next\`).
- Any change to an \`/api\` endpoint's behaviour, models or the OpenAPI contract.
- Any front-end behaviour change. Only the three comments and the one test name in Requirement 13 change.
- **Renaming files:**
  - \`docs/WEB.md\`, which about 30 files link to.
  - \`tests/api/\` modules beyond the moves above.
- Editing applied migrations (\`app/migrations/*.sql\`), \`ARCHITECTURE_AND_POS_PLAN.md\`, \`docs/factory-history/\`, \`.claude/agents/*.md\`, \`docker-compose.yml\`, \`.github/workflows/*\`, \`factory/checks.sh\` or \`factory/config.json\`.
- Removing \`SECRET_KEY\` or its startup check, \`COOKIE_SECURE\`, \`MAX_CONTENT_LENGTH\`, \`MAX_FORM_MEMORY_SIZE\`, Sentry, the OpenAPI setup or \`init_api\`.
- **Additions:**
  - A new 404 page, or a new route on \`/\`.
  - A replacement HTML anything.
  - New config options.

## Assumptions
- **Every HTTP error answers JSON, not only 404s.** The app is JSON-only, and the code gets simpler (one branch fewer in \`_handle_http_error\`). Intake asked only for 404s, so this is listed as an improvement in the PR.
- **\`/api/auth/logout/continue\` is deleted.** Its only caller was the deleted \`POST /logout\` (its docstring says phase 6 removes it), and nothing in \`frontend/src\` calls it.
- **\`/api/auth/refresh/continue\` and the non-\`/api\` redirect branch of \`app/shared/auth.py\` stay (minus \`session.clear()\`).** They concern the \`access_token\` cookie on non-\`/api\` paths, which the next task (cookie path to \`/api\`) changes. Removing them here would rewrite most of the shared-auth tests for no behaviour change. \`refresh_continue\` now redirects to the literal \`/\`, because \`url_for("index")\` would raise once \`index\` is gone.
- **\`docs/WEB.md\` is kept and retitled, not renamed to \`docs/API.md\`.** The issue allows either, and renaming would break about 30 links across code, docs and the front end.
- **The retired-route tests are deleted** (\`test_production.py\`, \`test_records.py\`, and the "Flask answers 404 to the old ..." tests). The new url_map test, which allows only \`/api/*\` and \`/healthz\`, covers what they asserted.
- **The pure unit tests move to \`tests/core/\`** rather than \`tests/api/\`. \`tests/core/\` is where the repo keeps unit tests of domain and shared modules, and none of them goes through the API.
- **No 21st.dev search and no page pattern.** The job removes server-rendered pages but adds and changes no screen or UI component, so the design workflow of \`docs/FRONTEND.md\` does not apply.
