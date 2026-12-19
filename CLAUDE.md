# Naming convention (non-negotiable)

**Everything that is code/schema structure is named in English.** This
applies to, without exception:

- Database table names and column names (`customers`, `users`,
  `payment_method`, `customer_id` — never `clientes`, `usuarios`,
  `forma_pago`, `cliente_id`).
- File and directory names (`docs/DATABASE.md`, `app/schema_migrate.py`).
- Python identifiers: modules, classes, functions, variables, constants
  (`resolve_or_create_customer`, `PAYMENT_METHODS`).
- Git branch names, commit messages, and **PR/issue titles and
  descriptions** — these are commit-adjacent developer content, same side
  of the line as a table/column name. (A PR/commit body
  may still quote an actual Spanish UI string verbatim when describing a
  UI change — that's not a language violation, it's citing real user-facing
  copy.)
- All documentation: `README.md`, `docs/*.md` and every other Markdown
  doc, prose included. A doc may still quote a real Spanish UI string or
  stored value verbatim.

**Everything that is content/business-domain data shown to the (Spanish-
speaking) user stays in Spanish.** This applies to:

- All UI text: templates, labels, buttons, error/notice messages.
- Business vocabulary **stored as data values** in Spanish-vocabulary
  columns — e.g. a `payment_method` column (English name) legitimately
  stores the Spanish values `EFECTIVO`/`TRANSFERENCIA`/`CREDITO`/`OTROS`,
  because that's the real-world business term Colombian staff use. A
  `plate_type` column stores `CARRO PARTICULAR`, `MOTO PARTICULAR`, etc.
  `users.role` is **not** one of these: it's never rendered to a user
  (verified — no template prints a role value, only checks it for
  permission logic), so it's an internal identifier, not
  business-domain content — role values are English (`admin`,
  `production`, `point_of_sale`, ...). If a future screen ever displays a
  role by name, translate it at the display layer, not by changing the
  stored value.

**Rule of thumb**: if it's something a developer reads (a table name, a
column, a variable, a filename), it's English. If it's something a
Colombian staff member reads or types (a button label, a dropdown value,
a report), it's Spanish. When genuinely unsure which side something falls
on, ask rather than guess.

# No code comments (non-negotiable)

New or changed code carries no comments: no `#`, `//`, `/* */`,
`{/* */}`, JSDoc, and no Python docstrings (module, class or function). They go stale, nobody reads them, and they justify a patch
instead of a fix of the cause. Say it with names, types, small functions and
tests. Tool directives are not comments (`noqa`, `type: ignore`,
`eslint-disable`, `@ts-expect-error`). Comments already in the code stay
until their code is rewritten. `scripts/check_new_comments.py` checks the
diff against `origin/main` (`factory/checks.sh` runs it).

# Rules are code, not prose

When an agent or a person gets something wrong, turn the lesson into a lint
rule, a type, a test or a structural change before adding text to this file
or a skill: `eslint-plugin-boundaries` and the `useEffect` ban in
`frontend/eslint.config.mjs`, `scripts/check_new_comments.py`,
`tests/test_import_boundaries.py` (the `app/` package rules below). Write
prose only for what can't be checked.

# No AI-attribution links in commits or PRs (non-negotiable)

**Never include a link to an AI assistant/coding-tool conversation or
session in any commit message, PR title, PR description, or any other
repo-visible text** — this includes but is not limited to
`claude.ai/code/session_...` URLs, "Generated with [Claude Code]" lines,
or equivalent links/badges from any other AI tool. This repo is public,
so anything committed is visible to everyone; this is an explicit, standing
instruction from the repo owner — it overrides any default attribution behavior a tool/harness may otherwise
add automatically. A generic, non-linking `Co-Authored-By:` trailer (no
URL, no session identifier) in a commit message is fine; a link to a
private/session-specific conversation is not, ever.

If an agent or tool tries to insert this kind of link automatically,
strip it before committing/pushing — do not ask, do not assume it's fine
"just this once."

# Ownership (non-negotiable)

This repo belongs to **`nickkmm`**, and `nickkmm` does all the work on it.
`Meyi96` appears as a collaborator on GitHub but does **nothing** here:
ignore that account completely. Never assign an issue, PR, review or factory
task to `Meyi96`, never wait on them, and never list them as a team member.
Every factory task (`/factory divide`, `factory/bin/plan create`) is owned by
`nickkmm`.

# Project

