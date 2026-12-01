# Design tokens, dark mode, format helpers, Plate and Button

> Issue #124: Add the design tokens, dark mode, formatting helpers, Plate and Button

## Summary
- Replace the stock shadcn palette in `frontend/src/styles/globals.css` with the INGSE tokens (brand, inks, grays, surfaces, status tints, plate colors) and re-point the shadcn variables at them.
- Add a light/dark theme that follows the OS and remembers the user's choice per browser without a flash (`next-themes`), plus a `ThemeToggle` component for the future top bar.
- Fill `src/lib/format.ts` (COP, Bogota dates, plate display) and add the first shared components: `Button`, `Input`, `Label`, `Textarea`, `Select` and `<Plate>` with a pure `plateStyle(type)`.
- Every component gets Storybook stories in light and dark, with a toolbar theme switcher, a `build-storybook` script and an axe scan that must find no violations.
- Front end only: no screen, backend, API or schema change.

## Context
- The Next.js scaffold from #122 is in `frontend/` (its own npm project; commands in `frontend/README.md`; the `frontend` job in `.github/workflows/test.yml` runs lint, typecheck, `test -- --run`, `gen:api:check` and build). `factory/checks.sh` does not run the front-end checks, so the builder runs them by hand.
- `frontend/src/styles/globals.css`: Tailwind v4 (`@import "tailwindcss"`, `@theme inline`, `@custom-variant dark (&:is(.dark *))`) with the stock shadcn neutral oklch palette in `:root` and `.dark`. The font stack is already the system stack; `--font-mono` is `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`. Imported by `src/app/layout.tsx` and `.storybook/preview.ts`.
- `frontend/components.json`: shadcn style `radix-nova`, css `src/styles/globals.css`, aliases `@/components/ui` and `@/lib/utils` (`cn`). `src/components/ui/` is empty (`.gitkeep`); `radix-ui`, `class-variance-authority` and `lucide-react` are installed. Add primitives with the shadcn CLI (`npx shadcn add ...`) so they follow the configured style.
- `frontend/src/app/providers.tsx` holds the app-wide providers (QueryClient, nuqs, sonner `Toaster`); `src/app/layout.tsx` renders `<html lang="es">`.
- `frontend/src/lib/format.ts` is an empty placeholder (`export {}`).
- Storybook 10: `frontend/.storybook/main.ts` (stories `../src/**/*.stories.@(ts|tsx)`, addon `@storybook/addon-a11y`, framework `@storybook/nextjs-vite`) and `preview.ts` (empty). `package.json` has `storybook` but no `build-storybook` script; `storybook-static/**` is already in the ESLint ignores.
- Tests: Vitest + Testing Library on jsdom, `include: ["test/**/*.test.{ts,tsx}"]` (`frontend/vitest.config.mts`), so tests live in `frontend/test/`. Accessibility scans already use `@axe-core/playwright` in `frontend/e2e/smoke.spec.ts` with `frontend/playwright.config.ts`.
- Layers (`frontend/eslint.config.mjs`, `eslint-plugin-boundaries`): `app -> features -> components -> components/ui`, all may import `lib`. `components/ui` carries no business knowledge and no Spanish copy (docs/FRONTEND.md, "Rules" 2).
- Source values: `prototypes/styles.css` (lines 2-9 tokens, 46-50 buttons, 73-75 `.plate` / `.plate.white` / `.plate.trailer`, lines 65 and 77 status tints: green `#1A8F55`/`#E7F6EE`, amber `#B45309`/`#FFF4E0`, red `#C62828`/`#FDECEC`, blue `#3957FF`/`#EEF1FF`); logo `prototypes/assets/logo_ingse.png`.
- The 7 stored plate types (`plate_type` values, `PLATE_TYPES` in `app/shared/normalize.py`): `MOTO PARTICULAR`, `CARRO PARTICULAR`, `CARRO PÚBLICO`, `MOTO CARRO PARTICULAR`, `MOTO CARRO PÚBLICO`, `REMOLQUE`, `ORNAMENTAL`.
- Docs: `docs/FRONTEND.md` ("Folder structure", "Rules" 2/5/9, "Visual identity", "Dark mode") and `frontend/README.md` ("Storybook"). `docs/FRONTEND.md` currently says the tokens live in `frontend/src/app/globals.css`, which is the wrong path.

