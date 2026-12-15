import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Runs against the full stack behind the proxy, so that the page after the
// login is the real Flask one: see "End-to-end tests" in frontend/README.md.
const { E2E_BASE_URL, E2E_USERNAME, E2E_PASSWORD } = process.env;

test.skip(
  !E2E_BASE_URL || !E2E_USERNAME || !E2E_PASSWORD,
  "needs the compose stack behind the proxy: set E2E_BASE_URL, E2E_USERNAME and E2E_PASSWORD",
);

async function signIn(page: Page, password = E2E_PASSWORD ?? "") {
  await page.getByLabel("Usuario").fill(E2E_USERNAME ?? "");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("signing in lands on the user's first Flask screen", async ({ page }) => {
  await page.goto("/login");
  await signIn(page);

  await expect(page).not.toHaveURL(/\/login/);
  // The Flask nav, only rendered for a signed-in user.
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
});

test("signing in from /login?next=/records/search-pdf lands on that Flask page", async ({ page }) => {
  await page.goto("/login?next=/records/search-pdf");
  await signIn(page);

  await expect(page).toHaveURL(/\/records\/search-pdf$/);
  await expect(page).toHaveTitle("Plates — Buscar por archivo");
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
});

test("a wrong password shows the error banner", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, `${E2E_PASSWORD}-wrong`);

  await expect(page.getByRole("alert")).toContainText("Usuario o contraseña incorrectos.");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveValue("");
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`/login has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await page.goto("/login");
      await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();

      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  });
}
