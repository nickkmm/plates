VERDICT: PASS

## Summary
- Job 037 (issue #229) adds one CSS rule that hides Edge's built-in `::-ms-reveal` and `::-ms-clear` buttons in password fields, so the login screen shows only the app's own eye toggle.
- The rule sits inside the `@layer base` block of `frontend/src/styles/globals.css`, next to the existing element rules. No colours, type, spacing or copy change.
- The login toggle in `login-form.tsx` is untouched, and a new test checks that exactly one toggle is drawn after typing.
- The visible effect appears only in Edge after typing a password, which headless Chromium cannot reproduce, so the browser check is left to a human in Edge.
- No layout or token issue found in the diff; the design checks that apply are satisfied.

## Findings
None.

## Notes
- Browser check: `agent-browser` is not installed on this machine, so I did not take desktop or 375 px screenshots. The change removes only browser-drawn chrome, so a headless screenshot would look the same before and after. Build.md records the same gap and asks a human to confirm in Edge: type a password, check one eye shows, that it toggles, and that Tab reaches it.
- The rule is app-wide, as the spec asks. Other `type="password"` fields in `frontend/src` (if any) will also lose Edge's native reveal and clear buttons; that is the intended effect.
- Design checks against `.ux-profile.md`: the toggle is the only reveal control, keeps its focus outline and `type="button"`, and labels are unchanged, so keyboard, labels and viewport concerns hold. The 21st.dev references in spec.md match the one-eye end state.
- The `docs/FRONTEND.md` bullet is in English prose, as the other bullets in that section are; the Spanish labels it mentions are quoted from the UI.
