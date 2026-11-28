ESCALATE

## Summary
- Round 2 finished issue #122. The human added the `frontend` CI job (d2887b3). The builder then fixed a Linux typecheck failure in `layout.tsx` (edc23a6) and documented the job in `docs/ARCHITECTURE.md` (97d1818).
- `frontend/` is a Next.js 16.4.6 scaffold with strict TypeScript, standalone output and Node 26. It has a generated API client, a `gen:api:check` script and boundaries ESLint rules with a Vitest test. It adds no screens.
- Gate: `GATE: PASS` at 97d1818 (1936 pytest passed). Review: `VERDICT: PASS` with no findings. All PR checks are green, `frontend` included.
- The change stays inside intake's Scope. It still needs a human merge because it changes CI config (`test.yml`, which gates the deploy) and adds many npm dependencies.

## Why
Every acceptance criterion is met, the gate and the review pass, and the change stays in scope. But it changes CI config that gates production deploys and adds npm dependencies (a new lockfile of about 15.8k lines). Both always need a person to decide. Nothing touches the database, auth, Docker, `deploy.yml` or the Flask app.

## Acceptance criteria
1. Full npm chain passes on a clean checkout: met. build.md shows "CHAIN EXIT 0", and the `frontend` CI job runs the same chain on ubuntu and passes.
2. `.next/standalone/server.js` exists after the build: met, per build.md. `next.config.ts` sets `output: "standalone"`.
3. The boundaries test is listed and covers the three failing imports and one allowed import: met (5/5 tests). The file is `frontend/test/boundaries.test.ts`.
4. A wrong-direction import into `components/ui` fails lint: met. build.md shows the probe file, the `boundaries/dependencies` error and exit 1, then exit 0 after reverting.
5. A stale `schema.d.ts` fails `gen:api:check` with a message naming `npm run gen:api`: met, per build.md and `frontend/scripts/check-api-schema.mjs`.
6. Strict TypeScript, standalone output, and the Node pin agreeing between `.nvmrc` and `engines`: met. I checked `package.json` myself: `engines.node` is `26.x`.
7. Every Requirement 2 package and all nine scripts: met. I read `frontend/package.json` myself.
8. `components.json`, the a11y addon and the axe e2e test: met, per build.md.
9. The skeleton paths are tracked: met, per build.md and the diff stat.
10. No untracked output after build, test, e2e and Storybook runs: met, per build.md.
11. The `frontend` job has the six steps, the actions are pinned to SHAs, and `deploy.yml` is unchanged: met. I checked the diff myself: both `uses:` lines carry 40-character SHAs, `deploy.yml` has no diff, and the `test` job is unchanged.
12. The `frontend` CI check is green: met. I ran `gh pr checks 201` myself: `frontend` pass 42s, `test` pass, CodeQL pass.
13. Dependabot has an npm entry for `/frontend`: met.
14. The doc changes are in, and `grep "src/api/" docs/MIGRATION_PLAN.md` finds nothing: met. I ran the grep myself.
15. No change to `factory/checks.sh`, `factory/config.json`, `pyproject.toml` or `web.Dockerfile`: met. I checked the diff myself.

## For the human
Recommendation: don't merge yet

Everything passes, but these checks are yours to make before you merge (merging to `main` deploys):

1. **CI config gates the deploy.** Check the `frontend` job in `.github/workflows/test.yml`. You wrote it in d2887b3. Through `deploy.yml`'s `needs: test`, a red `frontend` job now blocks every production deploy, including backend-only ones. Confirm you want that.
2. **New dependencies.** Look over `frontend/package.json` and `frontend/package-lock.json`. Watch for one package in particular: `frontend/src/lib/utils.ts` re-exports `cn` from the npm package `cn@0.5.2`, not the usual clsx + tailwind-merge helper. Its package.json points at `github.com/shadcn-ui/cn`, and `shadcn init` added it. Make sure it really is the official shadcn package and not a look-alike name before it ships. The reviewer also flagged it for the first `shadcn add`.
3. **Layout typing fix.** Look at `frontend/src/app/layout.tsx`. It uses explicit `Readonly<{ children: ReactNode }>` props instead of the generated `LayoutProps`, so that `tsc --noEmit` passes in CI without `.next/types`.
4. Optional: the `docs/ARCHITECTURE.md` changes (the CI/CD `test.yml` row and the Dependabot sentence) and the new `frontend/` bullet in `CLAUDE.md`.

Once 1 and 2 check out, this is ready to merge.
