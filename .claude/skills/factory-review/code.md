# Lens: code

Findings:

- Behaviour that differs from spec.md's requirements, and bugs.
- Speculative options, fallbacks, hidden defaults or swallowed errors the spec
  didn't ask for.
- Duplicating a helper, component or query that already exists.
- A convention CLAUDE.md states, broken: English code and schema names with
  Spanish UI copy, domain boundaries, the migration rules, `openapi.json` and
  `schema.d.ts` regenerated with an `/api` change, the docs CLAUDE.md says to
  update.
- New behaviour without tests; an existing test weakened, skipped or
  special-cased to pass.
- Stray files committed (`docs/factory-history/` is the factory's record, not
  stray).

Not yours: commit trailers and attribution lines. Never ask to rewrite commits
for them.
