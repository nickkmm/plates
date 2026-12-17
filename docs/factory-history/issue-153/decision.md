ESCALATE

## Summary
- Round 3 fixed everything the last decision asked for: `main` is merged in, the wrong message on *Buscar por archivo* is gone, and the old order links open the new screens.
- The gate and all four reviews pass on 6d20930. GitHub shows the PR as mergeable, its CI checks are green, and the branch contains the latest `main`.
- I found nothing that needs a code change before merging.
- Recommendation: don't merge yet. The PR moves a live route in nginx, and nobody has tried the screen against the real API. Do the checks below first; if they pass, merge it.

## Why
The work meets the spec and stays inside intake's Scope. This project requires a person to check hosting config changes before a merge, because merging deploys to production. The browser tests use a stubbed API, so the real flow from the list to the Flask edit page and back is still untested.

## Acceptance criteria
"Ran" and "read" mean I did it myself. "build.md" means I rely on the builder's recorded run; I did not rerun Playwright.

1. Filters live in the URL: met. Playwright pass per build.md; I read the test and the URL code.
2. Export with the same filters: met. Playwright pass per build.md. It proves the request and the file name, not a real workbook.
3. Old detail URL opens the panel: met. Playwright pass per build.md; I read both redirects.
4. Ctrl+K finds an order: met. Playwright pass per build.md; I ran the command source's Vitest tests.
5. axe, light and dark: met, per build.md.
6. Panel contents: met. I ran the four orders and shell nav Vitest files (41 passed) and read most of the section components.
7. No permission: met. Playwright pass per build.md; I read the test.
8. nginx file: met. I read it, and `tests/test_nginx_conf.py` passes.
9. Removed pages: met. Both templates are deleted in the diff; the removed routes are covered by `tests/web/test_records.py`, which I ran.
10. Edit page: met. I read the route, redirects and delete form, and ran `test_records.py`.
11. Search by file: met. I read the fix and ran its tests, including the four new ones for the message.
12. Re-pointed links: met. I read them in the declaration detail, `/ingest`, the Flask menu and *Inicio*. `main` replaced `cash_summary.html` with a Next screen, and its link is updated too.
13. Shell nav: met. Read in `nav.ts`.
14. Redirects in Next: met. Read in `next.config.ts`.
15. No API change: met. `openapi.json` and `schema.d.ts` are not in the diff.
16. Docs: met. I searched them for `/records`; none still describes it as the list.
17. PR body: met. It has the 6-point checklist, the improvements and the parity list.

My Python run covered the records, search by file, nginx and dashboard API tests: 102 passed.

## For the human
Recommendation: don't merge yet. Merge once these checks pass; I have no code change to ask for.

**Check before merging**

1. **Routing and access.** Read these two files:
   - `deploy/nginx/routes/orders.conf`: `/orders` goes to Next, and `/records` and `/records/<id>` redirect there permanently (301), which browsers remember. Everything else under `/records/` stays on Flask.
   - `app/orders/routes/records.py`: the edit page and search by file need `records.view`, and delete needs `records.delete`. Saving still needs `orders.capture`.
2. **The real flow.** Start the branch with `factory/bin/local-env 058-build-the-orders-list`, then:
   - open an old `/records/<id>` link and check that the order's panel opens;
   - click *Editar pedido*, save a change, and check that you return to the panel;
   - delete a test order;
   - export with a filter on and open the Excel file;
   - open *Buscar por archivo* and upload a pedido.
3. **How it looks.** The UI reviewer took no screenshots; only the builder did. Look at `/orders` with the panel open on a phone width and on desktop, in light and dark.

**Known, not blocking**

- **One Playwright test fails:** `frontend/e2e/roles.spec.ts`, "a role created here, assigned in /users...". The builder says the Next dev tools badge covers the last menu link at 720 px of height, and that the test passes in a taller window. This PR changes neither that test nor the sidebar layout, but nobody ran it on `main` to confirm it fails there too.
- **Filter typing:** from reading `use-debounced-text.ts` and `orders-view.tsx`, a pause right after typing a space can drop the space, so "TRANSITOS SAS" could become "TRANSITOSSAS". I did not reproduce it. Customers, production and users use the same pattern, so one follow-up could fix all four.
- **PR #257** (declarations review) touches some of the same files. Whichever merges second may have conflicts.

**Your call**

- *Editar pedido* appears for anyone with `records.view`, as the spec assumed. Without `orders.capture` they land on a read-only page, so you may want to hide or rename the link for them.
- The list shows the 50 newest matching orders, with a line saying so and no pagination.
