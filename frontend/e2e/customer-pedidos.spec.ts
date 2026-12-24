import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.skip(Boolean(process.env.E2E_BASE_URL), "the customer pedidos spec stubs the API and runs on next dev only");

const PERMISSIONS = ["customer_pedidos.review", "orders.capture", "records.view", "customers.manage"];

const LINES = [
  {
    id: 1, line_type: "placa", plate_type: "CARRO PARTICULAR", plate_number: "HMF922", plate_to: null, quantity: 2, city: "CALI",
    unit_price: 60000, estimated_value: 120000, format_warnings: [], photos: { front: null, back: null },
    other_orders: [{ id: 41, order_number: "4127", order_date: "2026-12-02", customer: "FLOTA ANDINA SAS", production_status: "pending" }],
  },
  {
    id: 2, line_type: "rango", plate_type: "MOTO PARTICULAR", plate_number: "KWD10G", plate_to: "KWD19G", quantity: 10,
    city: "COLOMBIA", unit_price: null, estimated_value: null, format_warnings: ["Revisa el formato de la placa."], photos: { front: null, back: null }, other_orders: [],
  },
];

function pedido(id: number, state: string) {
  const returned = state === "returned";
  const attended = state === "attended";
  return {
    id, number: `P-000${id}`, state,
    customer: { id: 12, name: `TRAMITES DEL VALLE ${id}`, document_type: "NIT", document_number: "900123456" },
    payment_method: "TRANSFERENCIA", line_count: 2, submitted_at: "2026-12-22T15:31:00",
    returned_at: returned ? "2026-12-22T17:00:00" : null, return_note: returned ? "Falta la ciudad." : null,
    attended_at: attended ? "2026-12-22T19:00:00" : null, order: attended ? { id: 61, order_number: "4201" } : null,
    lines: LINES, estimated_total: 120000, missing_tariff: true,
    audit: {
      submitted: { at: "2026-12-22T15:31:00", by: "tramites.ana" },
      returned: returned ? { at: "2026-12-22T17:00:00", by: "ana" } : null,
      attended: attended ? { at: "2026-12-22T19:00:00", by: "ana" } : null,
    },
  };
}

async function stubApi(page: Page) {
  const pedidos = [pedido(7, "to_attend"), pedido(8, "to_attend"), pedido(3, "returned"), pedido(4, "attended")];
  const patches: unknown[] = [];
  const count = (state: string) => pedidos.filter((item) => item.state === state).length;
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: [] }, permissions: PERMISSIONS } }),
  );
  await page.route("**/api/customer-pedidos**", (route) => {
    const state = new URL(route.request().url()).searchParams.get("status");
    return route.fulfill({
      json: {
        items: pedidos.filter((item) => item.state === state),
        counts: { to_attend: count("to_attend"), returned: count("returned"), attended: count("attended") },
      },
    });
  });
  await page.route("**/api/customer-pedidos/*", (route) => {
    const index = pedidos.findIndex(({ id }) => route.request().url().endsWith(`/${id}`));
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as { return_note: string };
      patches.push(body);
      pedidos[index] = { ...pedido(pedidos[index].id, "returned"), return_note: body.return_note };
    }
    return route.fulfill({ json: pedidos[index] });
  });
  return patches;
}

const tab = (page: Page, name: RegExp) => page.getByRole("navigation", { name: "Estados" }).getByRole("link", { name });
const row = (page: Page, number: string) => page.getByRole("button", { name: new RegExp(number) });
const heading = (page: Page, number: string) => page.getByRole("heading", { name: `Pedido de cliente ${number}` });
const overflows = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test("the tabs show their counts, and the tab and the open pedido survive a reload", async ({ page }) => {
  await stubApi(page);
  await page.goto("/customer-pedidos");
  await expect(tab(page, /^Por atender\s*2$/)).toHaveAttribute("aria-current", "page", { timeout: 20_000 });
  await expect(tab(page, /^Devueltos\s*1$/)).toBeVisible();
  await tab(page, /^Atendidos\s*1$/).click();
  await row(page, "P-0004").click();
  await expect(heading(page, "P-0004")).toBeVisible();
  await expect(page).toHaveURL(/tab=attended.*pedido=4/);

  await page.reload();
  await expect(heading(page, "P-0004")).toBeVisible();
  await expect(tab(page, /^Atendidos/)).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "4201" })).toHaveAttribute("href", "/orders?order=61");
});

test("the keyboard walks the list and Enter goes to the detail", async ({ page }) => {
  await stubApi(page);
  await page.goto("/customer-pedidos");
  await row(page, "P-0007").focus();
  await page.keyboard.press("ArrowDown");
  await expect(row(page, "P-0008")).toBeFocused();
  await expect(page).toHaveURL(/pedido=8/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Pedido abierto" })).toBeFocused();
  await expect(heading(page, "P-0008")).toBeVisible();
});

test("returning asks for a note, sends it and leaves the focus on the pedido", async ({ page }) => {
  const patches = await stubApi(page);
  await page.goto("/customer-pedidos?pedido=7");
  await page.getByRole("button", { name: "Devolver para corregir" }).click();
  const dialog = page.getByRole("dialog", { name: "Devolver el pedido P-0007" });
  const note = dialog.getByLabel("Qué debe corregir");
  await expect(note).toBeFocused();
  await dialog.getByRole("button", { name: "Devolver pedido" }).click();
  await expect(dialog.getByText("Escribe qué debe corregir el cliente antes de devolver el pedido.")).toBeVisible();
  expect(patches).toEqual([]);

  await note.fill("Escribe la ciudad de la moto.");
  await dialog.getByRole("button", { name: "Devolver pedido" }).click();
  await expect(dialog).toBeHidden();
  expect(patches).toEqual([{ status: "returned", return_note: "Escribe la ciudad de la moto." }]);
  await expect(page.getByText("Pedido P-0007 devuelto al cliente")).toBeVisible();
  await expect(heading(page, "P-0007")).toBeFocused();
  await expect(page.getByRole("article").getByText("Devuelto", { exact: true }).first()).toBeVisible();
  await expect(tab(page, /^Por atender\s*1$/)).toBeVisible();
});

test("closing the dialog without returning goes back to its button", async ({ page }) => {
  await stubApi(page);
  await page.goto("/customer-pedidos?pedido=7");
  const button = page.getByRole("button", { name: "Devolver para corregir" });
  await button.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(button).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`at 375px in ${colorScheme}`, () => {
    test.use({ colorScheme, viewport: { width: 375, height: 740 } });

    test("shows one pane at a time and has no accessibility violations", async ({ page }) => {
      await stubApi(page);
      await page.goto("/customer-pedidos");
      await expect(row(page, "P-0007")).toBeVisible({ timeout: 20_000 });
      expect(await overflows(page)).toBe(false);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await row(page, "P-0007").click();
      await expect(heading(page, "P-0007")).toBeVisible();
      await expect(row(page, "P-0007")).toBeHidden();
      await expect(page.getByRole("region", { name: "Pedido abierto" })).toBeFocused();
      expect(await overflows(page)).toBe(false);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.getByRole("button", { name: "Devolver para corregir" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.waitForTimeout(400);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Volver a la lista" }).click();
      await expect(row(page, "P-0007")).toBeFocused();
    });
  });
}
