DECISION: ACCEPT
RISK: low
SURFACES: ui
RESCOPED: no

## Summary
- Accepted as written: one shared, presentational `<SignaturePad>` in `frontend/src/components/`, with stories and Vitest tests.
- Its dependency, #140 (the delivery signature API), is merged on `main`.
- It touches no API, schema or business rule. The delivery panel that will use it is the next task and stays out.
- Risk is low: it is a new, self-contained component and no screen uses it yet.

## Scope
Build a reusable `<SignaturePad>` in `frontend/src/components/`, plus a story file and a Vitest test file next to it, following the existing shared components (`file-dropzone`, `money-input`, ...).

Behaviour:
- Tablet first: full width of its container and at least 200px high. Drawing uses pointer events (finger, stylus, mouse) with `touch-action: none` so a stroke never scrolls the page. Strokes are smooth, and the canvas is scaled by `devicePixelRatio` so lines stay sharp on high-density screens.
- On resize it keeps the drawing. If keeping it is not practical, it clears the pad and reports empty through `onChange`. The spec should pick one of the two and say which.
- API: `onChange(isEmpty: boolean)`, an imperative handle (ref) with `toPng(): Promise<Blob>` and `clear()`, and a `disabled` prop that blocks both drawing and clearing. The exported PNG always has a white background and dark ink, in both themes, so a stored signature looks the same everywhere. The on-screen pad still uses theme tokens.
- Labels come from props: the field label, the clear button text (the screens will pass *Borrar firma*) and the text alternative that says the box is for a handwritten signature. The component itself holds no business words. The clear button is a real, keyboard-reachable button.
- Only design tokens, no inline styles or one-off colours, and correct contrast in light and dark mode.
- Stories: empty, signed, disabled, dark mode and narrow screen, with no a11y-addon violations.
- Vitest: an empty pad reports empty; after a simulated stroke it reports not empty; `clear()` resets it; `toPng()` resolves to a blob of type `image/png`. jsdom has no real canvas, so mock or stub the canvas in the test setup rather than adding a heavy dependency.
- Prefer no new runtime dependency. If the builder adds a small signature library anyway, the PR description must justify it.

Left out: the delivery panel, the upload to `POST .../delivery`, and any change to the API, the schema or the docs beyond a short mention of the component in `docs/FRONTEND.md` if that doc lists the shared components.

## Why
The request is precise and matches the plan in `docs/MIGRATION_PLAN.md`, "Delivery signature (new requirement)". That plan lists the signature pad among the remaining phase-5 delivery screens, and #140 (the API) is merged. `frontend/src/components/` already holds similar shared components with stories, and `package.json` already has Storybook with the a11y and themes addons plus Vitest with jsdom. This is one small, self-contained PR.
