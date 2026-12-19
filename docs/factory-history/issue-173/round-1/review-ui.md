VERDICT: PASS

## Summary
- The portal access section, the forced `/account/password` page and the `/portal` placeholder match the app's tokens, type scale and spacing. The shared login brand frame and the staff panel's form and list patterns are reused, not restyled.
- Checked in the browser at 375 and 1280 px, light and dark (the show-once credentials box included). No page overflows horizontally at either width.
- The show-once "Copia la contraseña ahora" box is the one warning-tinted surface, is clearly separated from the form, and gives the copy buttons a clear place.
- No hard-coded colours, arbitrary values or new one-off CSS in the new components; the type classes follow the existing `text-sm`/`text-2xl` scale.
- Nothing blocking. Two non-blocking observations are under Notes.

## Findings
None.

## Notes
- Visual check: the screens were captured from a local `next dev` on port 5922 with the API stubbed in Playwright (the `agent-browser` CLI is not installed on this machine, so Playwright from the worktree's `frontend/node_modules` was used). The screenshots show the panel, the forced password page and `/portal` as the staff and portal user would see them; the Flask API was not running, so no live data was involved.
- Dark mode: the *Listo* button in the show-once box is a muted grey with light text. It reads, but it is the weakest control on that surface; a contrast check of the dark ink button token against its background would confirm it meets 4.5:1 before merge.
- The red slogan "Una buena señal para ti" on the forced password page sits on the striped ink band, as on the login. It matches the login, so it is accepted as is; it is the only text on the stripes and should stay clear of the form.
- The `/portal` placeholder is intentionally bare (heading and one sentence). That is fine for a placeholder; it should get the real landing when the portal API lands.
