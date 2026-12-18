ESCALATE

## Summary
- Builds the last three steps of the public declaration form in Next.js (*Fotos*, *Firma*, *Confirmación*), the submission with Turnstile and upload progress, and the received page.
- `/declaracion` is now served by Next: a rewrite and three security headers in `frontend/next.config.ts`, plus a new nginx route file. The Jinja route, its three templates and their web tests are deleted, and their checks are ported to `tests/api/`.
- Gate PASS (2708 pytest passed at d7fb54b). All four reviews (code, security, UI, UX) PASS with no findings.
- Escalated because the change touches the public declaration form (Turnstile, personal data and identity photos, the data-policy authorization) and the nginx deploy config. A person always merges in this project anyway.

## Why
The spec's acceptance criteria are met, with convincing evidence in build.md, and the change stays inside intake's scope: no API, schema, migration, dependency or `openapi.json` change. But it replaces the public, customer-facing form that collects personal data and identity photos. It also adds an nginx route (`deploy/nginx/routes/public-declaration.conf`, picked up by `include /etc/nginx/routes/*.conf`) that goes to production on merge. The project rules say a person must check both before merging.

## Acceptance criteria
1. Full-stack Playwright, two cards, photos, signature, shown in /declarations: met. build.md records 1 passed at 375px on a throwaway DB, and the resulting row was checked in the database.
2. `declaration.spec.ts` opens /declaracion, the URL stays, no /login redirect: met. 30 passed; `login-redirect.ts` now lists `/declaracion` (checked in the diff).
3. `curl -I /declaracion` returns 200 with the three headers: met per build.md. The headers are in `next.config.ts` for both paths (checked).
4. Deleted files gone and the spec's `git grep` finds nothing: met. I ran the grep myself: no output. `git ls-files` has no `pending-step` or `public_routes.py`.
5. nginx, public-routes and not-found tests pass with the new route test: met. `test_public_declaration_is_routed_to_next` is in the diff, and the gate passed.
6. Legal JSON checked against the PDF text both ways, and equal to the old template: met per build.md (mutation test failed both ways, then passed again after the restore).
7. *Fotos* e2e (marks, focus, capture and no-capture inputs, PDF refused, replace, "Perdí mis placas"): met per build.md.
8. Index reuse and keeping photos across steps: met (Vitest and e2e).
9. *Firma* errors, and the signature survives navigation: met (e2e).
10. *Confirmación* summary, single POST on a double click, correct body: met (e2e).
11. Token timing (3 s minimum, renewal near the limit): met (Vitest with fake timers).
12. Error answers (400 photo, form token, Turnstile, 413 HTML, 429, 503, abort) and a retry without re-entering: met (e2e).
13. Turnstile widget, posted response, reset after a failure, no Cloudflare request without a key: met (e2e).
14. Draft cleared on 201, and no photo, signature or terms data ever in localStorage: met (Vitest and e2e).
15. axe light and dark, no sideways scroll at 375px: met per build.md.
16. Frontend lint, typecheck, test, gen:api:check and build pass, and `openapi.json` is unchanged: met. One Vitest boundaries timeout under load passed when rerun alone.
17. The PR body has the deleted-test list, the review checklist and the improvements: met per build.md (PR #268).

## For the human
Recommendation: don't merge yet. The checks are green, the reviews found nothing, and the scope is clean. But a person has to walk the new public form before it merges, because it handles customers' personal data and identity photos, the Turnstile check and the data-policy authorization, and it changes nginx routing in production.

Check these before merging:
1. **Walk `/declaracion` on a real phone** against the PR's local stack. Take a camera photo for every slot, sign, and submit. Real camera capture is unproven: only the `capture="environment"` attribute was tested. The UI reviewer could not reach *Fotos*, *Firma* or *Confirmación* on screen, and the UX reviewer did not drive the page.
2. **Legal text and data-policy consent:** confirm that `frontend/src/features/declarations/legal-text.json` and the terms checkbox (`components/terms-consent.tsx`, `components/legal-text.tsx`) read exactly like today's form. The test compares the JSON with `app/declarations/pdf.py`.
3. **nginx and deploy:** check that `deploy/nginx/routes/public-declaration.conf` (`location = /declaracion`) and the rewrite and headers in `frontend/next.config.ts` behave in production. Old customer QR codes and links must open the Next form without a redirect or a login.
4. **Optional:** the security reviewer noted that the Next page no longer sends `Cache-Control: no-store`, which the Jinja page did. It is low risk, because the page is a static shell and the API still sends `no-store`, but it can be added to `PUBLIC_FORM_HEADERS`.
5. **Cleanup:** the throwaway database `plates_e2e_69` was left on the local Postgres. Drop it with `DROP DATABASE plates_e2e_69`.

Files to look at: `frontend/next.config.ts`, `deploy/nginx/routes/public-declaration.conf`, `frontend/src/features/declarations/context/submission-context.tsx`, `frontend/src/features/declarations/api/submit-declaration.ts`, `frontend/src/features/declarations/legal-text.json`, `frontend/src/lib/api/login-redirect.ts`, `app/web/app.py`, `app/declarations/submission.py`, `tests/api/test_declaration_submission.py`.
