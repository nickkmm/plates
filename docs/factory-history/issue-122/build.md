STATUS: BLOCKED

# Build: Scaffold the Next.js front end with its tooling and CI

## Summary
- `frontend/` is a Next.js 16.4.6 project (App Router, TypeScript strict, standalone output, Node 26) with the whole FRONTEND.md stack, the folder skeleton and no screens.
- `gen:api` / `gen:api:check` generate and check the typed client in `src/lib/api/`; `eslint-plugin-boundaries` enforces the layer direction, proven by a Vitest test.
- Dependabot, `.gitignore`, `.gitattributes` and the docs are updated; draft PR #201 is open.
- Blocked: the `frontend` job in `.github/workflows/test.yml` (Requirement 10, AC 11-12) is missing, because the permission classifier refused the edit to that workflow twice.

## Blocked
Requirement 10 needs a new `frontend` job in `.github/workflows/test.yml`. Both attempts to edit that file were denied by the Claude Code auto-mode permission classifier ("Destructive or Unwanted Actions"). The likely reason is that `test.yml` gates the production deploy. I did not try to get around the denial. A human has to either add the job by hand or allow the edit. This is the exact block to append under `jobs:`, after the `test` job:

```yaml
  # The Next.js front end (frontend/README.md). deploy.yml runs this whole
  # workflow behind needs: test, so this job gates the deploy too.
  frontend:
    runs-on: ubuntu-latest
    timeout-minutes: 15

    defaults:
      run:
        working-directory: frontend

    steps:
      - name: Check out repository
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

      - name: Set up Node
        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: frontend/.nvmrc
          cache: npm
          cache-dependency-path: frontend/package-lock.json

      - name: Install dependencies
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Type-check
        run: npm run typecheck

      - name: Unit tests
        run: npm run test -- --run

      - name: Check the API client is up to date with openapi.json
        run: npm run gen:api:check

      - name: Build
        run: npm run build
```

The SHA `949feb2...` is the commit of the `actions/setup-node` tag `v7.1.0` (latest release, checked with `gh api`). The `docs/ARCHITECTURE.md` "CI/CD" `test.yml` row should then say that it also runs the `frontend` job (`npm ci` → lint → typecheck → `test -- --run` → `gen:api:check` → build), and that this job gates the deploy too. I left that row unchanged so the docs don't describe a job that doesn't exist. Until the job is added, nothing in CI proves that the Windows-made lockfile installs on `ubuntu-latest` (AC 12). The lockfile does list the linux-x64-gnu native packages (`@next/swc`, `@tailwindcss/oxide`, `lightningcss`, rolldown, oxc).

## Changes
- `frontend/` (new): created with `create-next-app`, then:
  - `package.json`: `engines.node: 26.x`, the scripts `dev`, `build`, `start`, `lint` (`eslint .`), `typecheck`, `test`, `storybook`, `e2e`, `gen:api` and `gen:api:check`, and every Requirement 2 package. shadcn init also added `cn`, `lucide-react`, `radix-ui`, `class-variance-authority`, `tw-animate-css` and `shadcn`. `package-lock.json` is committed, and `.nvmrc` holds `26`.
  - `next.config.ts`: `output: "standalone"`, plus the create-next-app defaults. `tsconfig.json` is strict with the `@/*` alias.
  - `components.json` and `src/styles/globals.css`: shadcn init (radix, nova, neutral), with the default variables kept. `--font-sans` is the system font stack from FRONTEND.md instead of Geist. The `button.tsx` that init wrote was removed (out of scope). `src/lib/utils.ts` is the `cn` re-export that init writes.
  - `src/app/`: `layout.tsx` (`lang="es"`, imports globals.css, wraps `Providers`), `page.tsx` (placeholder), `loading.tsx` (skeleton, `role="status"`), `error.tsx` (client, `retry` button "Reintentar"), and `providers.tsx` (QueryClientProvider, NuqsAdapter, sonner Toaster).
  - `src/lib/api/schema.d.ts` (generated) and `client.ts`: openapi-fetch typed with `paths`. `baseUrl: ""` because the contract paths already start with `/api`. It also sets `credentials: "include"` and `X-Requested-With: XMLHttpRequest`.
  - `src/lib/format.ts` is a stub. `.gitkeep` files in `src/features/`, `src/components/ui/` and `src/lib/auth/`.
  - `scripts/check-api-schema.mjs`: runs the openapi-typescript CLI into a temp dir, compares the output with the committed file, and on a mismatch exits 1 with "Run `npm run gen:api`".
  - `eslint.config.mjs`: the Next core-web-vitals and typescript configs, plus boundaries. The element types are `app`, `features` (capture `feature`), `components/ui`, `components` and `lib`. The `boundaries/dependencies` rule is set to `error` with `default: disallow`. A feature may import another feature only through `index.ts`, and `components/ui` may not reach `lib` under `api/**`. Unresolved `@/...` aliases are checked too (`flag-as-external.unresolvableAlias: false` with `checkUnknownLocals`), using source-pattern policies, so importing a feature path that doesn't exist yet still fails (AC 4). `schema.d.ts`, build outputs and `test/fixtures/**` are ignored.
  - `vitest.config.mts` (jsdom, the `@` alias, `test/setup.ts` with jest-dom), `test/page.test.tsx`, and `test/boundaries.test.ts`. The boundaries test runs `ESLint.lintText` with `ignore: false` on paths under `test/fixtures/boundaries/src/`, whose fixture target files exist.
  - `playwright.config.ts` (webServer `npm run dev` on `PORT` or 3000) and `e2e/smoke.spec.ts` (opens `/`, runs an AxeBuilder scan). `.storybook/main.ts` (nextjs-vite, addon-a11y) and `preview.ts`.
  - `README.md` rewritten in English. `AGENTS.md` is kept as Next wrote it: `next dev` re-creates it, so committing it keeps the tree clean.
  - The create-next-app `frontend/.gitignore`, `public/*.svg` and `favicon.ico` were removed; the root `.gitignore` covers the ignores.
