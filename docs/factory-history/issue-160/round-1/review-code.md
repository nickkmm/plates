VERDICT: PASS

## Summary
- Adds the Next.js `/declarations` split-pane review inbox on the existing `/api/declarations` API: stage tabs with counts, URL state, A/R shortcuts, reject dialog, notarized switch, order link.
- The only API change is the additive `cards.plate_types` field, wired through service, schema, `openapi.json` and the generated client.
- Retires `app/declarations/routes.py`, its two templates and their tests. It also drops the blueprint registration, repoints the nav and `ingest.html`, and adds `declarations.conf` with 301s from the old URLs, copying the `/production` pattern.
- Docs (CLAUDE.md, WEB, FRONTEND, DOMAINS and others) are updated, and server-side behaviour that only the Jinja tests covered was moved into `tests/api/test_declarations_api.py`.
- `checks.md` is green (2445 passed). The public form files are untouched.

## Findings
None.

## Notes
- The shortcut hook ignores keys typed in inputs and dialogs, and skips modifier keys and repeats. That is sensible: `A` approves at once with no confirmation, which the build notes as a spec assumption.
- `use-review-declaration.ts` casts the approve body to `DeclarationUpdate` because the generated type lists `note` as required. A one-line schema default on the API side would remove the cast later.
- The build admits it did not run against a real Flask and database. The nginx redirects and the real API are exercised only by CI and the stubbed e2e, so check them once by hand before merging.