## Requirements
1. **Tokens.** In `frontend/src/styles/globals.css` define CSS variables and map each into the Tailwind theme (`@theme inline`, `--color-<name>`) so utilities like `bg-brand-yellow`, `text-ink-900` and `bg-plate-trailer` work:
   - `brand-yellow #FFCC00`, `brand-red #E53935`, `ink-900 #141414`, `ink-800 #1E1E1E`, `ink-700 #222222`, `ink-600 #353535`, `gray-600 #54595F`, `gray-500 #7A7A7A`, `gray-200 #E5E5E5`, `surface #FFFFFF`, `canvas #F9F9F9`.
   - Status tints for `success`, `warning`, `danger` and `info`, each with a strong color and a tint background (for example `--success` and `--success-tint`), light values from `prototypes/styles.css`.
   - Plate colors: `plate-particular` (the brand yellow), `plate-public #E4E4E0`, `plate-trailer #1E7A3C` with a white foreground and a `#0F4D24` border, and the dark ink text/border used on yellow and public plates.
   - The stock shadcn variables (`--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--muted-foreground`, `--accent`, `--destructive`, `--border`, `--input`, `--ring` and the sidebar ones) point at these tokens (`var(...)`) instead of their own oklch values: `--background` is `canvas`, cards and popovers `surface`, `--primary` brand-yellow with `ink-900` foreground, `--destructive` the `danger` color, the focus `--ring` brand-yellow (as in the prototypes).
   - `h1` to `h6` get font weight 600 in `@layer base`; the system font stack stays.
   - No hex color anywhere under `frontend/src` except `globals.css`.
2. **Dark mode.** A `.dark` block redefines only the themeable variables: `surface`, `canvas`, the grays, the text inks used as foreground, the status tints and the shadcn variables derived from them. It does not redefine `brand-yellow`, the plate tokens or the dark text used on yellow. Every text/background pair the components use meets WCAG AA (4.5:1 for normal text) in both themes.
3. **Theme switching.** Add `next-themes` as a dependency. Wrap the app in its `ThemeProvider` inside `src/app/providers.tsx` with `attribute="class"`, `defaultTheme="system"` and `enableSystem`; add `suppressHydrationWarning` to `<html>` in `layout.tsx`.
4. **ThemeToggle.** `src/components/theme-toggle.tsx` (a shared composite, not in `ui/`, because it carries Spanish copy): a `Button`-based control that switches between light and dark, with a Spanish accessible name that says what it does (for example "Cambiar a tema oscuro" / "Cambiar a tema claro"), lucide icons, and no hydration mismatch (a stable placeholder until mounted). It is not placed on any page yet.
5. **Button** (`src/components/ui/button.tsx`, from shadcn, restyled with cva): `rounded-full`; variants `default` (`ink-700` fill, white text, darker on hover), `primary` (brand-yellow fill, `ink-900` text), `ghost` (transparent, border and text from tokens) and `destructive` (`danger` fill, white text); sizes `sm`, `default`, `lg` and `icon`, where `default`, `lg` and `icon` are at least 44px tall (`icon` 44x44) and `sm` keeps a 44px hit area (for example an invisible pseudo-element) even if drawn smaller; a `loading` prop that shows a spinner, sets `disabled` and `aria-busy="true"` and keeps the label; a disabled look from tokens; a visible focus ring from `--ring`. Keeps `asChild` as shadcn ships it. In dark mode the `default` variant stays distinguishable from the background (adjusted through variables, not per-theme classes).
6. **Input, Label, Textarea, Select** added with the shadcn CLI into `src/components/ui/`, styled only through the re-pointed variables and tokens (the invalid state via `aria-invalid` uses `danger`), with no Spanish copy inside them.
7. **plateStyle.** A pure function `plateStyle(type: string)` in `src/components/plate-style.ts` that returns a stable result: a `kind` (`"particular" | "public" | "trailer" | "unknown"`) and the token class names (background, text, border). Matching is on the uppercased, accent-stripped type, checked in this order: contains `REMOLQUE` -> trailer (green, white text, dark green border); contains `PUBLICO` -> public (`plate-public`, dark ink text); contains `PARTICULAR` or `ORNAMENTAL` -> particular (yellow, dark ink text); anything else, empty included -> unknown, a neutral style from themeable tokens that stays readable in both themes.
8. **Plate** (`src/components/plate.tsx`): `<Plate number type />` renders the number through `formatPlate` from `lib/format.ts`, monospace bold, with a small rounded border like `.plate` in the prototypes, and colors only from `plateStyle(type)`. The type is the tooltip (`title` attribute) and part of the accessible name (for example visually hidden text, so a screen reader reads "ABC123, CARRO PARTICULAR"). Colors are identical in light and dark.
9. **format.ts** (`src/lib/format.ts`, replacing the placeholder):
   - `formatCurrency(value: number)`: COP with no decimals (rounded to the peso), `.` as thousands separator, `$` then a non-breaking space: `130000 -> "$\u00a0130.000"`, `0 -> "$\u00a00"`, `-5000 -> "-$\u00a05.000"`.
   - `formatDate(value: Date | string)` -> `dd/mm/yyyy` in `America/Bogota`; a date-only string `YYYY-MM-DD` is that calendar day, never shifted by the time zone.
   - `formatDateTime(value: Date | string)` -> `dd/mm/yyyy HH:mm` (24 h) in `America/Bogota`.
   - `formatPlate(number: string)` -> trimmed, uppercased, inner whitespace collapsed to one space; no separator inserted.
   - Results do not depend on the machine's time zone or locale.
