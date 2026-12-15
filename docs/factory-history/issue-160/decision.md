ESCALATE

## Summary
- `/declarations` is now a Next.js review inbox: stage tabs with counts, list and detail side by side, photo zoom, `A` / `R` review with auto-advance, the *Notarizada* switch with Undo, and *Crear pedido*.
- The staff Jinja pages and `app/declarations/routes.py` are gone. nginx redirects the old URLs. The only API change is the added field `cards.plate_types`.
- Gate, CI and all four reviews pass on commit `c5ff19c`, and the change stays inside intake's Scope.
- Reading the code, I found one gap the reviews missed: `A` can approve a declaration while the *Motivo* list or the user menu is open, and an approval can't be undone.
- Nobody has run the screen against a real Flask and database yet.

## Why
The work is complete and well tested against a stubbed API. I recommend waiting for two things: a small fix to the shortcut guard, and one pass by a person on real data. The change also switches a live production route in nginx and replaces the screen that approves customers and ownership cards, so this project requires a person to check it first.

## Acceptance criteria
"Reported" means I rely on build.md, a review or CI and did not repeat the check.

1. Playwright spec (approve and advance, reject, *Crear pedido*, axe): met. Reported by the UX review, 6 of 6 passed. I read the spec and it asserts the PATCH bodies and the URL.
2. Vitest coverage: met. I ran the declarations, schema, photo zoom and shell test files: 52 passed.
3. Tabs, URL state and zoom in the browser: met with a stubbed API only. Reported by the builder; the code matches.
4. 375 px layout: met. The e2e test asserts no sideways scroll and *Volver a la lista*. The UI reviewer could not look at rendered pages.
5. Sidebar count and permission: met. The shell tests are in my run, and the request is disabled without `declarations.review`.
6. nginx file: met. I read the three `location` blocks; the CI `nginx` job passes.
7. Old files deleted, no references left: met. I checked the folders and searched `app` and `tests`.
8. Public form files unchanged: met. The diff for those four files is empty.
9. `/declaraciones` is 404 on Flask and `ingest.html` has the new links: met. I read the template and the 404 test; the suite passes.
10. `plate_types` in the API and the generated client: met. I read the code and its unit test; CI `test` and `frontend` pass.
11. Storybook stories: met. The story files are in the diff; the axe scan result is reported by the builder.
12. Docs: met, with one harmless extra. `docs/MIGRATION_PLAN.md` still names `/declaraciones`, marked as retired.
13. PR description: met. It has the checklist, the parity list with its removals, and the improvements.

## For the human
Recommendation: don't merge yet

**1. Fix the shortcut guard first (small).**
- `A` and `R` are ignored in text fields and dialogs, but not in an open dropdown. The *Motivo* filter is a Radix select and the user menu a Radix menu, so neither matches the guard's `select` or `dialog` checks.
- With a pending declaration open, pressing `a` while either one is open would approve it at once. That creates or links customers and ownership cards, and the API can't undo it.
- I found this by reading the code, including the installed Radix source. I did not reproduce it in a browser.
- Suggested fix: also ignore keys inside `[role='listbox']`, `[role='menu']` and `[role='combobox']`, with a test that presses `a` in the open *Motivo* list.
- File: `frontend/src/features/declarations/hooks/use-review-shortcuts.ts`

**2. Decide: is it right that `A` approves with no confirmation?**
The spec assumed yes, as the issue describes. The alternative is a confirmation step, at least when a *Reasignar esta tarjeta* box is ticked. If you keep it as is, only the fix above is needed.

**3. Try it once on the local stack, through nginx, with real data.**
- Approve a declaration with a flagged card and *Reasignar* ticked, and reject another.
- On one with a `PÉRDIDA` card, turn *Notarizada* on, use *Deshacer*, turn it on again, then follow *Crear pedido* to `/ingest` and save the order.
- Open real cédula and card photos with zoom, the signature, the PDF and the ZIP.
- Open `/declaraciones` and `/declaraciones/<id>` and confirm they redirect.
- Sign in as a production user: no *Declaraciones* entry, and no access to the page.
- Look at the page and the sidebar count on a phone.

**What to know before merging**
- Merging deploys to production. The Jinja page is deleted in the same PR, so going back means reverting it.
- Until the point of sale moves to Next, *Crear pedido* opens `/ingest`, not the issue's `/orders/new`, which does not exist yet.
- Not blocking: the search text, which can be a name or ID number, travels in the URL and can reach the nginx access log. The old page did this too, but the new one searches as you type and refetches every 30 seconds, so it writes more of those lines. The security review suggests a separate issue.
- The worktree has an uncommitted block in `frontend/AGENTS.md`, added by `next dev`. It is not in the PR.

**Other files to look at**
- `frontend/src/features/declarations/components/declaration-pane.tsx` (approve, reject, auto-advance)
- `frontend/src/features/declarations/api/use-review-declaration.ts`
- `deploy/nginx/routes/declarations.conf`
- `app/web/navigation.py`
- `tests/api/test_declarations_api.py` (the server checks moved from the deleted tests)
