ESCALATE

## Summary
- Issue #229: on `/login`, typing a password showed two eye buttons. The second one is Edge's own reveal button (`::-ms-reveal`).
- Fix: one CSS rule in `frontend/src/styles/globals.css` hides `::-ms-reveal` and `::-ms-clear` on password inputs. The rule has two tests, and `docs/FRONTEND.md` gained one sentence about it. The toggle code is unchanged.
- The gate passed, and all three reviews (code, UI, UX) are PASS with no findings.
- The job is not incomplete. Everything a machine can check is done. The only open item is acceptance criterion 6, which needs someone to look at `/login` in real Edge, and no agent here can type into Edge.

## Why
Six of the seven acceptance criteria are met and verified. Criterion 6, the manual check in Edge, is the one that proves the bug is fixed: jsdom can't render vendor pseudo-elements, and headless Edge can't type into the field. The change also touches the login screen, which this project always has a person check. The code review asks whether Chromium Edge, the Edge that ships with Windows 11, honours `::-ms-reveal`. Microsoft documents that it does, so I expect the fix to work, but only the Edge check confirms it.

## Acceptance criteria
1. globals.css hides `input[type="password"]::-ms-reveal` and `::-ms-clear` with `display: none`: met. I checked this myself in the diff: the rule is inside `@layer base`.
2. login.test.tsx passes, with the new single-toggle test: met (build.md: 18/18 passed). I read the test: it asserts the form's buttons are exactly [toggle, "Entrar"] before and after clicking.
3. The stylesheet test passes, and fails when the rule is removed: met. build.md records the mutation check.
4. The existing toggle test is unchanged and passes: met. The diff doesn't touch it.
5. docs/FRONTEND.md mentions `::-ms-reveal`: met (in the diff).
6. Manual check in Edge, one eye that toggles and that Tab reaches: not met. The builder and all three reviewers left it to a human.
7. No change under `app/`, `openapi.json` or `frontend/src/lib/api/`: met. I checked this myself: `git diff --stat` lists only 4 files, all in scope.

## For the human
Recommendation: don't merge yet. Do the 1-minute Edge check first, then merge.

The code is finished and it's correct. The only thing the factory couldn't do is acceptance criterion 6, because no agent here can type into real Edge. To check it:
1. Run the front end from this branch (`factory/bin/local-env`, or `npm run dev` in `frontend/`), open `/login` in Microsoft Edge, and type something in "Contraseña".
2. Confirm that only one eye button shows, that clicking it shows and hides the text, and that Tab reaches it.
3. If you still see two eyes, don't merge: the selector doesn't reach Chromium Edge's control, and the fix needs another approach.

If you see one eye, merge.

Files to look at:
- `frontend/src/styles/globals.css` (the rule, at the end of `@layer base`)
- `frontend/test/global-styles.test.ts`, `frontend/test/login.test.tsx`
- `docs/FRONTEND.md` (login screen section)

Nothing touches auth logic, data, migrations, env vars, deploy config or dependencies.
