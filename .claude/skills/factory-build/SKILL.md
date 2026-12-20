---
name: factory-build
description: Factory step 3 for one job, one round. Implements spec.md (or the gate log, the reviews or the user's feedback) on the job's factory/<job-id> branch, tests it, pushes, opens the draft PR and writes build.md. Run only from the factory skill, when factory/bin/step prints NEXT run factory-build.
user-invocable: false
---

# Build

Follow `.claude/skills/factory/contracts.md`. Code changes go in the worktree;
the one file you write in the job folder is `build.md`. The step's arguments
give the round, the port, and why this round runs.

## Start

1. `cd <worktree> && git branch --show-current` must print the job's branch.
   If it doesn't, write a BLOCKED build.md.
2. In round 1, read `<job folder>/setup.status`: `0` means `.venv` and
   `frontend/node_modules` are ready; `RUNNING` means read the spec and code
   first and check again. Anything else, or no file: read `setup.log` and run
   `factory/bin/setup <job-id>` once. Don't install dependencies yourself.
3. Read what this round answers. When they disagree, the first wins:
   - `feedback-<k>.md`: the user's feedback on an escalated job. Read
     `decision.md` and the earlier round folders too.
   - The reviews in `round-<N-1>/`: fix every finding of a `VERDICT: CHANGES`
     file. Notes in `VERDICT: PASS` files are optional.
   - `round-<N-1>/checks.md` and `checks.log`: the gate failed.
   - `spec.md`: round 1, and the acceptance criteria every round.
   - Resuming a round another session started: `build.md` and `git log` show
     how far it got.

## Rules

- Format and lint only the lines you changed, with the tools the repo
  configures. Never reformat a whole file or run `--fix` across the repo.
- Never modify or delete a file in `protected_paths` (`factory/config.json`).
  If the spec can't be met without it, write BLOCKED and name the file.
- Update the existing docs your change makes wrong, in the same branch. Never
  add a `.md` file the spec doesn't name: the gate fails it.
- A migration is a new file plus its `init.sql` row and `docs/DATABASE.md`
  (CLAUDE.md). If a permission check denies a write to `app/migrations/`,
  write BLOCKED naming the migration; never get it written another way.
- Test only what you touch: `factory/bin/gate <job-id> --quick <test files
  or -k>` (ruff, mypy, then pytest on those tests, against the job's own
  test database), naming the tests of the code you changed and of its
  callers. Front end: only the `npm run` scripts that cover the change
  (`lint`, `typecheck`, `test -- --run <files>`, `gen:api:check`).
- Never run the whole suite, `checks.sh` or `npm run build`: the full suite
  runs once per round, in CI on your push, and the gate reads its result.
- Verify every acceptance criterion and record the evidence.

**UI work** (`docs/FRONTEND.md`, "Design workflow", which wins over any skill):
start from the spec's 21st.dev references (`mcp__21st__find`, text queries
only); load `frontend-design` and write its short design plan in build.md
before coding; load every VectorLab skill whose area the change touches:
visual (`anti-slop`, `colour-palette`, `typography`, `spacing`,
`viewports`), structure (`surfaces`, `icon-buttons`), input (`forms`,
`labels`, `defaults`, `keyboard`), voice (`verbs`, `errors`), states
(`loaders`, `empty-states`), motion (`motion`, `transitions`,
`reduced-motion`); before finishing run `ux-audit`, which checks all of them,
fix every applicable hard-rule fail and paste its report in build.md. Its
screenshot checks wait until the factory has a browser: say which ones you
skipped.

## Commit, push, PR

- Stage explicit paths, never `git add -A`; leave `git status --porcelain`
  empty. One-line messages in the style of `git log --oneline`.
- `git push -u origin <branch>`. Push nothing else.
- No PR yet (`gh pr view <branch>` fails): `gh pr create --draft --base main
  --head <branch> --title "<spec title>" --body-file <file>`, body: `Closes
  #<issue>`, what changed, how it was tested. Never mark it ready, never merge.

## build.md

Rewrite it each round; keep the Log of earlier rounds.

```markdown
STATUS: READY

# Build: <spec title>

## Summary

## Changes
Files changed and what each change does.

## Acceptance criteria
1. [x] <criterion>: <evidence>

## Validation
Commands run and their result.

## Log
### Round <N>
What this round did; after round 1, each gate failure, finding or feedback
point and what you did about it.
```

`STATUS: BLOCKED` instead when you can't meet the spec: it contradicts
itself, it needs a decision only a person can make, or the environment fails.
Say exactly what blocks you under `## Blocked`.
