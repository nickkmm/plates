import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The cash summary on next dev, with the session and /api/cash-summary
// stubbed: the stub answers by range, today's figures for today and others
// for yesterday. Behind the proxy it is skipped, like the other screen specs.
test.skip(Boolean(process.env.E2E_BASE_URL), "the cash summary spec stubs the API and runs on next dev only");

// Today and yesterday on the Bogota calendar, like src/lib/dates.ts.
function bogotaDay(offsetDays = 0): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

const TODAY = bogotaDay();
const YESTERDAY = bogotaDay(-1);

function summary(from: string, to: string, total: number, missing = 0) {
  return {
    from,
    to,
    total,
    totals_by_payment_method: [{ payment_method: "EFECTIVO", total }],
    days: [{ order_date: from, subtotal: total, rows: [{ payment_method: "EFECTIVO", plate_count: 2, quantity: 2, total }] }],
    missing_price: { plate_count: missing, orders: missing ? [{ id: 41, order_number: "4127" }] : [] },
  };
}

async function signIn(page: Page, permissions: string[]) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["point_of_sale"] }, permissions } }),
  );
  await page.route("**/api/auth/refresh", (route) =>
    route.fulfill({ status: 401, json: { error: { code: "not_authenticated", message: "Inicia sesión." } } }),
  );
}

async function stubSummary(page: Page, { missing = 0 } = {}) {
  await page.route("**/api/cash-summary**", async (route: Route) => {
    const url = new URL(route.request().url());
    const from = url.searchParams.get("from") || TODAY;
    const to = url.searchParams.get("to") || TODAY;
    if (url.pathname === "/api/cash-summary/pdf") {
      return route.fulfill({
        body: "%PDF-1.4 cuadre",
        headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename=cuadre_${from}_${to}.pdf` },
      });
    }
    if (from > to) {
      const message = "La fecha inicial no puede ser posterior a la final. Cambia una de las dos e intenta de nuevo.";
      return route.fulfill({ status: 400, json: { error: { code: "invalid_filter", message } } });
    }
    const total = from === YESTERDAY ? 75000 : 130000;
    return route.fulfill({ json: summary(from, to, total, missing) });
  });
}

function totalCard(page: Page) {
  return page.getByRole("article", { name: "Total" });
}

test.describe("a cash_summary.view user", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, ["cash_summary.view"]);
  });

  test("Ayer writes yesterday into the URL and changes the totals", async ({ page }) => {
    await stubSummary(page);
    await page.goto("/cash-summary");
    await expect(totalCard(page)).toContainText("$\u{a0}130.000");
    await expect(page.getByRole("button", { name: "Hoy" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Ayer" }).click();
    await expect(page).toHaveURL(new RegExp(`from=${YESTERDAY}&to=${YESTERDAY}`));
    await expect(totalCard(page)).toContainText("$\u{a0}75.000");
    await page.reload();
    await expect(totalCard(page)).toContainText("$\u{a0}75.000");
    await expect(page.getByRole("button", { name: "Ayer" })).toHaveAttribute("aria-pressed", "true");
  });

  test("Descargar PDF downloads the range's file", async ({ page }) => {
    await stubSummary(page);
    await page.goto("/cash-summary");
    await expect(totalCard(page)).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Descargar PDF" }).click();
    expect((await download).suggestedFilename()).toBe(`cuadre_${TODAY}_${TODAY}.pdf`);
  });

  test("one plate without price shows the singular notice", async ({ page }) => {
    await stubSummary(page, { missing: 1 });
    await page.goto("/cash-summary");
    await expect(page.getByText("1 placa sin precio no está en el total")).toBeVisible();
    await page.getByRole("button", { name: "Ver pedidos" }).click();
    await expect(page.getByRole("link", { name: "Pedido 4127" })).toHaveAttribute("href", "/orders?order=41");
  });

  test("the Total info button shows its tooltip on hover and on focus", async ({ page }) => {
    await stubSummary(page);
    await page.goto("/cash-summary");
    const info = totalCard(page).getByRole("button", { name: "No incluye placas anuladas" });
    await info.hover();
    await expect(page.getByRole("tooltip")).toHaveText("No incluye placas anuladas");

    await page.reload();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await info.focus();
    await expect(page.getByRole("tooltip")).toHaveText("No incluye placas anuladas");
  });

  test("a reversed range shows the API's message in one banner and no table", async ({ page }) => {
    await stubSummary(page);
    await page.goto("/cash-summary?from=2026-12-10&to=2026-12-01");
    await expect(page.getByRole("alert").filter({ hasText: "La fecha inicial no puede ser posterior a la final" })).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Descargar PDF" })).toHaveCount(0);
    await page.getByRole("button", { name: "Hoy" }).click();
    await expect(totalCard(page)).toBeVisible();
  });
});

test("a user without cash_summary.view has no permission", async ({ page }) => {
  await signIn(page, ["orders.capture"]);
  await stubSummary(page);
  await page.goto("/cash-summary");
  await expect(page.getByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeVisible();
});

test.describe("at 375px", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("the page never scrolls sideways", async ({ page }) => {
    await signIn(page, ["cash_summary.view"]);
    await stubSummary(page, { missing: 1 });
    await page.goto("/cash-summary");
    await expect(totalCard(page)).toBeVisible();
    const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scroll).toBeLessThanOrEqual(client);
    // The day table fits: its Total column is on screen, with no inner scroll.
    const table = page.getByRole("table").first();
    await expect(table.getByRole("columnheader", { name: "Total" })).toBeInViewport({ ratio: 1 });
    expect(await table.evaluate((node) => node.parentElement!.scrollWidth <= node.parentElement!.clientWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the cash summary has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, ["cash_summary.view"]);
      await stubSummary(page, { missing: 1 });
      await page.goto("/cash-summary");
      await expect(totalCard(page)).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