- `.gitignore`: the Node and front-end output entries from Requirement 11.
- `.gitattributes`: `frontend/src/lib/api/schema.d.ts text eol=lf`, next to the `openapi.json` line.
- `.github/dependabot.yml`: an `npm` entry for `/frontend` (weekly, majors ignored, `npm-minor-and-patch` group).
- `CLAUDE.md`: the OpenAPI bullet now mentions `npm run gen:api`, and a new `frontend/` bullet lists the commands and the regeneration rule.
- `docs/LOCAL_DEVELOPMENT.md`: a "Front end (`frontend/`)" section. `docs/MIGRATION_PLAN.md`: both `src/api/` mentions are now `src/lib/api/`. `docs/FRONTEND.md`: new status line. `docs/ARCHITECTURE.md`: the Dependabot sentence now includes npm (the CI/CD row is blocked, see above).

## Acceptance criteria
1. [x] Full chain exits 0: `npm ci && npm run gen:api:check && npm run lint && npm run typecheck && npm run test -- --run && npm run build` printed "CHAIN EXIT 0".
2. [x] `.next/standalone/server.js` exists after the build.
3. [x] `npm run test -- --run --reporter=verbose` lists the boundaries tests: "rejects components/ui importing a feature", "rejects components/ui importing src/lib/api", "rejects a feature importing another feature past its index.ts" (each expects exactly one `boundaries/*` error at severity 2) and "allows the dependency direction ..." (expects none). 5/5 tests pass.
4. [x] I added `src/components/ui/probe.ts` containing `import "@/features/x/components/y";`. `npm run lint` then exited 1 with `boundaries/dependencies` at 1:8. After removing the file, lint exited 0.
5. [x] I edited one line of `schema.d.ts`. `gen:api:check` then exited 1 with "... out of date with openapi.json. Run `npm run gen:api` and commit the result." After `npm run gen:api`, the check exited 0 and the file matched the committed one.
6. [x] `tsconfig.json` has `"strict": true`, `next.config.ts` has `output: "standalone"`, `.nvmrc` is `26` and `engines.node` is `26.x`.
7. [x] `package.json` lists every package from Requirement 2 and all nine scripts.
8. [x] `components.json` points `ui` at `@/components/ui` (src/components/ui) and `tailwind.css` at `src/styles/globals.css`. `.storybook/main.ts` has `@storybook/addon-a11y`. `e2e/smoke.spec.ts` imports `@axe-core/playwright`.
9. [x] `git ls-files frontend/src` includes all the listed paths (layout, page, loading, error, providers, `features/.gitkeep`, `components/ui/.gitkeep`, `lib/api/schema.d.ts`, `lib/api/client.ts`, `lib/auth/.gitkeep`, `lib/format.ts`, `styles/globals.css`).
10. [x] After build, test, e2e and Storybook runs, `git ls-files -o --exclude-standard` and `git status --porcelain` print nothing.
11. [ ] BLOCKED: no `frontend` job yet (see Blocked). `git diff origin/main -- .github/workflows/deploy.yml` is empty.
12. [ ] BLOCKED: the job doesn't exist, so the `frontend` CI check can't run on PR #201.
13. [x] `.github/dependabot.yml` has `package-ecosystem: npm`, `directory: "/frontend"`.
14. [~] Every Requirement 13 doc change is in, except the ARCHITECTURE.md CI/CD `test.yml` row, which waits on the job. `grep -n "src/api/" docs/MIGRATION_PLAN.md` returns nothing.
15. [x] `git diff origin/main --stat -- factory/checks.sh factory/config.json pyproject.toml web.Dockerfile .github/workflows/deploy.yml` is empty.

## Validation
- `bash factory/checks.sh`, run from the worktree with `TEST_POSTGRES_DB=plates_test_27`, `TEST_REQUIRE_DB=1` and the main `.env` credentials: passed (ruff, mypy, 1936 pytest passed, shell and factory scripts).
- `npm ci`, `gen:api:check`, `lint`, `typecheck`, `test -- --run` and `build`: passed.
- `PORT=5370 npm run e2e`: 1 passed (the axe scan found no violations), after `npx playwright install chromium`.
- `npm run storybook -- --ci --no-open -p 5370`: "Storybook ready" (with a warning that there are no stories yet), stopped after 90 s.
- The servers on port 5370 were stopped, and nothing else is listening there.

## Log
### Round 1
- Set up `.venv` and ran create-next-app (Next 16.4.6, Tailwind 4.3, ESLint 9). Installed the stack. `@types/node` moved to ^26 to satisfy Vitest's peer range.
- `shadcn init` failed at first: the `npm` it spawned under Git Bash resolved its CLI relative to the project. It worked with a temporary `npm.cmd` shim on PATH (in the scratchpad only).
- Built the boundaries config against eslint-plugin-boundaries 7 (the `boundaries/dependencies` policies API) and checked about 30 import cases with a throwaway probe before writing the test.
- Attempted the `test.yml` edit twice: both were denied by the permission classifier, which left the job BLOCKED. Committed the rest in 3 commits, pushed, and opened draft PR #201.
