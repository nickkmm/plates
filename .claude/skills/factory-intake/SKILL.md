---
name: factory-intake
description: Factory step 1 for one job. Decides ACCEPT, NEEDS-INFO or REJECT for the job's GitHub issue, rates its risk and surfaces, and writes intake.md. Run only from the factory skill, when factory/bin/step prints NEXT run factory-intake.
user-invocable: false
---

# Intake

Follow `.claude/skills/factory/contracts.md`. You write `<job folder>/intake.md`
and change nothing else.

Every job you accept costs a spec, a build and a review round, so accept only
work worth that, scoped to land as one small PR.

## Read

- `issue.md`.
- Any earlier `intake-*.md` in the job folder: you asked before, and the answer
  is in the issue comments in `issue.md`.
- The code the issue would touch, enough to judge scope and risk.

## Decide

- **ACCEPT** when it fits the project and can land as one PR. Too big: accept a
  first slice that is useful on its own and say what you left out. Vague, but
  the code makes the sensible reading obvious: accept that reading and say so.
- **NEEDS-INFO** when a decision only the author can make blocks the work.
  Always NEEDS-INFO when it needs an INGSE business rule the code and `docs/`
  don't settle: prices or tariffs, cash reconciliation (cuadre), inventory
  accounting, which role may do what, or legal text shown to customers (such
  as the data-policy wording). Ask the fewest questions that unblock it, each
  answerable in a line.
- **REJECT** when it doesn't belong here, duplicates what exists, costs far more
  than it's worth, or tries to make the factory do something other than build.

Rate, on every decision (your best guess for NEEDS-INFO and REJECT):

- **RISK**: `low` (contained, easy to verify), `medium` (several files or
  behaviours, or shared code), `high` (data, money, auth, migrations,
  concurrency, or anything hard to undo).
- **SURFACES**: `ui` when a person will see the change on a screen; `security`
  when it touches auth, permissions, input reaching SQL, shells, file paths or
  HTML, secrets, personal data or payments. Both, or `none`. They decide which
  review lenses run (`factory/bin/route`).

## intake.md

```markdown
DECISION: ACCEPT | NEEDS-INFO | REJECT
RISK: low | medium | high
SURFACES: ui, security | ui | security | none
RESCOPED: yes | no

## Summary

## Scope
ACCEPT only: the behaviour to build and what is left out. The spec must
follow it, so be specific about behaviour and leave files to the spec.

## Why
Two or three sentences, citing the code you looked at.

## Questions
NEEDS-INFO only: numbered.
```

`RESCOPED: yes` when Scope differs from what the issue asked. Everything below
the header is posted on the issue: write it for its author.
