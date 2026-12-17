VERDICT: CHANGES

## Summary
- Reviewed the new public `/declaration` Next route (stepper, Datos, Vehículos), its schemas, saved-draft store, server-error mapping, login-redirect exemption and docs.
- The code I read matches the spec closely: options through TanStack Query with data-first rendering, a 401-safe path, a guarded `localStorage` draft that excludes the token and consents, and a pure `mapServerErrors`.
- One spec item is missing: the `CLAUDE.md` entry (requirement 32, criterion 16).
- checks.sh passed. I did not re-run tests.

## Findings
1. CLAUDE.md:~ `app/declarations/` entry: requirement 32 and criterion 16 ask for the new feature to be added to this entry, and build.md leaves it undone. The spec is the job's instruction, so the builder may and must make this edit. Add a sentence like the one build.md suggests: "The Next.js public form (`/declaration`, `frontend/src/features/declarations/`) has its first two steps and is not routed yet: customers still use `/declaracion`." Commit it.

## Notes
- build.md says the full `storybook:a11y` run was not repeated after the SaveConflictDialog story fix. Worth one full run before merge.
- The longest values (30 cards, 200 characters) were not checked on screen, and the page was not run against a live backend. Both are non-blocking.