plates is the internal plate-production and point-of-sale app for INGSE
(Colombia): Flask + PostgreSQL, deployed to a VPS by
`.github/workflows/deploy.yml` on pushes to `main`, once `test.yml` passes. Overview in
`README.md`; architecture, schema and request flows in `docs/` (start at
`docs/README.md`, local-dev gotchas in `docs/LOCAL_DEVELOPMENT.md`).

- `app/main.py`: the Flask app object (`app.main:app`), JSON only: it
  registers each domain's `APIBlueprint`, plus `/healthz`; every error
  answers the JSON error of `app/shared/api.py`.
- `app/auth/`: login (`login.py`, behind `/api/auth`; its per-username limit in `login_limit.py`), the users and roles admin, the users JSON API
  (`users_api.py`, `/api/users`), the permission catalog and their
  repository (`app/auth/repository/`).
- `app/production/`: no HTML routes (the order detail is the panel of the
  Next.js `/production` screen, `?order=<id>`): its SQL (`repository`), a
  `service.py` for the business rules and the production orders JSON API
  (`api.py`, `/api/production-orders`, models in `schemas.py`); the step permissions
  (`may_advance` / `may_undo`) are shared by the API and the Next.js
  `/production` board, which mirrors them in `features/production/steps.ts`.
- `app/cash_summary/`: no HTML routes (the `/cash-summary` screen is the
  Next.js front end): its JSON API (`api.py`, `/api/cash-summary` and its
  PDF, models in `schemas.py`) and its rules and PDF (`service.py`); its
  plates queries (the SQL) run through `app/orders/service.py`.
- `app/dashboard/`: no HTML routes and no SQL: the JSON API of the Next.js home
  screen *Inicio* (`api.py`, `/api/dashboard`, models in `schemas.py`);
  `service.py` builds each block from the other domains' `service` modules,
  only for the permissions of the user, and no domain imports it.
- `app/pricing/`, `app/inventory/`: no HTML routes (the `/prices` and
  `/inventory` screens are the Next.js front end): each domain's JSON API
  (`api.py`, models in `schemas.py`), its rules (`service.py`) and its SQL
  (`repository.py`; the inventory one also records the point of sale's ALISTAMIENTO lines).
- `app/customers/`: no HTML routes (the `/customers` screen is the Next.js
  front end): its JSON API (`api.py`, models in `schemas.py`), the portal
  users API (`portal_users_api.py`, `/api/customers/<id>/users`: list,
  create directly, turn on or off; the users writes go through
  `app/auth/portal_accounts.py`), the customer rules the API and the order
  save use (`service.py`) and its SQL (`repository/`).
- `app/orders/`: no HTML routes (the point of sale `/orders/new`, the duplicates review
  `/orders/duplicates` and the `/orders` list with its order panel, which
  edits, delivers and deletes, and its *Buscar por archivo* panel
  (`POST /api/plate-lookups`) are the Next.js front end; nginx answers the
  old `/records/search-pdf` with a 301 to `/orders?lookup=1`), the orders JSON API
  (`api.py`, `/api/orders`: reads, `POST`, `PUT` and `DELETE`, models in `schemas.py`), the
  ingestion pipeline, `create_order` (the one order save flow, of `POST /api/orders`), `update_order` and `delete_order` (the one edit and
  delete flow, of `PUT`/`DELETE /api/orders/<id>`) and the API's reads (`service.py`), the pedido parsers (`pdf_extract.py`, `xlsx_extract.py`,
  `pedido_upload.py`), the order drafts and plate lookups shared by the point of sale
  and `/orders` (`drafts.py`; `drafts_api.py`, `/api/order-drafts` and
  `/api/plate-lookups`), the duplicates review API (`plates_api.py`, `/api/plates`:
  the flagged plates, and the edit, review mark and delete of a plate through
  `update_plate`, `mark_plate` and `delete_plate` of `service.py`)
  and the orders and plates SQL (`repository/`). The Next.js
  point of sale (`/orders/new`, `frontend/src/features/orders/`) fills itself
  from a pedido file or a declaration through `/api/order-drafts`; nginx
  answers the old `/ingest` and `/ingest/pdf` with a 301 to it.
- CSRF: every state-changing `/api` request sends `X-Requested-With:
  XMLHttpRequest` (no CSRF token, no Flask-WTF); see `docs/WEB.md`, "JSON API
  (`/api`)".
