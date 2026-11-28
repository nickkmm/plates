# Scaffold the Next.js front end with its tooling and CI

> Issue #122: Scaffold the Next.js front end with its tooling and CI

## Summary
- Adds a `frontend/` Next.js project (App Router, TypeScript `strict`, standalone output). It has the stack, folder skeleton and lint rules from `docs/FRONTEND.md`, and no screens.
- Generates a typed API client from the committed `openapi.json` into `src/lib/api/`. `gen:api:check` fails when the client is stale.
- `eslint-plugin-boundaries` enforces the dependency direction, and a Vitest test shows that an import in the wrong direction fails lint.
- A new `frontend` job in `.github/workflows/test.yml` gates the deploy, because `deploy.yml` reuses that workflow behind `needs: test`.
- Docs are updated: `frontend/README.md`, `LOCAL_DEVELOPMENT.md`, `ARCHITECTURE.md` CI/CD, `MIGRATION_PLAN.md` (`src/api/` becomes `src/lib/api/`), the `FRONTEND.md` status line and `CLAUDE.md`.

## Context
- **Plan and rules.** `docs/FRONTEND.md` holds "Stack" (lines 12-27), "Folder structure" (29-65) and "Rules" (67-120). `docs/MIGRATION_PLAN.md` holds "Target layout" (line 67-68, which says `frontend/src/api/`) and "Phase 3" (line 226-236, which says `npm run gen:api` produces `src/api/`). Intake decided that FRONTEND.md wins: the client goes in `src/lib/api/`, and both MIGRATION_PLAN lines must be updated. FRONTEND.md line 3-4 still says "Nothing here is implemented yet".
- **The contract.** `openapi.json` at the repo root is written by `python -m app.openapi_export` (`app/openapi_export.py`) and checked by `tests/api/test_openapi.py`. `.gitattributes` forces it to LF. Today it covers only `/api/auth` (see `docs/WEB.md`, "API").
- **CI.** `.github/workflows/test.yml` has one job, `test` (Postgres service, ruff `app/`, mypy `app/`, pytest). It triggers on `pull_request`, on push to `main` and on `workflow_call`. `.github/workflows/deploy.yml` calls it as the job `test`, and `deploy` has `needs: test`, so every job in `test.yml` gates production. Every third-party action is pinned to a full commit SHA with a `# vX.Y.Z` comment, and the workflow keeps `permissions: contents: read` (`docs/ARCHITECTURE.md`, "CI/CD", lines 135-160, documents both rules and the steps table).
- **Dependabot.** `.github/dependabot.yml` has one entry per ecosystem (pip, github-actions, docker). Each entry is weekly, ignores majors and groups minor and patch updates.
- **Python tooling scope.** In `pyproject.toml`, ruff and mypy are run on `app/` (CI and `factory/checks.sh`), mypy `files = ["app", "tests"]`, and pytest `testpaths = ["tests"]`. None of them reaches `frontend/`, and that must stay true.
- **`.gitignore`** has no Node entries today.
- **`web.Dockerfile`** copies only `app/`, so the Flask image is unaffected. Docker and the deploy of the front end belong to a separate task.
- **Node on this machine.** Node v26 is installed at `C:/Program Files/nodejs`, but it is not on the bash `PATH`. Prefix commands with `export PATH="/c/Program Files/nodejs:$PATH"`.
- **Lockfile risk.** A `package-lock.json` created on Windows has to install cleanly with `npm ci` on `ubuntu-latest`. Native optional packages (SWC, Tailwind's oxide, lightningcss) are the usual failure, and the CI job is what proves it.
- `factory/checks.sh` and `factory/config.json` are protected and must not be touched.

## Requirements
1. **Project.** `frontend/` is a Next.js project on the latest stable major at build time:
   - It uses the App Router, a `src/` directory and TypeScript with `"strict": true`.
   - A `@/*` path alias points to `src/*`.
   - `next.config.ts` sets `output: "standalone"`.
   - npm is the package manager, and `frontend/package-lock.json` is committed.
   - The Node major is pinned in both `frontend/.nvmrc` and `package.json` `engines.node`, and the two agree.
2. **Dependencies.** All of these are installed as dependencies or devDependencies of `frontend/package.json`, and configured where they need it:
   - Tailwind CSS.
   - shadcn/ui, initialized with `components.json` pointing its `ui` alias at `src/components/ui` and its CSS at `src/styles/globals.css`.
   - `@tanstack/react-query` and `@tanstack/react-table`.
   - `react-hook-form`, `zod` and `@hookform/resolvers`.
   - `nuqs`, `cmdk`, `sonner` and `@dnd-kit/core`.
   - Storybook (Next.js framework) with `@storybook/addon-a11y` enabled in `.storybook/main.ts`.
   - Vitest with `@testing-library/react` and a jsdom (or happy-dom) environment.
   - `@playwright/test` and `@axe-core/playwright`, with `playwright.config.ts` and the tests in `frontend/e2e/`.
   - `openapi-typescript` and `openapi-fetch`.
   - `eslint` and `eslint-plugin-boundaries`.
3. **Folder skeleton,** as in FRONTEND.md "Folder structure". Every empty directory gets a `.gitkeep` so git tracks it.
   - `src/app/` holds a root `layout.tsx` (`<html lang="es">`), a minimal placeholder `page.tsx`, `loading.tsx` (a skeleton), `error.tsx` (a client component with a retry), and `providers.tsx`. `providers.tsx` mounts `QueryClientProvider`, the `nuqs` Next.js adapter and the `sonner` `Toaster`. `SessionProvider` is not part of this job.
   - The empty folders are `src/features/`, `src/components/ui/` and `src/lib/auth/`.
   - `src/lib/api/` holds the generated `schema.d.ts` and a small `client.ts` that creates the `openapi-fetch` client typed with `paths`. Its base URL is `/api`-relative, it sends cookies (`credentials: "include"`), and it sends the `X-Requested-With: XMLHttpRequest` header that `docs/WEB.md` requires for `/api`.
   - `src/lib/format.ts` is a stub: a module with a comment stating its purpose (COP currency, dates dd/mm/yyyy in America/Bogota, plates), and no real formatters yet.
   - `src/styles/globals.css` is imported by the root layout.
4. **Placeholder copy.** Any text shown on the placeholder page, the loading skeleton or the error page is Spanish. It follows the FRONTEND.md UX copy rules: "tú", no exclamation marks, no em dashes, sentence case.
5. **Scripts** in `frontend/package.json`:
   - `dev` and `build`.
   - `lint` runs ESLint over the project.
   - `typecheck` is `tsc --noEmit`.
   - `test` is Vitest. `npm run test -- --run` runs once and exits.
   - `storybook` and `e2e` (Playwright).
   - `gen:api` runs `openapi-typescript` from `../openapi.json` to `src/lib/api/schema.d.ts`.
   - `gen:api:check` generates into a temporary location, compares the result with the committed `schema.d.ts`, exits non-zero when they differ, and prints a message saying to run `npm run gen:api`. It must work on both Windows and Linux, so it is written in Node, not bash.
6. **Line endings.** `.gitattributes` gets `frontend/src/lib/api/schema.d.ts text eol=lf`, so the check does not read CRLF checkouts as stale. It sits next to the existing `openapi.json` line, and its comment follows the same style.
7. **ESLint boundaries.** The ESLint flat config (`eslint.config.mjs`) uses `eslint-plugin-boundaries` with element types for `app`, `features`, `components` (shared composites), `components/ui` and `lib`. These imports are errors, not warnings:
   - `features` importing from `app`.
   - `components` importing from `features` or `app`.
   - `components/ui` importing from `features`, `app`, `components` (non-ui) or `src/lib/api`.
   - `lib` importing from `app`, `features` or `components`.
   - One feature importing a file of another feature other than that feature's `index.ts`.
   The allowed direction `app → features → components → components/ui`, plus everyone → `lib`, passes. The generated `schema.d.ts` and build outputs are ignored by ESLint. The Next.js ESLint rules (`eslint-config-next` or its flat-config equivalent) are included.
8. **Tests.** At least these Vitest tests, run by `npm run test -- --run`:
   - (a) A test that renders the placeholder page (or the providers around a child) with Testing Library and asserts on what it shows.
   - (b) A boundaries test that runs ESLint programmatically, using the project's own config, on fixture code placed at paths that match the element types. It asserts that `components/ui` importing a feature fails, `components/ui` importing `src/lib/api` fails, a feature deep-importing another feature fails, and an allowed import passes.
   The fixtures must not make `npm run lint` fail on the real tree, and they must not end up in `next build`. Examples are `lintText` with a `filePath`, or a fixtures directory excluded from the real lint and the build.
9. **Playwright and Storybook configs.** `playwright.config.ts` starts the app with `webServer` and runs `e2e/`. `e2e/` contains one smoke test that opens `/` and runs an `@axe-core/playwright` scan. Storybook is configured so `npm run storybook` starts. Neither needs to run in CI.
10. **CI job.** `.github/workflows/test.yml` gets a second job, `frontend`, on `ubuntu-latest` with a `timeout-minutes`:
    - `actions/checkout` and `actions/setup-node` are both pinned to full commit SHAs with a `# vX.Y.Z` comment.
    - setup-node uses `node-version-file: frontend/.nvmrc` and npm caching keyed on `frontend/package-lock.json`.
    - It runs `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test -- --run`, `npm run gen:api:check` and `npm run build`, with `working-directory: frontend`.
    - The workflow-level `permissions: contents: read` and the triggers stay as they are.
    - `deploy.yml` stays unchanged (`needs: test` already waits for the whole reusable workflow).
    - The existing `test` job stays unchanged.
11. **`.gitignore`** ignores `frontend/node_modules/`, `frontend/.next/`, `frontend/out/`, `frontend/next-env.d.ts` (if it is not committed), `frontend/storybook-static/`, `frontend/test-results/`, `frontend/playwright-report/`, `frontend/blob-report/`, `frontend/playwright/.cache/`, `frontend/coverage/` and `*.tsbuildinfo`. No generated output is committed except `schema.d.ts` and the lockfile.
12. **Dependabot.** `.github/dependabot.yml` gets an `npm` entry for `directory: "/frontend"`, with the same weekly schedule, the same major-version ignore and the same minor/patch grouping as the existing entries.
13. **Docs:**
    - `frontend/README.md` (English) covers prerequisites (the Node version from `.nvmrc`), `npm ci`, `npm run dev`, regenerating the client (`python -m app.openapi_export` then `npm run gen:api`) and `gen:api:check`, lint and typecheck, unit tests, Storybook, Playwright (including `npx playwright install`), and the boundaries rule.
    - `docs/LOCAL_DEVELOPMENT.md` gets a short "Front end (`frontend/`)" section that points to `frontend/README.md`.
    - `docs/ARCHITECTURE.md` "CI/CD" describes the `frontend` job in the `test.yml` row and notes that it also gates the deploy.
    - `docs/MIGRATION_PLAN.md`: both `src/api/` mentions (Target layout and Phase 3) become `src/lib/api/`.
    - `docs/FRONTEND.md`: the status line no longer says nothing is implemented. It says the skeleton and tooling exist in `frontend/`, and that screens are still pending.
    - `CLAUDE.md`: a new bullet in "Project" describes `frontend/` (Next.js, its commands, and that `schema.d.ts` is regenerated with `npm run gen:api` whenever `openapi.json` changes), and the "OpenAPI contract" bullet mentions `npm run gen:api`.
    - All docs are written in English.
14. **Python checks.** ruff, mypy and pytest keep covering only what they cover today, and `factory/checks.sh` still passes.

## Acceptance criteria
1. `cd frontend && npm ci && npm run gen:api:check && npm run lint && npm run typecheck && npm run test -- --run && npm run build` exits 0 on a clean checkout. On this machine, run `export PATH="/c/Program Files/nodejs:$PATH"` first.
2. After `npm run build`, `frontend/.next/standalone/server.js` exists.
3. Running `npm run test -- --run` lists the boundaries test. It shows that `components/ui` importing a feature, `components/ui` importing `src/lib/api`, and a cross-feature deep import each produce a `boundaries/*` error, while an allowed import produces none.
4. Add the line `import "@/features/x/components/y";` (or any feature path) to a file under `frontend/src/components/ui/`, then run `npm run lint`: it exits non-zero with a `boundaries` error. Revert the line, and lint exits 0 again.
5. Edit one line of `frontend/src/lib/api/schema.d.ts`, then run `npm run gen:api:check`: it exits non-zero with a message naming `npm run gen:api`. Run `npm run gen:api`, and the check exits 0 again with `git diff` clean.
6. `frontend/tsconfig.json` has `"strict": true`, `frontend/next.config.ts` has `output: "standalone"`, and `frontend/.nvmrc` matches the major in `package.json` `engines.node`.
7. `frontend/package.json` lists every package named in Requirement 2, and has the scripts `dev`, `build`, `lint`, `typecheck`, `test`, `storybook`, `e2e`, `gen:api` and `gen:api:check`.
8. `frontend/components.json` exists and points `ui` at `src/components/ui`. `.storybook/main.ts` includes `@storybook/addon-a11y`. `frontend/e2e/` holds a test that imports `@axe-core/playwright`.
9. These paths are tracked by git (`git ls-files frontend/src`): `src/app/layout.tsx`, `page.tsx`, `loading.tsx`, `error.tsx`, `providers.tsx`, `src/features/`, `src/components/ui/`, `src/lib/api/schema.d.ts`, `src/lib/api/client.ts`, `src/lib/auth/`, `src/lib/format.ts` and `src/styles/globals.css`.
10. After a build and a test run, `git status` shows no untracked files under `frontend/` (`node_modules`, `.next` and the test outputs are ignored).
11. `.github/workflows/test.yml` has a `frontend` job with the six steps from Requirement 10, and every `uses:` in it is pinned to a 40-character SHA. `git diff origin/main -- .github/workflows/deploy.yml` is empty.
12. The `frontend` CI check on the PR is green (`gh pr checks <pr>`).
13. `.github/dependabot.yml` has an `npm` entry for `/frontend`.
14. The docs in Requirement 13 contain the changes listed there. `grep -n "src/api/" docs/MIGRATION_PLAN.md` returns nothing.
15. `git diff origin/main --stat` shows no change to `factory/checks.sh`, `factory/config.json`, `pyproject.toml`'s ruff/mypy/pytest paths, or `web.Dockerfile`.

## Out of scope
- Real screens and features: login, the app shell, navigation, `SessionProvider`, `<Can>`/`usePermission`, `<Plate>` and the real formatters in `format.ts`.
- Design tokens, the visual identity, dark-mode theming beyond what `shadcn init` writes, and any shadcn component added with `shadcn add`.
- Any shared composite (DataTable, PageHeader, ...).
- Storybook stories.
- The front-end Dockerfile, the `plates-front` container, `docker-compose.yml` changes, nginx routing and any deploy change.
- Editing `factory/checks.sh` (the owner adds the front-end steps by hand), `factory/config.json` or `deploy.yml`.
- Running Storybook or Playwright in CI.
- Adding JavaScript/TypeScript to CodeQL. If it looks worthwhile, note it in the PR as a follow-up.
- Changing the Flask API or `openapi.json`.

## Assumptions
- **Node major.** The pin is Node 26, the version installed here, which is the Active LTS line in November 2026. If the chosen Next.js does not support it, use the newest LTS it does support and say so in the PR. Reason: one version for dev and CI.
- **Next.js version.** It is "latest stable at build time" rather than a fixed major. Reason: the issue says latest stable.
- **shadcn defaults.** The default CSS variables that `shadcn init` writes into `globals.css` are kept as they are. Reason: the real tokens are a later task, and init needs some.
- **API client.** `src/lib/api/client.ts` is a thin, hand-written `openapi-fetch` factory next to the generated file. Reason: FRONTEND.md places "generated client + fetch middleware" in `lib/api/`. Only `schema.d.ts` is the generated part, and it is never edited by hand.
- **Providers.** `providers.tsx` wires only the installed libraries (Query, nuqs, sonner). Reason: FRONTEND.md names this file for the app-wide providers, and the session belongs to the login task.
- **Placeholder page.** The page at `/` is a placeholder, not a screen. Reason: `next build` and the Vitest/Playwright smoke tests need a route, and nginx will not route any path to Next until a screen is migrated.
- **Dependabot npm entry.** It is added as a small improvement. Reason: the repo already covers every ecosystem it uses with Dependabot.
- **Boundaries test.** The boundaries proof is an automated Vitest test, not just output pasted in the PR. Reason: it keeps the rule from silently breaking.
