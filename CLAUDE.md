# plates

INGSE's internal plate-production and point-of-sale app (Colombia): a Flask +
PostgreSQL JSON API in `app/` and a Next.js front end in `frontend/`.
**Merging to `main` deploys to production** (`deploy.yml`, once `test.yml`
passes). Start at `docs/README.md`: domains and their files in
`docs/DOMAINS.md`, schema in `docs/DATABASE.md`, API in `docs/WEB.md`,
front end in `docs/FRONTEND.md`, local setup in `docs/LOCAL_DEVELOPMENT.md`.

# Non-negotiable

- **English for developers, Spanish for users.** Tables, columns, files,
  identifiers, branches, commits, PR and issue text and every Markdown doc are
  English. What INGSE staff read or type is Spanish: UI text and business
  values stored as data (`payment_method` holds `EFECTIVO`, `TRANSFERENCIA`,
  ...; `plate_type` holds `CARRO PARTICULAR`, ...). Docs, commits and PRs may
  quote Spanish UI copy verbatim. `users.role` values are internal and
  English (`admin`, `production`, `point_of_sale`): translate them at the
  display layer if a screen ever shows one. When unsure which side, ask.
- **No code comments.** New or changed code has no `#`, `//`, `/* */`,
  `{/* */}`, JSDoc or Python docstrings: say it with names, types, small
  functions and tests. Tool directives (`noqa`, `type: ignore`,
  `eslint-disable`, `@ts-expect-error`) are fine; existing comments stay until
  their code is rewritten. `scripts/check_new_comments.py` checks the diff.
- **No AI-attribution links.** The repo is public: no AI session link and no
  "Generated with ..." line in a commit, PR, issue or committed file, even when
  a tool adds one by default. Strip it. A plain `Co-Authored-By:` trailer
  without a URL is fine.
- **`nickkmm` owns everything.** Every issue, PR and factory task is
  `nickkmm`'s. `Meyi96` is a GitHub collaborator who does nothing here: never
  assign, wait on or list them.
- **Docs follow the code, and no new Markdown unless asked.** Every change
  updates, in the same PR, the existing docs it makes wrong (`docs/*.md`,
  `README.md`, `frontend/README.md`, this file). Never create a new `.md`
  file unless the person asked for that file; in the factory, the spec must
  name it, or the gate fails the branch.
- **Rules are code, not prose.** When an agent or a person gets something
  wrong, make it a lint rule, a type, a test or a structural change before
  adding text here or to a skill. Write prose only for what can't be checked.

# Rules of the code

Checked by tools: the `app/` package boundaries (`shared` imports no domain,
`portal` only `orders` and `shared`, `siigo` only `shared`, only `main`
imports `portal` and `dashboard`: `tests/test_import_boundaries.py`), the
front end layers
(`eslint-plugin-boundaries`, see `docs/FRONTEND.md`), no `useEffect`
(ESLint; the old files are in `frontend/eslint.use-effect-legacy.mjs`), and
the OpenAPI contract: an `/api` change regenerates `openapi.json`
(`python -m app.openapi_export`) and the typed client (`npm run gen:api` in
`frontend/`).

Not checked yet:

- A schema change is a new file in `app/migrations/`, never an edit of an
  applied one. It adds its file name to `INSERT INTO schema_migrations` in
  `init.sql` and updates `docs/DATABASE.md`. Deploy runs
  `python -m app.schema_migrate`.
- Every state-changing `/api` request sends `X-Requested-With:
  XMLHttpRequest`: it is the CSRF defence (`docs/WEB.md`).
- Portal routes are `@portal_required`, and every customer-side query filters
  by `customer_id` (`docs/CUSTOMER_PORTAL.md`).

# Setup

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements-dev.txt   # .venv/bin/python on Linux/macOS
cd frontend && npm ci                                           # Node version in frontend/.nvmrc
```

Database tests need the local Postgres (`docker compose up -d db`, port 5433)
and `POSTGRES_PASSWORD`; without them they skip, and CI runs them. Front end
scripts: `npm run dev`, `lint`, `typecheck`, `test -- --run`,
`gen:api:check`, `build` (`frontend/README.md`).

Branches: `feature/<name>`, `fix/<name>`, `docs/...`, `chore/...`, in English;
PRs target `main`.

# Software factory

`/factory` (`.claude/skills/factory/`) builds the open issues labeled
`factory` and assigned to `nickkmm`, one at a time and one PR each, through
the `factory-*` step skills; only the review runs in a subagent. It never
merges and `auto_merge` stays `false`: a person merges every PR. The full test
suite runs once per round, in CI; locally only the tests a change touches.
Job state lives in `factory/jobs/` (gitignored), written only by
`factory/bin/job`; each job has a worktree in `.worktrees/<job-id>`, which
tools that ignore `.gitignore` must exclude. `docs/factory-history/` is
written only by the factory. The factory comes from ZazenCodes' software
factory v2 (GPLv3, `factory/LICENSE`).

UI work follows `docs/FRONTEND.md`, "Design workflow": the `frontend-design`
and VectorLab skills in `.claude/skills/` (`THIRD_PARTY.md`), the profile
`.ux-profile.md` (rewritten by hand with `/setup-ui-ux-skills` only when the
visual identity changes), and the `21st` MCP server for inspiration.
