import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

type Entry = { id: string; title: string; name: string; type: string };

const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8")) as {
  entries: Record<string, Entry>;
};
const stories = Object.values(index.entries).filter((entry) => entry.type === "story");

// Storybook's a11y addon runs axe in the preview after each render. A story
// slow to render (the DataTable ones) can still be in that run when the scan
// starts, so wait for it and try again instead of failing.
async function analyze(page: Page) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await new AxeBuilder({ page }).include("#storybook-root").analyze();
    } catch (error) {
      if (attempt === 5 || !String(error).includes("Axe is already running")) throw error;
      await page.waitForTimeout(500);
    }
  }
}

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
        // A "...Dark" story pins globals: { theme: "dark" }, which wins over the URL.
        await (theme === "dark" || /Dark$/.test(story.name)
          ? expect(html).toHaveClass(/\bdark\b/)
          : expect(html).not.toHaveClass(/\bdark\b/));
        // Let the colour transitions of the theme switch end (or be cancelled)
        // before the contrast check.
        await page.evaluate(() =>
          Promise.allSettled(
            document
              .getAnimations()
              .filter((animation) => animation instanceof CSSTransition)
              .map((animation) => animation.finished),
          ),
        );

        const results = await analyze(page);
        expect(results.violations).toEqual([]);
      });
    }
  });
}

test("the index lists stories", () => {
  expect(stories.length).toBeGreaterThan(0);
});
