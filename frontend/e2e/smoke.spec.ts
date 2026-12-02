import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the placeholder page loads with no accessibility violations", async ({ page }) => {
  // Behind the proxy "/" is Flask's, not this placeholder.
  test.skip(Boolean(process.env.E2E_BASE_URL), "the placeholder page runs on next dev only");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "INGSE Placas" })).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
