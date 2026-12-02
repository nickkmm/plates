VERDICT: PASS

## Summary
- The `/login` screen matches the INGSE look: dark `ink-800` brand panel with the logo and the `brand-red` slogan, light `canvas` form side, yellow primary button with `ink-900` text, as `docs/FRONTEND.md` asks.
- Desktop (1280 wide) puts the panel beside the form and phone (390 wide) stacks them. Nothing overflows: scroll width equals viewport width at both sizes.
- Field labels, inputs (10px radius, 44px tall), and button use the shared `ui/` components and theme tokens. No hard-coded colours or inline styles in the diff.
- Validation messages render in `danger` below each field at both widths and read clearly.
- Loading and error screens were not viewed (they only show during suspense or a failed load). No visual blocker found.

## Findings
None.

## Notes
- Screens were checked on the Next dev server without Flask running, so the session probe returned a 404 in the console. The sign-in banner for a rejected login was not captured because it needs the API; the banner is a `danger-tint` box with `role="alert"`, the same pattern as the form errors.
- `brand-red` (#E53935) on `ink-800` is about 3.9:1. That passes WCAG AA for the large bold slogan, but not for body-size text, so keep the slogan at the current size.
- The focused field shows a 50% yellow ring on white, which is faint on its own. The border darkens to `ink-900` on focus, so the focus state is still visible.
- `agent-browser` is not installed on this machine, so the screenshots were taken with Playwright from the job's own `frontend/node_modules`, against `next dev` on port 5432. The server was stopped afterwards.
