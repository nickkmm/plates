DECISION: ACCEPT
RISK: medium
SURFACES: none
RESCOPED: no

## Summary
- Accepted as written: a `frontend/` Next.js scaffold with its tooling, a generated API client and a `frontend` CI job.
- The dependency #121 is merged: `openapi.json` is committed at the repo root, so `gen:api` has its input.
- No screens, tokens, components, Docker or deployment, and no edit to `factory/checks.sh`, as the issue says.
- Risk is medium because the new CI job also gates the production deploy and the scaffold sets the base every later front-end task builds on.

## Scope
Build what the issue lists, as one PR:
- `frontend/`: latest stable Next.js, App Router, TypeScript `strict`, `output: "standalone"`, Node pinned in `.nvmrc` and `engines`, npm with a committed `package-lock.json`.
- Install and configure Tailwind CSS, shadcn/ui (initialized into `src/components/ui/`), TanStack Query, TanStack Table, React Hook Form + Zod, `nuqs`, `cmdk`, `sonner`, `dnd-kit`, Storybook with `@storybook/addon-a11y`, Vitest + Testing Library (with at least one real test so `npm run test -- --run` runs something), Playwright + `@axe-core/playwright` in `e2e/`, `openapi-typescript` + `openapi-fetch`.
- The folder skeleton from docs/FRONTEND.md "Folder structure": `src/app`, `src/features`, `src/components/ui`, `src/lib/api`, `src/lib/auth`, a `src/lib/format.ts` stub, `src/styles/globals.css`. The generated client lives in `src/lib/api/` (FRONTEND.md wins over the `src/api/` in MIGRATION_PLAN.md; update that line of the plan so the docs agree).
- Scripts: `dev`, `build`, `lint`, `typecheck` (`tsc --noEmit`), `test` (Vitest), `storybook`, `e2e`, `gen:api` (`../openapi.json` to `src/lib/api/schema.d.ts`), `gen:api:check` (fails when the committed output is out of date).
- ESLint with `eslint-plugin-boundaries`: `app -> features -> components -> components/ui`, features import each other only through `index.ts`, `components/ui` never imports features or `lib/api`. Show that a wrong-direction import fails lint (a fixture-based test, or the lint output in the PR).
- CI: a `frontend` job in `.github/workflows/test.yml` running `npm ci`, lint, typecheck, test, `gen:api:check`, build. `deploy.yml` calls `test.yml` as a reusable workflow, and its `deploy` job has `needs: test`, so the deploy waits for every job in `test.yml`, the new one included. Keep it that way.
- `.gitignore`: `frontend/node_modules`, `.next`, and the Storybook and Playwright outputs. ruff and mypy keep checking only `app/`.
- `frontend/README.md` (English): how to run the app, generate the client, run Storybook and the tests. A short mention in `docs/LOCAL_DEVELOPMENT.md`.

Left out (by the issue): screens, design tokens and components, Docker and deployment, nginx routing, and `factory/checks.sh`. Storybook and Playwright are installed and configured but don't need to run in CI in this PR.

## Why
This is the Phase 3 step of docs/MIGRATION_PLAN.md, and docs/FRONTEND.md already decides the stack, the folders and the rules, so there are no open choices. #121 is merged and `openapi.json` is there for the generator. `.github/workflows/test.yml` has a single `test` job today, and `deploy.yml` calls that workflow and runs `deploy` only after it passes. A new job there therefore also gates production, which is why the risk is medium even though no screen changes.

## Questions
