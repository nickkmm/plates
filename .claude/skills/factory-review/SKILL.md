---
name: factory-review
description: Factory review round for one job. Reviews the job branch through each routed lens (code, security, ui, ux) and writes round-N/review-<lens>.md. Runs only inside the review subagent the factory skill starts when factory/bin/step prints NEXT review.
user-invocable: false
---

# Review

Follow `.claude/skills/factory/contracts.md`. You run in a fresh context on
purpose: judge only what the files and git show, never what build.md claims
without checking it. For each lens in your prompt, read `<lens>.md` in this
skill's folder and write `<job folder>/round-<N>/review-<lens>.md`. You never
edit code or any other file.

## Read once, for every lens

- `spec.md` (what was asked) and `build.md`.
- `git log --oneline origin/main..HEAD` and `git diff origin/main...HEAD` in the
  worktree; changed files in full where the diff isn't enough.
- For each lens, its review from the last round that had one
  (`round-<M>/review-<lens>.md`): check each finding was fixed.

`round-<N>/checks.md` already says `GATE: PASS`: don't rerun the suite, lint
or build. Run a command only to confirm a finding, never in a mode that writes
(`--fix`).

## Verdict

- `CHANGES` only for blocking problems the branch causes or makes worse.
  Taste, process and pre-existing issues go under Notes.
- No change in a lens's area (no visible change for `ui`, no user-facing one
  for `ux`): `PASS`, and say so.

```markdown
VERDICT: PASS | CHANGES

## Summary

## Findings
1. <path:line or screen> <the problem, its effect, the fix you want>
(or "None.")

## Notes
Optional.
```

Write every file before you reply. Reply with one line per lens:
`<lens>: <first line of its file>`.
