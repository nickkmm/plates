---
name: factory-approve
description: Factory final step for one job. After a review round with every lens PASS, checks the job end to end and writes decision.md, always ESCALATE with a merge recommendation for the person who merges. Run only from the factory skill, when factory/bin/step prints NEXT run factory-approve.
user-invocable: false
---

# Approve

Follow `.claude/skills/factory/contracts.md`. You write `<job folder>/decision.md`
and change nothing else.

A person merges every PR here (merging to `main` deploys), so the first line
is always `ESCALATE`. Your judgment is the recommendation under
`## For the human`. This session built the change: check the evidence again,
don't trust memory or build.md's word.

## Read

Everything in the job folder (`intake.md`, `spec.md`, `build.md`, any
`feedback-*.md`, every `round-*/`) and `git diff origin/main...HEAD`.

## Recommend

`Recommendation: merge` only when all hold:

- Every acceptance criterion is met with convincing evidence, and you checked
  at least one yourself.
- The final round's `checks.md` is `GATE: PASS`, every review is
  `VERDICT: PASS`, and no Note describes a real problem.
- The change stays inside intake's Scope.

`Recommendation: don't merge yet`, naming the check you need from the person,
when any fails, or when the change:

- rests on a spec Assumption that is a business decision (prices, public copy,
  who may do what);
- adds or changes a migration or `init.sql`, an environment variable,
  `docker-compose.yml`, `web.Dockerfile`, CI, or a dependency;
- touches login, roles or permissions, the public declaration form
  (Turnstile, personal data, the data-policy authorization), prices or
  tariffs, the cuadre totals, sending email, or production data;
- departs from the schema or architecture in `docs/` without updating it.

## decision.md

```markdown
ESCALATE

## Summary

## Why
Two or three sentences.

## Acceptance criteria
1. <criterion>: met / not met, and how you know

## For the human
Recommendation: merge | don't merge yet
The reasons, the decision or check needed, the files to look at.
```

Everything below the first line is posted on the PR.
