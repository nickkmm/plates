VERDICT: PASS

## Summary
- The change adds one CSS rule in globals.css that hides Edge's `::-ms-reveal` and `::-ms-clear` on password inputs. It adds no element.
- The login toggle is untouched: same Spanish aria-labels, `aria-pressed`, `type="button"`, focus outline and tab stop. I read this in the diff and did not run the page.
- The new tests check that the form has one toggle and that the CSS rule exists. Together they cover the fix.
- The visitor outcome is one eye button in Edge, as the spec asks. No new flow, copy, state or layout, so there is no mobile risk.
- I did not drive the page. Seeing the second button needs typing in real Edge, and this change doesn't alter the layout. The builder also left the manual Edge check (criterion 6) to the human reviewer.

## Findings
None.

## Notes
- Before merging, the human reviewer should open /login in Edge, type a password, and confirm one eye shows, that it toggles, and that Tab reaches it.
- The Jinja `user_form.html` password fields keep Edge's native button. That is out of scope for this job.
