import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The orders screen on next dev, with the session and /api/orders stubbed;
// every list and export request is recorded. Behind the proxy it is
// skipped, like the production spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the orders spec stubs the API and runs on next dev only");

const VIEW = ["records.view", "production.view", "declarations.review"];

function summary(id: number, order_number: string, customer: string, payment_method: string | null) {
  return {
    id, order_number, order_date: "2026-12-01", customer, cities: ["PALMIRA"], plate_count: 1, total: 65000,
    payment_method, production_status: "delivered", is_possible_duplicate: false, matched_plates: [],
  };
}

const ORDERS = [
  summary(42, "4127", "TRANSITOS SAS", "EFECTIVO"),
  summary(43, "4128", "MARIA LOPEZ", "TRANSFERENCIA"),
];

const ORDER_42 = {
  id: 42, order_number: "4127", order_date: "2026-12-01", requested_by: "TRANSITOS SAS",
  receipt_type: "FACTURA", receipt_number: "FE-883", payment_method: "EFECTIVO", tracking_number: null,
  client_order_number: null, delivery_date: null, payment_date: null, dispatched_by: null, received_by: null, notes: null,
  is_voided: false,
  customer: {
    id: 7, name: "TRANSITOS SAS", type: "EMPRESA", document_type: "NIT", document_number: "900123456", document_relation: null,
    phone: null, email: null, address: null, neighborhood: null, municipality: "PALMIRA",
  },
  plates: [{
    id: 1, plate_type: "CARRO PARTICULAR", plate_number: "ABC123", plate_to: null, quantity: 1, city: "PALMIRA", reason: null,
    vehicle_brand: null, unit_price: 65000, is_voided: false, is_plate_annulled: false, is_batch_replacement: false,
    is_possible_duplicate: true, ownership_card_id: null, card_transit_license: null,
  }],
  plate_count: 1, total: 65000, production_status: "delivered",
  events: [{ type: "advance", from_status: "ready", to_status: "delivered", username: "luis", created_at: "2026-12-04T15:10:00Z" }],
  delivery: { legacy: false, received_by_name: "PEDRO PEREZ", received_by_document: "1020304050", delivered_at: "2026-12-04T15:10:00Z", delivered_by: "luis", has_signature: true },
  declarations: [{ id: 12, status: "approved" }],
};

async function signIn(page: Page, permissions: string[]) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["admin"] }, permissions } }),
  );
  await page.route("**/api/auth/refresh", (route) =>
    route.fulfill({ status: 401, json: { error: { code: "not_authenticated", message: "Inicia sesión." } } }),
  );
}

// The list filters by q and payment_method like the API. The export is a
// download, which the browser fetches outside the page's routes: next dev
// answers it, and the link's own file name stands in for the API's.
async function stubOrders(page: Page) {
  const lists: URLSearchParams[] = [];
  await page.route("**/api/production-orders/*/delivery/signature", (route) =>
    route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64") }),
  );
  await page.route("**/api/orders**", async (route: Route) => {
    const url = new URL(route.request().url());
    const id = url.pathname.match(/^\/api\/orders\/(\d+)$/)?.[1];
    if (id) {
      return id === "42"
        ? route.fulfill({ json: ORDER_42 })
        : route.fulfill({ status: 404, json: { error: { code: "not_found", message: "No encontramos el pedido." } } });
    }
    lists.push(url.searchParams);
    const q = (url.searchParams.get("q") ?? "").toUpperCase();
    const payment = url.searchParams.get("payment_method");
    const items = ORDERS.filter((o) => !q || o.order_number.includes(q) || (o.id === 42 && "ABC123".includes(q))).filter(
      (o) => !payment || o.payment_method === payment,
    );
    return route.fulfill({ json: { items } });
  });
  return lists;
}

