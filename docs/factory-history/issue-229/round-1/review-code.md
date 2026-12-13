VERDICT: PASS

## Summary
- Job 037 hides the browser's own password reveal and clear buttons (`::-ms-reveal`, `::-ms-clear`) in `frontend/src/styles/globals.css`, so the login field shows only our toggle.
- The change is one commit (a6ec3e0) touching four files: the CSS rule, a stylesheet guard test, a single-toggle test in `login.test.tsx`, and one docs sentence.
- The spec's requirements are covered: the rule is in `@layer base`, the toggle code is untouched, and nothing under `app/`, `openapi.json` or the generated client changed.
- `checks.sh` passed on this commit (1989 pytest passed, lint and mypy clean, per the builder's run).
- Open point: the real acceptance test is the manual check in Edge (spec AC 6), which the builder left to the human.

## Findings
None.

## Notes
- The fix relies on `::-ms-reveal` and `::-ms-clear`, which are the IE and Edge Legacy pseudo-elements. Chromium-based Edge draws its password reveal control differently and may not be reachable by this selector. I could not verify that here. Please confirm on the Edge the user actually runs (Windows 11 ships Chromium Edge) before the PR is merged. If the eye is still doubled there, the fix needs a different approach, and the spec's Edge check is the one that will show it.
- Browsers that don't know `::-ms-*` drop the whole selector list, so the rule is a no-op there. That is harmless, and it matches the spec's intent.
- The stylesheet test's regex scans for the first block whose selector names the pseudo-element. It is a reasonable guard, and the builder confirmed it fails when the selector is removed.
- The commit trailer names a different model from the builder's own note, which is not a finding here.
