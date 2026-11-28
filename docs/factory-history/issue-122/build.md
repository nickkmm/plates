STATUS: READY

# Build: Scaffold the Next.js front end with its tooling and CI

## Summary
- `frontend/` is a Next.js 16.4.6 project (App Router, TypeScript strict, standalone output, Node 26) with the whole FRONTEND.md stack, the folder skeleton and no screens.
- `gen:api` / `gen:api:check` generate and check the typed client in `src/lib/api/`. `eslint-plugin-boundaries` enforces the layer direction, and a Vitest test proves it.
- The `frontend` CI job (added by the human in d2887b3) failed on Linux, because `layout.tsx` used the generated `LayoutProps` global. Round 2 typed the props explicitly, and the job now passes on PR #201.
- Round 2 also documented the `frontend` job in the `docs/ARCHITECTURE.md` CI/CD `test.yml` row.

## Changes
- `frontend/` (new): created with `create-next-app`, then:
  - `package.json`: `engines.node: 26.x`, the scripts `dev`, `build`, `start`, `lint` (`eslint .`), `typecheck`, `test`, `storybook`, `e2e`, `gen:api` and `gen:api:check`, and every Requirement 2 package. shadcn init also added `cn`, `lucide-react`, `radix-ui`, `class-variance-authority`, `tw-animate-css` and `shadcn`. `package-lock.json` is committed, and `.nvmrc` holds `26`.
  - `next.config.ts`: `output: "standalone"`, plus the create-next-app defaults. `tsconfig.json` is strict with the `@/*` alias.
  - `components.json` and `src/styles/globals.css`: shadcn init (radix, nova, neutral), with the default variables kept. `--font-sans` is the system font stack from FRONTEND.md instead of Geist. The `button.tsx` that init wrote was removed (out of scope). `src/lib/utils.ts` is the `cn` re-export that init writes.
  - `src/app/`: `layout.tsx` (`lang="es"`, imports globals.css, wraps `Providers`, with props typed as `Readonly<{ children: ReactNode }>` so that `tsc --noEmit` doesn't need `.next/types`), `page.tsx` (placeholder), `loading.tsx` (skeleton, `role="status"`), `error.tsx` (client, `retry` button "Reintentar"), and `providers.tsx` (QueryClientProvider, NuqsAdapter, sonner Toaster).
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
- `docs/LOCAL_DEVELOPMENT.md`: a "Front end (`frontend/`)" section. `docs/MIGRATION_PLAN.md`: both `src/api/` mentions are now `src/lib/api/`. `docs/FRONTEND.md`: new status line. `docs/ARCHITECTURE.md`: the Dependabot sentence now includes npm, and the CI/CD `test.yml` row describes the `frontend` job (`npm ci` → lint → typecheck → `test -- --run` → `gen:api:check` → build) and says that it gates the deploy too.
- `.github/workflows/test.yml`: the `frontend` job, committed by the human in d2887b3 (not edited by the builder).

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
11. [x] `test.yml` has the `frontend` job (d2887b3) with `working-directory: frontend`, running npm ci, lint, typecheck, `test -- --run`, `gen:api:check` and build. `git diff origin/main -- .github/workflows/deploy.yml` is empty.
12. [x] `gh pr checks 201` at 97d1818: `frontend pass 42s`, `test pass 3m18s`, CodeQL and Analyze pass. At d2887b3 the job had failed at typecheck with `src/app/layout.tsx(9,50): error TS2304: Cannot find name 'LayoutProps'`. That is fixed now.
13. [x] `.github/dependabot.yml` has `package-ecosystem: npm`, `directory: "/frontend"`.
14. [x] Every Requirement 13 doc change is in, including the ARCHITECTURE.md CI/CD `test.yml` row. `grep -n "src/api/" docs/MIGRATION_PLAN.md` returns nothing.
15. [x] `git diff origin/main --stat -- factory/checks.sh factory/config.json pyproject.toml web.Dockerfile .github/workflows/deploy.yml` is empty.

## Validation
- Round 2: `rm -rf .next && npm run typecheck` passed, which reproduces the clean CI checkout. Before the fix, the same failure showed up in CI. After it, `lint`, `test -- --run` (5/5), `build` and `gen:api:check` all passed.
- Round 2: `bash factory/checks.sh` with `TEST_POSTGRES_DB=plates_test_27` and `TEST_REQUIRE_DB=1` passed (1936 pytest passed, shell and factory scripts).
- Round 2: `gh pr checks 201` showed every check passing, `frontend` included.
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

### Round 2
- Pulled d2887b3, in which the human added the `frontend` job to `test.yml`. That resolves the BLOCKED Requirement 10. I did not edit the workflow again, as feedback-1.md asked.
- Feedback "confirm the frontend CI check passes, fix the front end if it fails on Linux": the job failed at `npm run typecheck`, because `LayoutProps` is a global type that Next generates into `.next/types`, and a fresh checkout doesn't have it. The spec fixes `typecheck` as `tsc --noEmit`, so I left the script alone and gave `layout.tsx` explicit `Readonly<{ children: ReactNode }>` props (edc23a6). CI now passes.
- Feedback "update the ARCHITECTURE.md CI/CD test.yml row": done (97d1818).
- Pushed both commits to PR #201.
