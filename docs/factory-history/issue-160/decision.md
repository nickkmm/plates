ESCALATE

## Summary
- Round 2 fixed the shortcut problem from the last decision: `A` and `R` no longer fire while the focus is in a dropdown or menu, and two new tests cover it.
- The branch is up to date with `origin/main`, including the new *Inicio* screen, whose declaration links now open `/declarations`.
- The gate, all four reviews and CI pass on commit `0a99096`. The PR has no conflicts.
- I found no code left to fix. What is missing is a person trying the screen with real data: so far it has only run against a stubbed API.

## Why
The code is ready and stays inside intake's Scope. The PR switches a live production route in nginx and replaces the screen that approves customers and ownership cards, so this project requires a person to check it before merging. Approvals can't be undone through the API, and nobody has used the screen with a real Flask and database.

## Acceptance criteria
"Reported" means I rely on build.md or a review and did not repeat the check.

1. Playwright spec (approve and advance, reject, *Crear pedido*, axe): met, reported. It passed in round 2, but before the last merge of `main`, and CI does not run Playwright.
2. Vitest coverage: met. I ran the declarations, shell, photo zoom and dashboard test files on the final commit: 96 passed.
3. Tabs, URL state and zoom in the browser: met with a stubbed API only, reported. The URL state is in the code I read.
4. 375 px layout: met, reported by the builder. The UI reviewer could not render the page.
5. Sidebar link, count and permission: met. The shell tests are in my run, and the count request is disabled without `declarations.review`.
6. nginx file: met. I read the three `location` blocks, and the CI `nginx` job passes.
7. Old files deleted, no references left: met. I checked the folders and searched `app` and `tests`.
8. Public form files unchanged: met. The diff for those four files is empty.
9. `/declaraciones` is 404 on Flask and `ingest.html` has the new links: met. I read the test and the template; the full suite passes.
10. `plate_types` in the API and the generated client: met. I read the code; the CI `test` and `frontend` jobs pass.
11. Storybook stories: met. The story files are in the diff; the axe scan is reported from round 1.
12. Docs: met, with one harmless extra. `docs/MIGRATION_PLAN.md` still names `/declaraciones`, marked as retired.
13. PR description: met. It has the checklist, the parity list with its removals, and the improvements.

## For the human
Recommendation: don't merge yet

No more code changes are needed. Merge once you have done the check in point 1 and are happy with point 2.

**1. Try it once on the local stack, through nginx, with real data.**
- Approve a declaration with a flagged card and *Reasignar* ticked, and reject another.
- On one with a `PÉRDIDA` card, turn *Notarizada* on, use *Deshacer*, and turn it on again. Then follow *Crear pedido* to `/ingest` and save the order.
- Open real cédula and card photos with zoom, the signature, the PDF and the ZIP.
- Open `/declaraciones` and `/declaraciones/<id>` and confirm they redirect.
- From *Inicio*, open the declarations entry under pending items and one in the activity list.
- Sign in as a production user: there should be no *Declaraciones* entry and no access to the page.
- Look at the page and the sidebar count on a phone.

**2. Confirm that `A` should approve with no confirmation.**
This is how it works now, as the issue describes. The code review calls it your explicit decision, but the feedback only says you have not asked for a confirmation step. The alternative is to ask for confirmation, at least when a *Reasignar* box is ticked.

**What to know before merging**
- Merging deploys to production. The Jinja page is deleted in the same PR, so going back means reverting it.
- *Crear pedido* opens `/ingest`, not the issue's `/orders/new`. That screen is now on `main`, but nginx does not route it yet.
- After someone picks a *Motivo*, the focus stays on that filter, so `A` and `R` do nothing until they click elsewhere. This is a side effect of the fix, and it errs on the safe side.
- Not blocking: the search text, which can be a name or ID number, travels in the URL and can reach the nginx access log. The old page did this too, but the new one writes more of those lines because it searches as you type and refetches every 30 seconds. The security review suggests a separate issue.

**Files to look at**
- `frontend/src/features/declarations/hooks/use-review-shortcuts.ts` (the round 2 fix)
- `frontend/src/features/declarations/components/declaration-pane.tsx` (approve, reject, auto-advance)
- `deploy/nginx/routes/declarations.conf`
- `app/web/navigation.py` and `app/dashboard/service.py` (links to the new screen)
- `tests/api/test_declarations_api.py` (the server checks moved from the deleted tests)