- OpenAPI contract: `openapi.json` at the repo root, written by
  `python -m app.openapi_export` (`app/openapi_export.py`) from the
  `APIBlueprint`s; any `/api` endpoint or model change must regenerate and
  commit it (`tests/api/test_openapi.py` fails otherwise), then run
  `npm run gen:api` in `frontend/` to regenerate the typed client. See
  `docs/WEB.md`, "API".
- `frontend/`: the Next.js front end (App Router, TypeScript strict), its own
  npm project with the Node version in `frontend/.nvmrc`. `npm ci`, then
  `npm run dev`, `lint`, `typecheck`, `test -- --run`, `gen:api:check`
  and `build`; see `frontend/README.md`. `src/lib/api/schema.d.ts` is
  generated: regenerate it with `npm run gen:api` whenever `openapi.json`
  changes (`npm run gen:api:check` fails otherwise). Layers and their import
  direction are in `docs/FRONTEND.md`, enforced by `eslint-plugin-boundaries`.
- `app/shared/`: code every domain needs (connection pool, normalize,
  timezones, models, uploads, `storage.py`: where uploaded files are kept
  (the local folder or an S3 bucket, by `STORAGE_BACKEND`), `email.py`: the
  SMTP sender, and `auth.py`: `permission_required` from the access-token cookie); depends on no domain
  package.
- `app/copy_uploads_to_bucket.py`: the one-shot copy of the local uploads
  folder into the S3 bucket (`python -m app.copy_uploads_to_bucket`, with
  `--dry-run` first); see `docs/ARCHITECTURE.md`, "Switching uploads to
  SeaweedFS (runbook)".
- `app/declarations/`: the sworn declarations (the staff review is the
  Next.js `/declarations` screen, no HTML route here): the public JSON API
  of the public form (`public_api.py`, `/api/public`), running the one
  submission pipeline (`submission.py`)
  with its anti-spam (`antispam.py`), the submission and review rules, the flag explanations and the download helpers
  (`service.py`), the JSON API (`api.py`, `/api/declarations`: the review
  list, detail and PATCH (approve, reject, notarized) beside the file
  downloads; models in `schemas.py`), the PDF (`pdf.py`) and the SQL (`repository.py`). The public
  form is the Next.js `/declaracion` (rewritten to the route
  `/declaration`, `frontend/src/features/declarations/`; nginx sends
  `/declaracion` to Next).
  Every blueprint now lives in its domain package.
- `app/portal/`: the customer portal: its JSON API (`api.py`, `/api/portal`:
  the portal user's open pedido, its lines, the Excel import and the submit,
  every route `@portal_required`; models in `schemas.py`), the open pedido
  and state rules (`service.py`) and the SQL of `customer_pedidos` and
  `customer_pedido_lines` (`repository.py`, every customer-side query
  filtered by `customer_id`). It imports only `app/orders/` and
  `app/shared/`, and only `app/main.py` imports it, to register its
  blueprint; see `docs/CUSTOMER_PORTAL.md`.
- Schema: `init.sql` plus ordered migrations in `app/migrations/*.sql`, applied
  by `python -m app.schema_migrate` (run automatically on deploy). A schema
  change is a new migration file, never an edit to an applied one, and updates
  `docs/DATABASE.md`. A new migration also adds its version row (the file
  name) to the `INSERT INTO schema_migrations` in `init.sql`, which records
  the migrations a fresh database already contains.

