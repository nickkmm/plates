# plates front end

The Next.js front end that replaces the Jinja screens, one domain at a time
(see [`docs/MIGRATION_PLAN.md`](../docs/MIGRATION_PLAN.md)). The stack, the
folder structure and the rules are in [`docs/FRONTEND.md`](../docs/FRONTEND.md).
Today it holds the skeleton and the tooling only: no screen is built yet.

## Prerequisites

Node.js, the major in [`.nvmrc`](.nvmrc) (also pinned in `package.json`
`engines.node`), and npm, which comes with it. With nvm: `nvm use`.

## Setup and dev server

```sh
cd frontend
npm ci
npm run dev        # http://localhost:3000
```

`npm ci` installs exactly what `package-lock.json` lists; use `npm install`
only to add or update a dependency, and commit the lockfile with it.

## API client

`src/lib/api/schema.d.ts` holds the TypeScript types that
`openapi-typescript` generates from `../openapi.json`, the contract the
Flask API exports. Never edit it by hand. `src/lib/api/client.ts` creates the
`openapi-fetch` client typed with it: same-origin `/api` paths, cookies
included, and the `X-Requested-With: XMLHttpRequest` header that
[`docs/WEB.md`](../docs/WEB.md) requires for `/api`.

When an `/api` endpoint or model changes, regenerate both files from the repo
root and commit them together:

```sh
python -m app.openapi_export     # writes openapi.json
cd frontend && npm run gen:api   # writes src/lib/api/schema.d.ts
```

`npm run gen:api:check` generates the client into a temporary folder and fails
when it differs from the committed `schema.d.ts`, telling you to run
`npm run gen:api`.

## Checks

```sh
npm run lint            # ESLint: Next.js rules and the boundaries rule
npm run typecheck       # tsc --noEmit (TypeScript strict)
npm run test -- --run   # Vitest + Testing Library, once (npm run test watches)
npm run gen:api:check
npm run build           # next build, standalone output in .next/standalone
```

## Storybook

`npm run storybook` starts the component catalog on http://localhost:6006,
with the accessibility addon (`parameters.a11y.test = "error"`). Stories
(`src/**/*.stories.tsx`) sit next to each component. The toolbar's theme
switcher (`@storybook/addon-themes`) toggles the `dark` class, so every
story can be checked in light and dark.

`npm run build-storybook` writes the static catalog to `storybook-static/`
(ignored by git). The accessibility scan runs on that build:

```sh
npx playwright install chromium   # once
npm run build-storybook
npm run storybook:a11y
```

`storybook:a11y` uses `playwright.storybook.config.ts`: it serves
`storybook-static` with `vite preview` (port 6007, or `STORYBOOK_PORT`) and
runs `e2e-storybook/stories.spec.ts`, which reads `storybook-static/index.json`
and runs `axe` on every story in light and in dark. Any violation fails it.
It is not part of `npm run e2e`.

## End-to-end tests (Playwright)

```sh
npx playwright install chromium   # once, downloads the browser
npm run e2e
```

The config starts `npm run dev` itself (port 3000, or `PORT`) and runs the
tests in `e2e/`, which include an `axe` accessibility scan.

## Dependency direction (boundaries)

`eslint.config.mjs` enforces the rule from FRONTEND.md with
`eslint-plugin-boundaries`:

- `app` → `features` → `components` → `components/ui`, and every layer may
  import `lib`. Never the other way.
- `components/ui` does not import `src/lib/api`.
- A feature imports another feature only through its `index.ts`.

A violation is a lint error, so it fails CI. `test/boundaries.test.ts` lints
fixture code in `test/fixtures/boundaries/` to prove the rule keeps working;
that folder is excluded from the real lint and never reaches the build.
