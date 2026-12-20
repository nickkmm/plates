---
name: factory-spec
description: Factory step 2 for one job. Turns the accepted issue and intake's Scope into spec.md with testable acceptance criteria. Run only from the factory skill, when factory/bin/step prints NEXT run factory-spec.
user-invocable: false
---

# Spec

Follow `.claude/skills/factory/contracts.md`. You write `<job folder>/spec.md`
and change nothing else. Read code in the worktree.

## Rules

- **intake.md's Scope is binding.** What intake left out goes under Out of
  scope.
- Don't ask: intake already asked the author what only they could answer.
  Decide the rest and list each call under Assumptions. The approve step holds
  the PR for a person when an assumption is really a business decision.
- When the repo already has a pattern for this (a component, a helper, a
  query style), name it in Context and require it.
- Require the doc and contract updates the change needs, as CLAUDE.md lists
  them: `docs/DATABASE.md` and `init.sql` with a migration, `openapi.json`
  and `npm run gen:api` with an `/api` change, CLAUDE.md for a new module.
- A new Markdown file only when the issue asks for one: name its path in
  Requirements, since the gate fails any new `.md` the spec doesn't name.
- Never require a change to a file in `protected_paths` (`factory/config.json`):
  the gate fails the branch.
- Don't make "the checks pass" a criterion: the gate runs `factory/checks.sh`
  every round. Ask for new tests where the behaviour can be tested.
- Every acceptance criterion must be checkable by someone with only the repo:
  a test, a command, an API call as the test user (see the contracts), or a
  file's content. There is no browser yet, so don't write criteria only a
  screenshot could check.

**UI work** (`docs/FRONTEND.md`, "Design workflow"): search 21st.dev with
`mcp__21st__find`, text queries only (an `id` fetches code), several queries,
and name 3 to 5 references in Context (name, URL, what each is a reference
for). Load the `page-patterns` skill and name the page pattern in
Requirements.

## spec.md

```markdown
# <short title>

> Issue #<n>: <issue title>

## Summary

## Context
Where this lives today: files, components, data. Cite paths.

## Requirements
Numbered.

## Acceptance criteria
Numbered. Each: one observable behaviour and how to verify it.

## Out of scope

## Assumptions
Each call you made, with a one-line reason.
```
