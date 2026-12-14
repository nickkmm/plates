import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The inventory screen on next dev, with the session and /api/inventory and
// /api/blank-preparations stubbed by an in-memory store. Behind the proxy it
// is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the inventory spec stubs the API and runs on next dev only");

type Material = { category: string; prepared: number; consumed: number; available: number; wasted: number };
type Preparation = {
  id: number;
  prep_date: string | null;
  category: string;
  quantity: number;
  prepared_by: string | null;
  created_at: string;
};

const CATEGORIES = ["CARRO PARTICULAR", "MOTO PARTICULAR", "PÚBLICO"];

function seed() {
  const items: Material[] = [
    { category: "CARRO PARTICULAR", prepared: 160, consumed: 152, available: 8, wasted: 3 },
    { category: "MOTO PARTICULAR", prepared: 0, consumed: 6, available: -6, wasted: 0 },
    { category: "PÚBLICO", prepared: 40, consumed: 12, available: 28, wasted: 1 },
  ];
  const recent: Preparation[] = [
    {
      id: 1,
      prep_date: "2026-12-10",
      category: "CARRO PARTICULAR",
      quantity: 160,
      prepared_by: "GILMER",
      created_at: "2026-12-10T15:42:00",
    },
  ];
  return { items, recent };
}

function error(route: Route, status: number, code: string, message: string, fields?: Record<string, string>) {
  return route.fulfill({ status, json: { error: { code, message, ...(fields ? { fields } : {}) } } });
}

async function signIn(page: Page) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["admin"] }, permissions: ["inventory.manage"] } }),
  );
  await page.route("**/api/auth/refresh", (route) => error(route, 401, "not_authenticated", "Inicia sesión."));
}

async function stubInventory(page: Page) {
  const store = seed();
  await page.route("**/api/inventory", (route) =>
    route.fulfill({
      json: {
        items: store.items,
        ornamental_count: 1,
        categories: CATEGORIES,
        recent_blank_preparations: store.recent,
      },
    }),
  );
  await page.route("**/api/blank-preparations", async (route) => {
    const body = route.request().postDataJSON() as Omit<Preparation, "id" | "created_at">;
    if (body.quantity > 100_000) {
      return error(route, 400, "invalid_fields", "Revisa los campos marcados e intenta de nuevo.", {
        quantity: "La cantidad es demasiado alta.",
      });
    }
    const row = { ...body, id: store.recent.length + 1, created_at: "2026-12-13T10:05:00" };
    store.recent.unshift(row);
    const material = store.items.find((item) => item.category === body.category)!;
    material.prepared += body.quantity;
    material.available = material.prepared - material.consumed;
    return route.fulfill({ status: 201, json: row });
  });
}

function card(page: Page, category: string) {
  return page.getByRole("article", { name: category });
}

async function openForm(page: Page) {
  await page.getByRole("button", { name: "Registrar alistamiento" }).first().click();
  const panel = page.getByRole("dialog", { name: "Registrar alistamiento" });
  await expect(panel).toBeVisible();
  return panel;
}

async function fill(page: Page, category: string, quantity: string) {
  const panel = page.getByRole("dialog", { name: "Registrar alistamiento" });
  await panel.getByRole("combobox", { name: "Categoría" }).click();
  await page.getByRole("option", { name: category }).click();
  await panel.getByRole("spinbutton", { name: "Cantidad" }).fill(quantity);
  await panel.getByRole("textbox", { name: "Alistado por" }).fill("ANA");
  return panel;
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await stubInventory(page);
});

test("the cards show the stock, a negative one in words, and ORNAMENTAL", async ({ page }) => {
  await page.goto("/inventory");
  await expect(card(page, "CARRO PARTICULAR")).toContainText("8disponible");
  await expect(card(page, "CARRO PARTICULAR")).toContainText("95 % consumido");
  await expect(card(page, "MOTO PARTICULAR")).toContainText("Faltan alistamientos por registrar");
  await expect(card(page, "ORNAMENTAL")).toContainText("1placa hecha");
  await expect(page.getByRole("table", { name: "Alistamientos recientes" })).toContainText("GILMER");
});

