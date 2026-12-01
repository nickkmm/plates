STATUS: READY

# Build: Design tokens, dark mode, format helpers, Plate and Button

## Summary
- `globals.css` now holds the INGSE tokens (brand, inks, grays, surfaces, status colors with tints, plate colors), mapped into the Tailwind theme. Every shadcn variable points at a token.
- Added a light/dark theme with `next-themes` (follows the OS, choice stored under `theme`, no flash), plus `ThemeToggle`, which no page mounts yet.
- Added `Button`, `Input`, `Label`, `Textarea`, `Select`, `plateStyle` and `<Plate>`, and filled `lib/format.ts`, each with unit tests.
- Storybook has a toolbar theme switcher, compiles Tailwind and has a `build-storybook` script. `storybook:a11y` runs axe on every story in light and dark: 0 violations.
- Round 1: first build. Draft PR #205.

## Changes
- `frontend/src/styles/globals.css`: holds the tokens in `:root`, each mapped through `@theme inline` (`--color-<name>`).
  - Added a `brand-yellow-foreground` token for the dark text on yellow, which never changes.
  - The shadcn variables (including chart and sidebar) now use `var(...)`.
  - The `.dark` block redefines only `ink-900`, `ink-700`, the grays, `surface`, `canvas`, the status colors and tints, and `--destructive`. It never touches `--brand-yellow` or any `--plate-` variable.
  - `h1` to `h6` get `font-semibold`.
- `frontend/src/app/providers.tsx`: wraps the app in `ThemeProvider attribute="class" defaultTheme="system" enableSystem`.
- `frontend/src/app/layout.tsx`: adds `suppressHydrationWarning` on `<html>`.
- `frontend/src/components/theme-toggle.tsx`: a ghost icon `Button` with the Spanish labels "Cambiar a tema oscuro" / "Cambiar a tema claro" and lucide icons. It shows a stable placeholder until mounted (`useSyncExternalStore`).
- `frontend/src/components/ui/button.tsx` (shadcn CLI, restyled with cva):
  - `rounded-full`, with the variants default, primary, ghost and destructive, and the sizes sm, default, lg and icon.
  - `sm` is drawn 32px tall, with an `after:` pseudo-element that keeps a 44px hit area. default and icon are 44px; lg is 48px.
  - `loading` shows a spinner and sets `disabled` and `aria-busy`.
  - The disabled look uses `muted`. The focus outline comes from `--ring`. `asChild` is kept.
- `frontend/src/components/ui/{input,label,textarea,select}.tsx` (shadcn CLI):
  - The `dark:` input classes are replaced with `bg-card` and `disabled:bg-muted`.
  - The invalid state uses `danger`.
  - The focus border uses `foreground` and the ring uses `--ring`.
- `frontend/src/components/plate-style.ts`: the pure function `plateStyle(type)`. It returns one stable object per kind, with `kind`, `background`, `text` and `border`.
- `frontend/src/components/plate.tsx`: renders the number through `formatPlate`, in a monospace bold rounded box colored only by `plateStyle`. The type is the `title` and is repeated in `sr-only` text.
- `frontend/src/lib/format.ts`: `formatCurrency`, `formatDate`, `formatDateTime` (built from `Intl.DateTimeFormat` `formatToParts` in America/Bogota) and `formatPlate`. A date-only string is read as midnight at -05:00.
- `frontend/public/logo_ingse.png`: a copy of the prototype logo.
- `frontend/.storybook/main.ts`: adds `@storybook/addon-themes`, plus `@tailwindcss/vite` in `viteFinal`. Without it the stories rendered unstyled.
- `frontend/.storybook/preview.ts`: `withThemeByClassName` (light/dark) and `parameters.a11y.test = "error"`.
- Stories:
  - `button`: every variant, every size, loading and disabled, each also on its own.
  - `input`: default, disabled, invalid, and with `Label`.
  - `textarea` and `select`.
  - `plate`: all 7 types, an unknown type, and all of them together.
  - `theme-toggle`, wrapped in a `ThemeProvider` decorator.
- `frontend/playwright.storybook.config.ts` and `frontend/e2e-storybook/stories.spec.ts`:
  - The config serves `storybook-static` with `vite preview` on port 6007.
  - The spec reads `index.json` and runs `AxeBuilder` on every story's `iframe.html` with `globals=theme:<t>` and the matching `colorScheme`. It asserts the `dark` class and fails on any violation.
- `frontend/package.json` and `package-lock.json`:
  - Scripts: `build-storybook` and `storybook:a11y`.
  - Dependency: `next-themes`.
  - Dev dependencies: `@storybook/addon-themes` and `@tailwindcss/vite` (4.3.5, pinned like `@tailwindcss/turbopack`).
- `frontend/test/`:
  - Added `plate-style.test.ts`, `plate.test.tsx`, `format.test.ts` and `button.test.tsx`.
  - `setup.ts` now stubs `window.matchMedia` for jsdom, which `next-themes` needs.
- `docs/FRONTEND.md`:
  - "Visual identity": fixed the tokens path and added a table of the added tokens and the decisions.
  - "Dark mode": names `next-themes` and `ThemeToggle`, and says what changes in dark.
  - "Rules" 9: names `plateStyle`, its matching order, ORNAMENTAL and the unknown fallback.
- `frontend/README.md` "Storybook": documents `build-storybook`, the theme switcher and `storybook:a11y`.
- `storybook-static/` was already ignored by the root `.gitignore`, so it needed no change.

