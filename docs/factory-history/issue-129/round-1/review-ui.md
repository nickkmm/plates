VERDICT: CHANGES

## Summary
- Checked the shell on the Next dev server with the session stubbed (admin and no-permission), at 1280 and 375 px, in light and dark: sidebar, active state, icon rail, drawer, palette and the not-found state.
- Layout, spacing, type and the top bar match the design plan and the app's tokens. No page overflow at 375 px, and no new hard-coded colours, gradients, uppercase labels or arrows in the diff.
- One visible inconsistency: the shell's single action on the status pages is the dark default button, not the yellow primary button the login uses. Fix before merge.
- axe reports no violations on the signed-in pages in light and dark at both widths. The drawer and palette were not scanned by axe in this pass.

## Findings
1. `frontend/src/features/shell/components/not-found-state.tsx:12` "Volver al inicio" uses the default button (`ink-700`, white text, dark grey in dark mode). Use `variant="primary"` so it is the solid `brand-yellow` button with `ink-900` text, as the login's submit (`features/auth/components/login-form.tsx:103`) and the profile's rule require. The status page's one action should be the primary one.
2. `frontend/src/features/shell/components/app-shell.tsx:74` "Reintentar" (no permission state, session error) uses the default variant too. Use `variant="primary"`, the same as the login's error retry (`app/(auth)/login/error.tsx:15`).
3. `frontend/src/app/(app)/error.tsx:17` "Reintentar" uses the default variant. Use `variant="primary"`, so the shell's error page and the login's error page match.
4. `frontend/src/features/shell/components/status-message.stories.tsx:13` shows the status action with the default variant. Update it with finding 1 so the Storybook matches the page.

## Notes
- The user menu trigger on the phone is 42 px wide by 44 px tall (`features/shell/components/user-menu.tsx:29`, only the icon shows below `sm`). Height meets the 44 px target; a 44 px minimum width would be tidier. Not blocking.
- The "Cache disabled" badge at the bottom left is the Next dev overlay, not part of the change.
- In this dev run `/` lands on `/ingest`, which is a legacy Flask URL, so it shows "Página no encontrada" here. That is expected for the dev server and is covered by the e2e redirect tests.
- The sidebar's group headings are muted sentence case (no tracked caps), the active entry has a `bg-muted` fill and a yellow edge, and the rail keeps labels as tooltips. All match the design plan.
- I audited against the `ux-audit` skill's visual rules and `.ux-profile.md` by hand; I did not run the skill itself in this pass.
- Another `next dev` server (port 5441, same worktree) held the `.next` lock when I started, so I ran my own server on 5442. I stopped only my server; I did not touch the other one.
- The browser was Playwright's bundled Chromium, driven through `agent-browser` with session `034-build-the-app-shell-ui`, which is closed.
