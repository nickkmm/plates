import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The prices screen on next dev, with the session and /api/plate-type-prices
// stubbed by an in-memory store. Behind the proxy it is skipped, like the
// shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the prices spec stubs the API and runs on next dev only");

type Price = { plate_type: string; unit_price: number | null; updated_at: string | null; updated_by: string | null };

const EMPTY = { unit_price: null, updated_at: null, updated_by: null };

function seed(): Price[] {
  return [
    { plate_type: "MOTO PARTICULAR", unit_price: 65000, updated_at: "2026-12-10T15:42:00Z", updated_by: "admin" },
    { plate_type: "CARRO PARTICULAR", unit_price: 95000, updated_at: "2026-12-10T15:42:00Z", updated_by: "admin" },
    { plate_type: "MOTO CARRO PARTICULAR", ...EMPTY },
    { plate_type: "MOTO CARRO PÚBLICO", ...EMPTY },
    { plate_type: "CARRO PÚBLICO", ...EMPTY },
    { plate_type: "REMOLQUE", ...EMPTY },
    { plate_type: "ORNAMENTAL", ...EMPTY },
  ];
}

function error(route: Route, status: number, code: string, message: string) {
  return route.fulfill({ status, json: { error: { code, message } } });
}

async function signIn(page: Page) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["admin"] }, permissions: ["pricing.manage"] } }),
  );
  await page.route("**/api/auth/refresh", (route) => error(route, 401, "not_authenticated", "Inicia sesión."));
}

async function stubPrices(page: Page) {
  const prices = seed();
  await page.route("**/api/plate-type-prices**", async (route) => {
    const request = route.request();
    const [, type] = new URL(request.url()).pathname.match(/^\/api\/plate-type-prices(?:\/(.+))?$/) ?? [];
    if (!type) return route.fulfill({ json: { items: prices } });
    const row = prices.find((price) => price.plate_type === decodeURIComponent(type));
    if (!row) return error(route, 404, "not_found", "No encontramos lo que buscas.");
    const { unit_price } = request.postDataJSON() as { unit_price: number };
    Object.assign(row, { unit_price, updated_at: new Date().toISOString(), updated_by: "ana" });
    return route.fulfill({ json: row });
  });
}

function priceRow(page: Page, type: string) {
  return page.getByRole("row", { name: new RegExp(`^${type} `) });
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await stubPrices(page);
});

test("an admin edits a price inline, saves with Enter and undoes it", async ({ page }) => {
  await page.goto("/prices");
  const row = priceRow(page, "CARRO PARTICULAR");
  await expect(row).toContainText("$ 95.000");
  await expect(priceRow(page, "REMOLQUE")).toContainText("Sin tarifa");

  await row.getByRole("button", { name: "Editar precio de CARRO PARTICULAR" }).click();
  const input = row.getByRole("textbox", { name: "Precio de CARRO PARTICULAR" });
  await expect(input).toBeFocused();
  await input.fill("98000");
  await input.press("Enter");

  await expect(row).toContainText("$ 98.000");
  await expect(page.getByText("Precio de CARRO PARTICULAR guardado")).toBeVisible();
  await page.getByRole("button", { name: "Deshacer" }).click();

  await expect(page.getByText("Precio de CARRO PARTICULAR restaurado")).toBeVisible();
  await expect(row).toContainText("$ 95.000");
});

test("Esc cancels without a request and a 0 shows its message under the field", async ({ page }) => {
  let puts = 0;
  page.on("request", (request) => {
    if (request.method() === "PUT") puts++;
  });
  await page.goto("/prices");
  const row = priceRow(page, "CARRO PARTICULAR");
  const edit = row.getByRole("button", { name: "Editar precio de CARRO PARTICULAR" });

  await edit.click();
  const input = row.getByRole("textbox", { name: "Precio de CARRO PARTICULAR" });
  await input.fill("1");
  await input.press("Escape");
  await expect(row).toContainText("$ 95.000");
  await expect(edit).toBeFocused();

  await edit.click();
  await input.fill("0");
  await input.press("Enter");
  await expect(input).toHaveAccessibleDescription("El precio tiene que ser mayor que cero.");
  expect(puts).toBe(0);
});

test.describe("at 375px", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("the type, the price and the open editor fit without sideways scroll", async ({ page }) => {
    await page.goto("/prices");
    const row = priceRow(page, "MOTO CARRO PARTICULAR");
    await expect(row).toContainText("Sin tarifa");
    await expect(page.getByRole("columnheader", { name: "Actualizado" })).toHaveCount(0);

    await row.getByRole("button", { name: "Editar precio de MOTO CARRO PARTICULAR" }).click();
    const input = row.getByRole("textbox", { name: "Precio de MOTO CARRO PARTICULAR" });
    await input.fill("0");
    await input.press("Enter");
    await expect(row.getByText("El precio tiene que ser mayor que cero.")).toBeInViewport({ ratio: 1 });
    await expect(row.getByRole("button", { name: "Cancelar" })).toBeInViewport({ ratio: 1 });

    const frame = page.getByRole("group", { name: "Precios" });
    const [scroll, client] = await frame.evaluate((element) => [element.scrollWidth, element.clientWidth]);
    expect(scroll).toBeLessThanOrEqual(client);
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the list and the open editor have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await page.goto("/prices");
      const row = priceRow(page, "CARRO PARTICULAR");
      await expect(row).toContainText("$ 95.000");
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await row.getByRole("button", { name: "Editar precio de CARRO PARTICULAR" }).click();
      await expect(row.getByRole("textbox", { name: "Precio de CARRO PARTICULAR" })).toBeFocused();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
