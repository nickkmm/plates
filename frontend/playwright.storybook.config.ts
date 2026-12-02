import { defineConfig, devices } from "@playwright/test";

// Accessibility scan of every Storybook story (npm run storybook:a11y). It
// serves the static build, so run npm run build-storybook first.
const port = Number(process.env.STORYBOOK_PORT ?? 6007);

export default defineConfig({
  testDir: "./e2e-storybook",
  use: { baseURL: `http://localhost:${port}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx vite preview --outDir storybook-static --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
});