10. **Logo.** Copy `prototypes/assets/logo_ingse.png` to `frontend/public/logo_ingse.png` (byte-identical). Not used on any page yet.
11. **Storybook.**
    - Add the `build-storybook` script (`storybook build`) and ignore `storybook-static/` in git (`frontend/.gitignore` or the root `.gitignore`, whichever already ignores `frontend` build output).
    - A toolbar theme switcher (light/dark) that toggles the `dark` class, for example `@storybook/addon-themes` with `withThemeByClassName` in `.storybook/preview.ts(x)`, with the story background following `bg-background`.
    - Stories (`*.stories.tsx` next to each component) for `Button` (every variant, every size, loading, disabled), `Input` (default, disabled, invalid, with `Label`), `Textarea`, `Select`, `Plate` (all 7 types and an unknown type) and `ThemeToggle`. A token overview story is welcome but must not contain hex literals. Every form control in a story has an accessible name.
    - Set `parameters.a11y.test = "error"` globally in the preview.
    - An automated axe scan of every story in both themes behind an npm script `storybook:a11y`: for example a `playwright.storybook.config.ts` whose web server serves `storybook-static` (`vite preview --outDir storybook-static`) and a spec that reads `storybook-static/index.json` and runs `AxeBuilder` on each story's `iframe.html` in light and in dark. It fails on any violation. It stays outside the default `npm run e2e` run, which must keep passing without a Storybook build.
12. **Tests** in `frontend/test/`:
    - `plate-style.test.ts`: one case per stored type (all 7) asserting its kind, plus lowercase and unaccented input (`"carro publico"` -> public) and an unknown type -> unknown.
    - `plate.test.tsx`: the accessible name contains the number and the type, `title` is the type, the number goes through `formatPlate`.
    - `format.test.ts`: the currency cases above (including rounding and a negative); `formatDate("2026-03-01T03:00:00Z")` is `"28/02/2026"` (a UTC instant on the previous Bogota day); a date-only string; `formatDateTime("2026-03-01T03:00:00Z")` is `"28/02/2026 22:00"`; `formatPlate` trimming and uppercasing.
    - `button.test.tsx`: `loading` makes the button disabled and `aria-busy` while keeping its label.
13. **Docs.**
    - `docs/FRONTEND.md` "Visual identity": fix the tokens path to `frontend/src/styles/globals.css`; list the added tokens (`brand-red`, `canvas #F9F9F9`, the status tints, the plate tokens) and the decisions made here (destructive uses `danger`, not `brand-red`; muted text is `gray-600`; ORNAMENTAL is yellow for now; the unknown-type fallback). "Dark mode": name `next-themes` and `ThemeToggle` in `src/components/`. "Rules" 9: name `plateStyle` and the ORNAMENTAL and unknown-type rules.
    - `frontend/README.md` "Storybook": `npm run build-storybook`, the theme switcher, and how to run `npm run storybook:a11y`.

