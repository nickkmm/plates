import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

type Entry = { id: string; title: string; name: string; type: string };

const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8")) as {
  entries: Record<string, Entry>;
};
const stories = Object.values(index.entries).filter((entry) => entry.type === "story");

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    // The OS preference matches too, so stories under next-themes (whose
    // default is "system") render in the same theme as the toolbar sets.
    test.use({ colorScheme: theme });

    for (const story of stories) {
      test(`${story.title} / ${story.name} has no accessibility violations`, async ({ page }) => {
        await page.goto(`/iframe.html?id=${story.id}&viewMode=story&globals=theme:${theme}`);
        await expect(page.locator("#storybook-root > :not(script)").first()).toBeVisible();
        const html = page.locator("html");
        await (theme === "dark"
          ? expect(html).toHaveClass(/\bdark\b/)
          : expect(html).not.toHaveClass(/\bdark\b/));

        const results = await new AxeBuilder({ page }).include("#storybook-root").analyze();
        expect(results.violations).toEqual([]);
      });
    }
  });
}

test("the index lists stories", () => {
  expect(stories.length).toBeGreaterThan(0);
});
