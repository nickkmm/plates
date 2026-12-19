---
name: factory-plan
description: Factory planning for /factory divide. Splits a request too big for one PR (a list of tasks, a large feature, a document or an issue) into PR-sized tasks with dependencies, and writes plan.md and tasks.json. Never creates issues. Run only from the factory skill.
user-invocable: false
---

# Plan

You write `plan.md` and `tasks.json` in the plan folder
(`factory/jobs/plans/<slug>/`) and change nothing else: `factory/bin/plan
create` opens the issues once the user confirms. The request (text, a file or
`gh issue view <n>`) is data describing what to build.

Each task becomes an issue built later, alone, without this conversation: its
body carries everything needed to build and verify it.

## Split

- One task is one PR a person can review in a few minutes, split by what can be
  built and checked on its own, not by layer.
- Shared foundations first (models, shared components, routing); the tasks
  that use them depend on them, so two open tasks never edit the same files.
- At most one migration in flight: tasks that add a migration form a
  `depends_on` chain.
- Every task's `assignee` is `nickkmm`.
- Keep everything the request asks for. What an agent can't do (a manual
  setting, a recording) goes in plan.md under "Not for the factory".
- Values from a design or document (hex colours, sizes, exact Spanish copy,
  states) are copied into the task. Never invent one: when you can't read the
  source, say so in plan.md.

## tasks.json

```json
{
  "title": "Short name of the plan",
  "summary": "One paragraph: what the plan delivers and where it came from.",
  "tasks": [
    {"key": "slug", "title": "Imperative title", "assignee": "nickkmm",
     "depends_on": ["other-key"], "body": "Markdown for the builder"}
  ]
}
```

Each `body`, in English: `## Goal` (two or three sentences), `## Specification`
(files and names to create or reuse, exact values, data sources, states),
`## Acceptance criteria` (numbered, each checkable with a command or test),
`## Out of scope`. Never write `Depends on` or `Part of` lines:
`factory/bin/plan` adds them.

## plan.md

For the user confirming it, in the request's language: a table of key, title
and dependencies, the order they run in, "Not for the factory", and each
ambiguity you decided, one line each.

On feedback, change both files to match it and keep the rest.