## Acceptance criteria
1. `cd frontend && npm ci && npm run lint && npm run typecheck && npm run test -- --run && npm run gen:api:check && npm run build` all exit 0.
2. `cd frontend && npx vitest run test/plate-style.test.ts` passes, and the file has a case for each of `MOTO PARTICULAR`, `CARRO PARTICULAR`, `CARRO PÚBLICO`, `MOTO CARRO PARTICULAR`, `MOTO CARRO PÚBLICO`, `REMOLQUE` and `ORNAMENTAL` (read the file).
3. `cd frontend && npx vitest run test/format.test.ts` passes, including `formatCurrency(130000) === "$\u00a0130.000"` and `formatDate("2026-03-01T03:00:00Z") === "28/02/2026"`, and it also passes with `TZ=UTC` and with `TZ=Asia/Tokyo` set in the environment.
4. `rg -n "#[0-9A-Fa-f]{6}" frontend/src --glob "!**/globals.css"` prints nothing.
5. `frontend/src/styles/globals.css` defines every token from Requirement 1 (for example `--brand-yellow: #FFCC00`) and maps it in `@theme inline` (for example `--color-brand-yellow`); the `.dark` block sets neither `--brand-yellow` nor any `--plate-` variable.
6. `cd frontend && npm run build-storybook` exits 0 and writes `storybook-static/index.json` listing stories for Button, Input (with Label), Textarea, Select, Plate and ThemeToggle; `git status` does not show `storybook-static/`.
7. `cd frontend && npx playwright install chromium && npm run build-storybook && npm run storybook:a11y` exits 0 after scanning every story in light and in dark; temporarily adding a story with an unlabeled input makes it fail.
8. In `npm run storybook`, the toolbar switches light/dark; in dark, surfaces and text change while every `Plate` story and the `primary` button keep their colors. The Button stories show default (dark pill, white text), primary (yellow, dark text), ghost, destructive, loading (spinner, disabled) and disabled.
9. With `npm run dev` and the OS in dark mode, the placeholder page renders dark on first paint. After picking a theme with `ThemeToggle` (in its story or a temporary local mount, not committed) the choice is stored in `localStorage` under `theme` and survives a reload with no flash. `npm run e2e` still passes.
10. `frontend/public/logo_ingse.png` exists and `git diff --no-index --stat prototypes/assets/logo_ingse.png frontend/public/logo_ingse.png` reports no difference.
11. `docs/FRONTEND.md` names `src/styles/globals.css` (and no longer `src/app/globals.css`), `plateStyle`, `next-themes` and the added tokens; `frontend/README.md` documents `build-storybook` and `storybook:a11y`.
12. The PR description lists the improvements made over the issue and the doc changes, each with its reason, or says there were none.

## Out of scope
- Any screen or route, the app shell, top bar or sidebar: the toggle and the logo are not mounted anywhere, and `page.tsx` only picks up the new colors.
- Data table, panels (Sheet, Dialog), form composites (MoneyInput, PlateInput, DateRangePicker, ...), badges, alerts, Tooltip and Popover primitives, and restyling sonner toasts.
- The vector logo (pending from the owner) and the login screen.
- Changes to the Flask app, Jinja templates, `openapi.json` or the generated client in `src/lib/api/`.
- Adding the Storybook build or the a11y scan to CI or to `factory/checks.sh` (a protected path).
- A web font, a `zustand` store, or any context besides the theme provider.
- Editing `prototypes/`.

## Assumptions
- `muted-foreground` maps to `gray-600`, not `gray-500`: `#7A7A7A` on white is about 4.3:1 and would fail the required axe scan; `gray-500` stays as a token for non-text use.
- The destructive button uses `danger` (the prototype red `#C62828`), not `brand-red #E53935`: white on `#E53935` is about 4:1, below AA. `brand-red` stays as a token for the login slogan.
- `--background` is `canvas` and cards are `surface`, as in the prototypes (light gray content area, white cards).
- Plate type matching is case- and accent-insensitive, so `CARRO PUBLICO` typed without the accent still gets the public color; the order REMOLQUE, PÚBLICO, PARTICULAR/ORNAMENTAL means no type matches two rules.
- An unknown plate type gets a neutral themeable style (kind `unknown`) instead of a plate color, so it never passes for a real plate class; intake asked for a readable fallback.
- The tooltip is the native `title` attribute rather than a Radix Tooltip: Tooltip is not in this task's component list and the accessible name already carries the type.
- `formatPlate` only normalizes case and whitespace and inserts no separator: plate numbers are stored as typed and no display format is defined anywhere in the repo.
- Currency uses a non-breaking space after `$` so an amount never wraps; it reads as `$ 130.000`.
- Date-times are `dd/mm/yyyy HH:mm` in 24 h: the issue fixes only the date part, and 24 h avoids the "a. m."/"p. m." variants that differ between runtimes.
- `Plate`, `plateStyle` and `ThemeToggle` live in `src/components/` (shared composites), not `components/ui`, because they carry plate-type knowledge or Spanish copy, which `components/ui` must not.
- The Storybook a11y scan is a local npm script, not a CI step, to keep this PR within the issue; adding it to CI can be listed as a follow-up in the PR description.