## Acceptance criteria
1. [x] `npm ci && lint && typecheck && test -- --run && gen:api:check && build` all exit 0: ran in `frontend/` and got exit 0. Vitest: 6 files, 25 tests passed. `schema.d.ts matches openapi.json`. `next build` compiled `/`.
2. [x] `npx vitest run test/plate-style.test.ts` passes. The file has an `it.each` row for each of the 7 types.
3. [x] `test/format.test.ts` passes, including `formatCurrency(130000) === "$ 130.000"` (with the non-breaking space) and `formatDate("2026-03-01T03:00:00Z") === "28/02/2026"`. It also passes with `TZ=UTC` and `TZ=Asia/Tokyo`: Vitest started at 12:19 under Tokyo, so the time zone was really applied. Git Bash drops `TZ=Asia/Tokyo` set inline, so the env was passed through node `spawnSync`.
4. [x] `rg -n "#[0-9A-Fa-f]{6}" frontend/src --glob "!**/globals.css"` prints nothing.
5. [x] `globals.css` defines every token (`--brand-yellow: #FFCC00`, ... `--plate-trailer-border: #0F4D24`, `--plate-ink`) and maps each one (`--color-brand-yellow`, ...). The `.dark` block sets neither `--brand-yellow` nor any `--plate-` variable.
6. [x] `npm run build-storybook` exits 0. `index.json` lists 28 stories: ui-button (8), ui-input (4, including with-label), ui-textarea (3), ui-select (3), components-plate (9) and components-themetoggle (1). `git status` does not show `storybook-static/`.
7. [x] `npx playwright install chromium && npm run build-storybook && npm run storybook:a11y` gives 57 passed: 28 stories × light and dark, plus the index check. A temporary `Tmp/Unlabeled` story with a bare `<Input />` made it fail with axe `label` ("Form elements must have labels"). The story was then removed and the scan rerun: 57 passed.
8. [x] Screenshots of the built Storybook:
   - Button variants in light: a dark pill with white text, a yellow pill with dark text, a ghost with a border, and a red pill with white text.
   - Button variants in dark: the canvas turns near-black and default becomes a lifted dark gray pill. Primary stays yellow with dark text, and destructive stays deep red.
   - All plates are identical in light and dark (yellow, gray white, green with white text). Only the unknown type changes, to a dark muted style.
   - Loading shows a spinner and the disabled look. Disabled shows muted pills.
9. [x] With `npm run dev -- --port 5390` and Playwright `colorScheme: "dark"`, at commit and body attach: `<html class="h-full antialiased dark">` and body `rgb(18, 18, 18)`, so the page is dark on first paint.
   - With the OS dark and `localStorage.theme = "light"`, the class is `light` with body `rgb(249, 249, 249)` at first paint, so a stored choice survives a reload with no flash.
   - In the ThemeToggle story, clicking "Cambiar a tema oscuro" set `localStorage.theme = "dark"`. After a reload the button reads "Cambiar a tema claro".
   - `PORT=5390 npm run e2e`: 1 passed.
10. [x] `git diff --no-index --stat prototypes/assets/logo_ingse.png frontend/public/logo_ingse.png` prints nothing (exit 0).
11. [x] `docs/FRONTEND.md` names `frontend/src/styles/globals.css` and no longer `src/app/globals.css` (`grep` finds nothing). It also names `plateStyle`, `next-themes` and the added tokens. `frontend/README.md` documents `build-storybook` and `storybook:a11y`.
12. [x] The body of PR #205 has "Improvements over the issue, with reasons" and "Doc changes, with reasons".

## Validation
- `npm ci` in `frontend/`: passed.
- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm run test -- --run`: passed (25 tests).
- `npm run gen:api:check`: passed.
- `npm run build`: passed.
- `npx vitest run test/format.test.ts` with `TZ=UTC` and with `TZ=Asia/Tokyo`: passed.
- `npm run build-storybook`: passed.
- `npm run storybook:a11y`: passed (57).
- Negative check: a temporary unlabeled input story made the scan fail, as it should.
- `PORT=5390 npm run e2e`: passed.
- `bash <main>/factory/checks.sh` from the worktree: passed, 713 passed and 1223 skipped. The skips are the database tests: no Postgres credentials were in the shell, and this change is front end only.
- The dev server (5390) and the preview server (6007) were stopped by PID.

## Log
### Round 1
- Setup:
  - Created the worktree `.venv` and ran `npm ci`.
  - Installed `next-themes`, `@storybook/addon-themes` and `@tailwindcss/vite`.
  - Added Button, Input, Label, Textarea and Select with the shadcn CLI.
- Built everything in the spec. Choices made along the way:
  - The dark text on yellow is a separate fixed token, `brand-yellow-foreground`, because `ink-900` turns light in dark.
  - In dark, `--destructive` keeps a deep red while `danger` turns light, so the white button text stays at AA.
  - `ink-700` lifts in dark to keep the default button visible.
- Problem: the first Storybook build rendered without Tailwind, so the a11y scan passed on unstyled markup. Fix: added `@tailwindcss/vite` in `viteFinal` and checked by screenshot that the stories are styled. The rerun scan still passes in both themes.
- Problem: the ThemeToggle story did not match `#storybook-root > *`, because next-themes injects a `<script>` there. Fix: the scan now waits for `#storybook-root > :not(script)` and emulates the matching OS color scheme.
- No gate failures or reviews yet.
