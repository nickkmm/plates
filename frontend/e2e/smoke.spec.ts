import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the placeholder page loads with no accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "INGSE Placas" })).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