test.describe("a records.view user", () => {
  let lists: URLSearchParams[];

  test.beforeEach(async ({ page }) => {
    await signIn(page, VIEW);
    lists = await stubOrders(page);
  });

  test("the filters go to the URL and the API, and survive a reload", async ({ page }) => {
    await page.goto("/orders");
    const table = page.getByRole("table", { name: "Pedidos" });
    await expect(table).toContainText("MARIA LOPEZ");

    await page.getByRole("button", { name: "Filtros", exact: true }).click();
    await page.getByRole("button", { name: /^Fecha:/ }).click();
    await page.getByRole("button", { name: "Esta semana" }).click();
    await page.getByRole("combobox", { name: "Forma de pago" }).click();
    await page.getByRole("option", { name: "EFECTIVO" }).click();

    await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}/);
    await expect(page).toHaveURL(/to=\d{4}-\d{2}-\d{2}/);
    await expect(page).toHaveURL(/payment_method=EFECTIVO/);
    await expect(table).not.toContainText("MARIA LOPEZ");
    const last = lists.at(-1)!;
    expect(last.get("payment_method")).toBe("EFECTIVO");
    expect(last.get("from")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(last.get("to")).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await page.reload();
    await expect(page.getByRole("combobox", { name: "Forma de pago" })).toContainText("EFECTIVO");
    await expect(page.getByRole("button", { name: /^Fecha: \d{2}\/\d{2}\/\d{4}/ })).toBeVisible();
    await expect(table).toContainText("TRANSITOS SAS");
    await expect(table).not.toContainText("MARIA LOPEZ");
    expect(lists.at(-1)!.get("payment_method")).toBe("EFECTIVO");
  });

  test("Exportar a Excel downloads the export with the same filters", async ({ page }) => {
    await page.goto("/orders?payment_method=EFECTIVO&from=2026-12-01&to=2026-12-07&q=41");
    await expect(page.getByRole("table", { name: "Pedidos" })).toContainText("TRANSITOS SAS");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Exportar a Excel" }).click(),
    ]);
    const url = new URL(download.url());
    expect(url.pathname).toBe("/api/orders/export.xlsx");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: "2026-12-01", to: "2026-12-07", payment_method: "EFECTIVO", q: "41",
    });
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  });

  test("an old order URL opens its panel on /orders", async ({ page }) => {
    await page.goto("/records/42");
    await expect(page).toHaveURL(/\/orders\?order=42$/);
    const panel = page.getByRole("dialog", { name: "Pedido 4127" });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("link", { name: "Editar pedido" })).toHaveAttribute("href", "/records/42/edit");
  });

  test("Control+K finds an order by plate and opens its panel", async ({ page }) => {
    await page.goto("/production-no-existe");
    await expect(page.getByRole("navigation", { name: "Principal" })).toBeVisible();
    await page.keyboard.press("Control+K");
    const palette = page.getByRole("dialog", { name: "Buscar" });
    await expect(palette).toBeVisible();
    await page.keyboard.type("ABC123");
    await expect(palette.getByText("Pedidos", { exact: true })).toBeVisible();
    await palette.getByRole("option", { name: "Pedido 4127, TRANSITOS SAS" }).click();
    await expect(page).toHaveURL(/\/orders\?order=42$/);
    await expect(page.getByRole("dialog", { name: "Pedido 4127" })).toBeVisible();
  });
});

test("a user without records.view sees Sin permiso and no Pedidos in the palette", async ({ page }) => {
  await signIn(page, ["inventory.manage"]);
  const lists = await stubOrders(page);
  await page.goto("/orders");
  await expect(page.getByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeVisible();
  await page.keyboard.press("Control+K");
  const palette = page.getByRole("dialog", { name: "Buscar" });
  await expect(palette).toBeVisible();
  await page.keyboard.type("ABC123");
  await expect(palette.getByText("Sin resultados.")).toBeVisible();
  await expect(palette.getByText("Pedidos", { exact: true })).toHaveCount(0);
  expect(lists).toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`/orders with the panel open has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, VIEW);
      await stubOrders(page);
      await page.goto("/orders?order=42");
      const panel = page.getByRole("dialog", { name: "Pedido 4127" });
      await expect(panel.getByRole("img", { name: "Firma de PEDRO PEREZ" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
