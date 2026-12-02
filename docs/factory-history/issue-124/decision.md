ESCALATE

## Summary
- Round 1 adds the INGSE design tokens and a light/dark theme (next-themes) to `frontend/`. It also adds `lib/format.ts`, Button, Input, Label, Textarea, Select, `plateStyle` and `<Plate>`, a ThemeToggle that no page uses yet, and Storybook stories in both themes with an axe scan.
- The gate passed: `GATE: PASS` at d50be8e. The code, UI and UX reviews all say `VERDICT: PASS`, and none of their Notes describes a real defect.
- Every acceptance criterion in the spec is met. I re-checked three of them myself: the hex rule, the dark-block rule and the 7 plate types.
- The change only touches the front end. It has no migration, no env var, no Docker or CI change and no auth change. The docs are updated.
- I'm escalating because the change adds dependencies: `next-themes`, plus the dev dependencies `@storybook/addon-themes` and `@tailwindcss/vite`. A person always merges in this project anyway.

## Why
The change does what the spec and intake ask and stays inside their scope. The build evidence is detailed and believable, and it includes a negative a11y test. Two of my checks reproduce the build's results, and I read the 7-type test myself. The only escalation trigger in the rules is the new dependencies, and the issue asked for one of them by name ("`next-themes` or equivalent"). None of the project's "don't merge yet" conditions applies.

## Acceptance criteria
1. lint, typecheck, test, gen:api:check and build exit 0: met. build.md shows 25 Vitest tests passing and `next build` compiling.
2. `plate-style.test.ts` covers all 7 types: met. I read the file: its `it.each` lists all 7 stored types, and there are extra cases for case and accents and for an unknown type.
3. `format.test.ts` passes under UTC and Asia/Tokyo: met, per build.md, which shows the time zone really applied.
4. No hex color outside `globals.css`: met. I ran the `rg` command myself and it printed nothing.
5. Tokens are defined and mapped, and `.dark` leaves `--brand-yellow` and `--plate-*` alone: met. I extracted the `.dark` block myself and neither appears in it.
6. `build-storybook` lists stories for every component, and `storybook-static/` is ignored: met, per build.md (28 stories).
7. `storybook:a11y` scans every story in both themes, and an unlabeled input makes it fail: met, per build.md (57 passed, and the temporary bad story failed).
8. The toolbar switches theme, and plates and the primary button keep their colors: met, per build.md's screenshot notes. The UI reviewer could not render the stories in the dev server.
9. Dark on first paint, the choice stored under `localStorage.theme` and no flash: met, per build.md. `npm run e2e` passes.
10. The logo is byte-identical to the prototype copy: met, per build.md.
11. The docs are updated (`docs/FRONTEND.md`, `frontend/README.md`): met. They appear in the diff and the paths are fixed.
12. The PR body lists the improvements and the doc changes with their reasons: met. I read PR #205's body.

## For the human
Recommendation: merge

- **Decision needed: accept the new npm dependencies.** `next-themes` (^0.4.6) is a runtime dependency. `@storybook/addon-themes` (^10.6.9) and `@tailwindcss/vite` (4.3.5, pinned like `@tailwindcss/turbopack`) are dev dependencies. Look at `frontend/package.json` and `frontend/package-lock.json`.
- **No other risk area is touched.** There is no migration, `init.sql`, env var, `docker-compose.yml`, `web.Dockerfile` or CI change. Login, roles, the public declaration form, prices and cuadre are untouched. The Flask app does not change, so merging only changes the colors of the Next.js placeholder page.
- **Design calls written down as spec Assumptions** (visual and accessibility choices, not business ones), all in `docs/FRONTEND.md`:
  - muted text uses `gray-600`;
  - destructive buttons use `danger` (#C62828), not `brand-red`;
  - ORNAMENTAL plates are yellow for now;
  - an unknown plate type gets a neutral fallback style.
- **Optional follow-ups from the reviews' Notes:**
  - The focus ring is `brand-yellow`, about 1.5:1 on white in light mode. That is below WCAG 1.4.11's 3:1 for focus indicators, though the docs chose it on purpose. A darker ring in light mode may be worth it.
  - Borders and the default button's edge are faint in dark mode.
  - `button.tsx` uses `text-white` and `color-mix(...)` literals instead of tokens.
- **Files to look at:**
  - `frontend/src/styles/globals.css`
  - `frontend/src/components/ui/button.tsx`
  - `frontend/src/components/plate-style.ts`
  - `frontend/src/lib/format.ts`
  - `frontend/src/app/providers.tsx`
  - `docs/FRONTEND.md`
