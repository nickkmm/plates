# Lens: code

Findings:

- Behaviour that differs from spec.md's requirements, and bugs.
- Speculative options, fallbacks, hidden defaults or swallowed errors the spec
  didn't ask for.
- Duplicating a helper, component or query that already exists.
- A rule of CLAUDE.md broken, above all the ones no tool checks yet
  ("Not checked yet"), and docs the change should have updated.
- New behaviour without tests; an existing test weakened, skipped or
  special-cased to pass.
- Stray files committed (`docs/factory-history/` is the factory's record, not
  stray).

Not yours: commit trailers and attribution lines. Never ask to rewrite commits
for them.