test("registering an Alistamiento updates the card and the table without a reload", async ({ page }) => {
  await page.goto("/inventory");
  await expect(card(page, "MOTO PARTICULAR")).toContainText("-6disponible");
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));

  await openForm(page);
  await expect(page).toHaveURL(/registrar=1/);
  const panel = await fill(page, "MOTO PARTICULAR", "50");
  await panel.getByRole("button", { name: "Registrar alistamiento" }).click();

  await expect(page.getByText("Alistamiento registrado")).toBeVisible();
  await expect(panel).toBeHidden();
  await expect(page).not.toHaveURL(/registrar=1/);
  await expect(card(page, "MOTO PARTICULAR")).toContainText("44disponible");
  await expect(card(page, "MOTO PARTICULAR")).not.toContainText("Faltan alistamientos");
  const firstRow = page.getByRole("table", { name: "Alistamientos recientes" }).getByRole("row").nth(1);
  await expect(firstRow).toContainText("MOTO PARTICULAR");
  await expect(firstRow).toContainText("50");
  await expect(firstRow).toContainText("ANA");
  expect(await page.evaluate(() => "notReloaded" in window)).toBe(true);
  await expect(page.getByRole("button", { name: "Registrar alistamiento" })).toBeFocused();
});

test("a field error from the API shows under its field and keeps what was typed", async ({ page }) => {
  await page.goto("/inventory");
  await openForm(page);
  const panel = await fill(page, "PÚBLICO", "200000");
  await panel.getByRole("button", { name: "Registrar alistamiento" }).click();

  const quantity = panel.getByRole("spinbutton", { name: "Cantidad" });
  await expect(quantity).toHaveAccessibleDescription("La cantidad es demasiado alta.");
  await expect(quantity).toHaveValue("200000");
  await expect(panel).toBeVisible();
});

test("an empty form shows the client's messages without a request", async ({ page }) => {
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("blank-preparations")) posts++;
  });
  await page.goto("/inventory");
  const panel = await openForm(page);
  await panel.getByRole("button", { name: "Registrar alistamiento" }).click();

  await expect(panel.getByRole("combobox", { name: "Categoría" })).toHaveAccessibleDescription("Elige la categoría.");
  await expect(panel.getByRole("spinbutton", { name: "Cantidad" })).toHaveAccessibleDescription("Escribe la cantidad.");
  expect(posts).toBe(0);
});

test("a reload keeps the form open", async ({ page }) => {
  await page.goto("/inventory?registrar=1");
  await expect(page.getByRole("dialog", { name: "Registrar alistamiento" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Registrar alistamiento" })).toBeVisible();
});

test("a user without inventory.manage sees no permission", async ({ page }) => {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 2, username: "leo", roles: ["production"] }, permissions: ["production.view"] } }),
  );
  await page.goto("/inventory");
  await expect(page.getByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeVisible();
});

test.describe("at 375px", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("the page never scrolls sideways", async ({ page }) => {
    await page.goto("/inventory");
    await expect(card(page, "PÚBLICO")).toBeVisible();
    const [scroll, client] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(scroll).toBeLessThanOrEqual(client);
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the screen and the open form have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await page.goto("/inventory");
      await expect(card(page, "CARRO PARTICULAR")).toBeVisible();
      await expect(page.getByRole("table", { name: "Alistamientos recientes" })).toContainText("GILMER");
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      const panel = await openForm(page);
      await panel.getByRole("button", { name: "Registrar alistamiento" }).click();
      await expect(panel.getByRole("spinbutton", { name: "Cantidad" })).toHaveAccessibleDescription("Escribe la cantidad.");
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
