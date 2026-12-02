DECISION: ACCEPT
RISK: medium
SURFACES: ui
RESCOPED: no

## Summary
- Accepted as written: the visual foundation of the new Next.js front end (tokens, light/dark theme, `lib/format.ts`, the first shared components, Storybook).
- The dependency #122 (Next.js scaffold) is merged, and the scaffold already has the placeholders this task fills: `src/styles/globals.css` with stock shadcn variables, an empty `src/lib/format.ts`, Storybook with the a11y addon.
- Front-end only: no backend, schema, API or screen changes, so nothing in production changes behaviour yet.
- Risk is medium because every later screen builds on these tokens and components.

## Scope
Build, inside `frontend/`:
- **Tokens** in `src/styles/globals.css` as CSS variables mapped into the Tailwind theme: the brand, ink, gray, surface and canvas colors listed in the issue, `brand-red`, semantic status tints (success, warning, danger, info) and the plate colors (`plate-particular` yellow, `plate-public` `#E4E4E0`, `plate-trailer` green with white text and a darker green border). The stock shadcn variables (`--primary`, `--background`, ...) are re-pointed at these tokens so shadcn primitives pick them up. System font stack, headings weight 600.
- **Dark mode**: a `.dark` class redefines only the themeable variables (surface, canvas, grays, inks, status tints); plate colors and dark text on yellow stay the same in both themes. Default follows the OS; the user's choice is remembered per browser with no flash on load (`next-themes` or equivalent), wired in the root providers. A theme toggle component, ready for the future top bar, with a Spanish accessible label.
- **Button**: pill shaped; variants default (`ink-700`, white text), primary (`brand-yellow`, `ink-900` text), ghost, destructive; sizes that keep a 44px touch target; loading and disabled states. **Input, Label, Textarea, Select** from shadcn, themed with the tokens.
- **Plate** (`<Plate number type>` in `src/components/`): color from one pure `plateStyle(type)` (PARTICULAR types yellow, PÚBLICO types `#E4E4E0`, REMOLQUE green/white, ORNAMENTAL yellow for now; an unknown type gets a neutral, readable fallback), monospace bold, the type shown as tooltip and included in the accessible name. Unit tests for all 7 types.
- **`src/lib/format.ts`**: COP currency (`$ 130.000`, no decimals), dates `dd/mm/yyyy` and date-times in `America/Bogota`, plate display; unit tests (including a UTC instant that falls on a different Bogotá day).
- **Logo**: copy `prototypes/assets/logo_ingse.png` to `frontend/public/`.
- **Storybook**: stories for every component and state, a toolbar theme switcher (light/dark), a `build-storybook` script, and no a11y addon violations in either theme.
- Meet the acceptance criteria in the issue: no hex color in `frontend/src` outside `globals.css`; lint, typecheck, tests and build pass; the PR lists any improvements made with their reasons.

Left out (as the issue says): data table, panels, form composites and any screen. The vector logo waits for the owner.

## Why
The issue is precise and owner-written, follows `docs/FRONTEND.md` ("Visual identity", "Dark mode", "Rules"), and its prerequisite is in place: `frontend/src/styles/globals.css` still carries the default shadcn palette, `frontend/src/lib/format.ts` is an empty placeholder, and `frontend/.storybook/main.ts` already loads `@storybook/addon-a11y`. It touches only `frontend/`, so it is a contained, reviewable single PR, though larger than average because it covers several components and their stories.

## Questions
