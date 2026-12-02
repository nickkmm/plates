# Feedback 1

From @nickkmm after the job escalated.

Owner feedback on PR #211: do NOT merge yet. The login works functionally through the full stack, but the owner rejects the visual design. Redesign the login screen and bring a new proposal; keep all behaviour, tests and routing as they are.

Owner's words (Spanish, verbatim): "listo si funciona pero NO se mergea tengo un feedback, la verdad el login no me gusto, el que habia de ejemplo que tiene lineas verticales atravezandole y el logo no tan grande me parecia mejor, aun asi me parece que le falta algo"

Reference: the prototype login in prototypes/index.html#/login (route in prototypes/staff1.js, styles in prototypes/styles.css: .auth, .auth .art, .slogan). The owner prefers it. Screenshots for comparison (open them):
- C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/proto-desktop.png
- C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/new-desktop.png
- C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/new-desktop-dark.png
- C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/proto-mobile.png
- C:/Users/nicol/AppData/Local/Temp/claude/a5affb4f0a59b397/35b5705b-020d-4961-9dd8-82144a7b28b1/scratchpad/new-mobile.png

Required changes (brand panel):
1. Bring back the prototype's striped background on the dark panel: repeating-linear-gradient(-45deg, transparent 0 22px, rgb(255 204 0 / .06) 22px 44px) over ink-800 (#0B0B0B base in dark mode), as a token/utility, not an inline magic value. It reads as road-signage / caution tape and is the brand identity the owner wants.
2. Logo smaller and top-left like the prototype (about 64px tall), not big and centred. Check the logo asset: at the current size a translucent grey band shows on the left edge of the shield in frontend/public/logo_ingse.png; make sure it renders clean (trim or use a clean export) or flag it if no clean source exists.
3. Panel layout like the prototype: flex column with space-between: logo at top, slogan "Una buena señal para ti" left-aligned in the middle (red, about 30-34px, not 48px), and the footer line "INGSE · Señalización vial · Palmira" in muted text at the bottom.

What the owner feels is missing (form side), add these:
4. Restore the help text under the button: "¿Olvidaste la contraseña? Pídele a un administrador que la cambie." (it was in the prototype and the old Flask page; the new page dropped it).
5. Button label "Entrar" instead of repeating "Iniciar sesión" (the heading already says it).
6. A short line under the heading to give it warmth and context, e.g. "Equipo INGSE" as a small eyebrow above the h1 or "Ingresa con tu usuario del sistema." under it. Keep it to one, subtle.
7. A show/hide password toggle (eye icon button inside the Contraseña field, aria-label "Mostrar contraseña"/"Ocultar contraseña", aria-pressed), keyboard accessible.
8. Dark mode: the panel and the form side are almost the same black, so the split disappears. The stripes help; also add a clear separation (e.g. a thin yellow/black hazard edge or a slightly lighter form surface) so the two halves read as distinct.

Mobile (390px):
9. The prototype's mobile is broken (the panel collapses to a thin strip), so don't copy it. Use a compact dark striped header (small logo + slogan at about 20-22px, footer line hidden) and put the form right below it, top-aligned with normal spacing. Today there is a big empty gap between the header and the form.

Process: the reviewer-ui and reviewer-ux lenses review against these points and against the prototype screenshots. Take new screenshots (desktop light/dark, 390px) of the result and attach their paths in build.md so the owner can compare before merging. Re-run the existing tests (Vitest, Storybook a11y, Python) since text like the button label is asserted.