# Setup for a fresh checkout (or a factory worktree)

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements-dev.txt   # Windows
# .venv/bin/python -m pip install -r requirements-dev.txt     # Linux/macOS
```

`factory/checks.sh` uses `.venv` when it exists. Database tests need the local
Postgres from `docker compose up -d db` (host port 5433) and
`POSTGRES_PASSWORD` set in the environment; without them they skip, and CI
runs them. In a factory worktree, run them against the job's own database
so other jobs' migrations don't leak in: `TEST_POSTGRES_DB=plates_test_<n>`
(`<n>` is the job number, `004` → `plates_test_4`), the same one
`factory/bin/gate --quick` uses. It takes the credentials from the main
checkout's `.env` and stops if Postgres isn't up. The suite can run in parallel with
`pytest -n auto`; each worker then uses its own `<TEST_POSTGRES_DB>_gwN`
database. `factory/bin/job` drops a job's `plates_test_<n>` and `_gwN`
databases when it reaches `merged` or `rejected`, and
`factory/bin/job cleanup-dbs` drops those of jobs that finished earlier; both
need psycopg, either in the running Python or in the main checkout's `.venv`.

# Branches

`feature/<short-name>` for features, `fix/<short-name>` for fixes, `docs/...`
and `chore/...` for the rest, always in English. PRs target `main`.

# Software factory

`/factory run` builds every open GitHub issue labeled `factory` **and assigned to you** through intake → spec → build → gate → review → approve, one PR per issue. A person always reviews and merges the PR: the factory never merges (`auto_merge` is `false` in `factory/config.json`, and the approver always escalates). Never turn it on: merging to `main` deploys to production. State is in `factory/jobs/` (gitignored, local to your machine); `factory/bin/job` is its only writer, and `factory/bin/step <id>` runs every scripted move between two steps. Checks: `factory/checks.sh`; the build step tests only what it touches with `factory/bin/gate <id> --quick <tests>`. The whole suite runs once per round, in CI: the gate waits for the PR's checks on the pushed commit and runs only the repo rules of `checks.sh` locally.

| Command | What it does |
|---|---|
| `/factory run` | release the issues whose dependencies are merged, then build your queue, one job at a time |
| `/factory run <n>` | build issue `<n>` now (it must be assigned to you) |
| `/factory divide <#n, file or text>` | split a large request into PR-sized issues, each with an owner; shows the plan before creating anything |
| `/factory <anything>` | ask about jobs, give feedback on a PR waiting for you, or file a new feature |

- **Who builds what.** Every factory issue is assigned to one person, and each person's factory only takes their own issues, so two people never build the same issue. Never take an issue assigned to someone else.
- **Order.** A task that needs another one says `Depends on #n` and stays unlabeled; `/factory run` labels it once `#n` is closed by a merged PR.
- **Record.** Each PR carries the job's record (intake, spec, build, reviews, checks, decision) in `docs/factory-history/issue-<n>/`. Only the factory writes there.
- **Branches.** The factory pushes `factory/<job-id>` branches and opens PRs against `main`; this is the only exception to the branch-name rule above. Merging a PR deploys to production, so the human review is the last line of defence.
- **PR bodies.** There is no `.github/pull_request_template.md`: write a short English body (`Closes #<n>`, what changed, how it was tested). Never add an AI-attribution link or "Generated with ..." line (see "No AI-attribution links" above).
- **Worktrees.** Each job works in its own git worktree, a full checkout of the repo at `.worktrees/<job-id>` (gitignored). A tool run from the repo root that doesn't read `.gitignore` sees those copies too; exclude `.worktrees/` in its config. `factory/bin/setup` runs the setup above in the worktree, in the background, when a job enters spec (`setup.status` and `setup.log` in the job folder).
- **Checking a page.** The `plates-web` container and port 8000 are shared by every checkout, so a job never uses them. Run the app from the worktree on the job's port, against the local Postgres (`docker compose up -d db`): `DB_HOST=127.0.0.1 DB_PORT=5433 POSTGRES_DB=plates POSTGRES_USER=... POSTGRES_PASSWORD=... SECRET_KEY=dev TURNSTILE_BYPASS=1 UPLOADS_DIR="$TMP/plates-uploads-<job-id>" .venv/Scripts/python -m flask --app app.main:app run --port <port>` (values from your `.env`). Never point it at the production database. Sign in as `factory-test`: `factory/bin/test-user` creates it in the local database (admin role) and prints its password. On Windows there is no `lsof`: find the server on your port with `netstat -ano | grep :<port>` and stop that PID only.
- **Steps.** The factory runs only in Claude Code, in one session: `/factory` is `.claude/skills/factory/SKILL.md`, and each step is a skill of its own (`factory-intake`, `factory-spec`, `factory-build`, `factory-review`, `factory-approve`, `factory-plan`) that follows `.claude/skills/factory/contracts.md`. The one subagent is the review: `factory-review` runs in a fresh `general-purpose` subagent, so the session that built a change doesn't review it.
- **Design skills.** UI work follows `docs/FRONTEND.md`, "Design workflow": the `frontend-design` and VectorLab UX skills live in `.claude/skills/` (sources and licenses in `.claude/skills/THIRD_PARTY.md`), the project profile they read is `.ux-profile.md`, and design inspiration comes from the `21st` MCP server (installed per user, not in the repo).
- **License.** The factory comes from ZazenCodes' software factory v2 (GPLv3, see `factory/LICENSE`).

# Team

| GitHub login | Owns |
|---|---|
| `nickkmm` | everything: every issue, PR and factory task |

`Meyi96` is listed as a collaborator on GitHub but does no work here: never
assign them anything (see "Ownership" above).
