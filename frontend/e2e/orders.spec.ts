import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The orders screen on next dev, with the session and /api/orders stubbed;
// every list and export request is recorded. Behind the proxy it is
// skipped, like the production spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the orders spec stubs the API and runs on next dev only");

const VIEW = ["records.view", "production.view", "declarations.review"];
const ADMIN = [...VIEW, "orders.capture", "records.delete", "production.deliver"];

function summary(id: number, order_number: string, customer: string, payment_method: string | null) {
  return {
    id, order_number, order_date: "2026-12-01", customer, company: null, cities: ["PALMIRA"], plate_count: 1, total: 65000,
    payment_method, production_status: "delivered", is_possible_duplicate: false, matched_plates: [],
  };
}

const ORDER_42 = {
  id: 42, order_number: "4127", order_date: "2026-12-01", requested_by: "TRANSITOS SAS",
  receipt_type: "FACTURA", receipt_number: "FE-883", payment_method: "EFECTIVO", tracking_number: null,
  client_order_number: null, delivery_date: null, payment_date: null, dispatched_by: null, received_by: null, notes: null,
  is_voided: false,
  customer: {
    id: 7, name: "TRANSITOS SAS", type: "EMPRESA", document_type: "NIT", document_number: "900123456", document_relation: null,
    phone: null, email: null, address: null, neighborhood: null, municipality: "PALMIRA",
    company: null, billing: { name: "TRANSITOS SAS", document_type: "NIT", document_number: "900123456" },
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

const ORDER_43 = {
  ...ORDER_42, id: 43, order_number: "4128", requested_by: "MARIA LOPEZ", customer: null, payment_method: "TRANSFERENCIA",
  plates: [{ ...ORDER_42.plates[0], id: 2, plate_number: "XYZ987", is_possible_duplicate: false }],
  production_status: "ready", events: [], delivery: null, declarations: [],
};

type StubOrder = typeof ORDER_42 | typeof ORDER_43;
type Write = { method: string; path: string; body: unknown };

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64");

// The order as GET /api/production-orders/{id} answers it, for the delivery panel.
function productionDetail(order: StubOrder) {
  return {
    id: order.id, order_number: order.order_number, order_date: order.order_date, customer: order.requested_by,
    delivery_date: null, client_order_number: null, tracking_number: null, notes: null, received_by: null,
    status: order.production_status, status_changed_at: null,
    plates: order.plates.map((plate) => ({
      id: plate.id, plate_type: plate.plate_type, plate_number: plate.plate_number, plate_to: null, quantity: plate.quantity,
      city: null, reason: null, vehicle_brand: null, is_voided: false, is_plate_annulled: false, is_batch_replacement: false,
      material: "CARRO PARTICULAR",
    })),
    events: [], declaration_ids: [], declarations: [], delivery: null,
  };
}

// The list filters by q and payment_method like the API; a PUT, a DELETE and
// a delivery change what it and the order answer next, and each is recorded
// in `writes`. The export is a download, which the browser fetches outside
// the page's routes: next dev answers it, and the link's own file name stands
// in for the API's.
async function stubOrders(page: Page) {
  const lists: URLSearchParams[] = [];
  const writes: Write[] = [];
  const orders = new Map<number, StubOrder>([[42, structuredClone(ORDER_42)], [43, structuredClone(ORDER_43)]]);
  await page.route("**/api/plate-type-prices", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("**/api/production-orders/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/delivery/signature")) return route.fulfill({ contentType: "image/png", body: PNG });
    const [, id, action] = url.pathname.match(/^\/api\/production-orders\/(\d+)(?:\/(delivery))?$/) ?? [];
    const order = orders.get(Number(id));
    if (!order) return route.fulfill({ status: 404, json: { error: { code: "not_found", message: "No encontramos el pedido." } } });
    if (action === "delivery") {
      writes.push({ method: request.method(), path: url.pathname, body: null });
      Object.assign(order, {
        production_status: "delivered",
        delivery: { legacy: false, received_by_name: "JUAN PEREZ", received_by_document: null, delivered_at: "2026-12-18T15:10:00Z", delivered_by: "ana", has_signature: true },
      });
      return route.fulfill({ status: 201, json: productionDetail(order) });
    }
    return route.fulfill({ json: productionDetail(order) });
  });
  await page.route("**/api/orders**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/orders/companies") return route.fulfill({ json: { items: [{ id: 30, name: "FLOTA ANDINA SAS" }] } });
    if (url.pathname === "/api/orders/cities") return route.fulfill({ json: { items: ["PALMIRA"] } });
    const id = url.pathname.match(/^\/api\/orders\/(\d+)$/)?.[1];
    if (id) {
      const order = orders.get(Number(id));
      if (!order) return route.fulfill({ status: 404, json: { error: { code: "not_found", message: "No encontramos el pedido." } } });
      if (request.method() === "DELETE") {
        writes.push({ method: "DELETE", path: url.pathname, body: null });
        orders.delete(order.id);
        return route.fulfill({ status: 204 });
      }
      if (request.method() === "PUT") {
        const body = request.postDataJSON() as { payment_method: string | null; lines: { id: number | null; plate_type: string }[] };
        writes.push({ method: "PUT", path: url.pathname, body });
        order.payment_method = body.payment_method as string;
        order.plates = body.lines.map((line) => ({ ...order.plates.find((plate) => plate.id === line.id)!, plate_type: line.plate_type }));
      }
      return route.fulfill({ json: order });
    }
    lists.push(url.searchParams);
    const q = (url.searchParams.get("q") ?? "").toUpperCase();
    const payment = url.searchParams.get("payment_method");
    const items = [...orders.values()]
      .map((o) => ({ ...summary(o.id, o.order_number, o.requested_by, o.payment_method), production_status: o.production_status }))
      .filter((o) => !q || o.order_number.includes(q) || (o.id === 42 && "ABC123".includes(q)))
      .filter((o) => !payment || o.payment_method === payment);
    return route.fulfill({ json: { items } });
  });
  return { lists, writes };
}

// POST /api/plate-lookups answers `answer` (ABC123 in ORDER_42, HMF922 in no
// order, by default); `bodies` records each request's multipart body.
async function stubLookup(page: Page, answer: { status: number; json: unknown } = { status: 200, json: LOOKUP }) {
  const bodies: string[] = [];
  await page.route("**/api/plate-lookups", (route) => {
    bodies.push(`${route.request().headers()["content-type"]}\n${route.request().postData() ?? ""}`);
    return route.fulfill(answer);
  });
  return bodies;
}

const LOOKUP = {
  items: [
    { plate_number: "ABC123", orders: [{ id: 42, order_number: "4127", order_date: "2026-12-01", customer: "TRANSITOS SAS", production_status: "delivered" }] },
    { plate_number: "HMF922", orders: [] },
  ],
};

// Drops a synthetic pedido on the lookup panel's zone, like orders-new.spec.ts.
async function dropPedido(page: Page) {
  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["%PDF-1.4 pedido"], "pedido-4130.pdf", { type: "application/pdf" }));
    return transfer;
  });
  await page.getByRole("button", { name: /Arrastra el pedido/ }).dispatchEvent("drop", { dataTransfer });
}

test.describe("a records.view user", () => {
  let lists: URLSearchParams[];

  test.beforeEach(async ({ page }) => {
    await signIn(page, VIEW);
    ({ lists } = await stubOrders(page));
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

    await page.getByRole("combobox", { name: "Empresa" }).click();
    await page.getByRole("option", { name: "FLOTA ANDINA SAS" }).click();
    await expect(page).toHaveURL(/company=30/);
    await expect.poll(() => lists.at(-1)!.get("company_id")).toBe("30");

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

  test("an old order URL and the old edit page open its panel on /orders", async ({ page }) => {
    for (const old of ["/records/42", "/records/42/edit"]) {
      await page.goto(old);
      await expect(page).toHaveURL(/\/orders\?order=42$/);
      const panel = page.getByRole("dialog", { name: "Pedido 4127" });
      await expect(panel).toBeVisible();
      // records.view alone reads the order: no Editar, Entregar or Eliminar pedido.
      await expect(panel.getByRole("button", { name: "Editar" })).toHaveCount(0);
      await expect(panel.getByRole("button", { name: "Eliminar pedido" })).toHaveCount(0);
    }
  });

  test("Buscar por archivo looks up a pedido's plates, and an order opened from it comes back to the result", async ({ page }) => {
    const bodies = await stubLookup(page);
    await page.goto("/orders");
    await expect(page.getByRole("table", { name: "Pedidos" })).toContainText("MARIA LOPEZ");
    await page.getByRole("button", { name: "Buscar por archivo" }).click();
    const lookup = page.getByRole("dialog", { name: "Buscar por archivo" });
    await expect(lookup).toBeVisible();
    await expect(page).toHaveURL(/\/orders\?lookup=1$/);

    await dropPedido(page);
    await expect(lookup).toContainText("Se revisaron 2 placas de pedido-4130.pdf.");
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatch(/^multipart\/form-data; boundary=/);
    expect(bodies[0]).toContain('name="file"; filename="pedido-4130.pdf"');
    const rows = lookup.getByRole("table", { name: "Placas del archivo" }).getByRole("row");
    await expect(rows.filter({ hasText: "ABC123" }).getByRole("button", { name: "Pedido 4127" })).toBeVisible();
    await expect(rows.filter({ hasText: "ABC123" })).toContainText("01/12/2026");
    await expect(rows.filter({ hasText: "ABC123" })).toContainText("TRANSITOS SAS");
    await expect(rows.filter({ hasText: "ABC123" })).toContainText("Entregada");
    await expect(rows.filter({ hasText: "HMF922" })).toContainText("Sin pedido");

    await lookup.getByRole("button", { name: "Pedido 4127" }).click();
    const order = page.getByRole("dialog", { name: "Pedido 4127" });
    await expect(order).toBeVisible();
    await expect(lookup).toBeHidden();
    await expect(page).toHaveURL(/order=42/);
    await page.keyboard.press("Escape");
    await expect(order).toBeHidden();
    await expect(lookup).toBeVisible();
    await expect(lookup).toContainText("Se revisaron 2 placas de pedido-4130.pdf.");
    await expect(page).toHaveURL(/\/orders\?lookup=1$/);
  });

  test("Buscar por archivo shows the API's message for a file it can't read", async ({ page }) => {
    const message = "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx).";
    await stubLookup(page, { status: 400, json: { error: { code: "invalid_file", message } } });
    await page.goto("/orders?lookup=1");
    const lookup = page.getByRole("dialog", { name: "Buscar por archivo" });
    await dropPedido(page);
    await expect(lookup.getByRole("alert")).toHaveText(message);
    await expect(lookup.getByRole("table")).toHaveCount(0);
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

test.describe("an admin", () => {
  let writes: Write[];

  test.beforeEach(async ({ page }) => {
    await signIn(page, ADMIN);
    ({ writes } = await stubOrders(page));
  });

  test("edits the payment method and a plate's type, and sees them in the list and the panel", async ({ page }) => {
    await page.goto("/orders?order=42");
    const panel = page.getByRole("dialog", { name: "Pedido 4127" });
    await panel.getByRole("button", { name: "Editar" }).click();
    const form = panel.getByRole("form", { name: "Editar el pedido 4127" });
    await form.getByRole("combobox", { name: "Forma de pago" }).click();
    await page.getByRole("option", { name: "TRANSFERENCIA" }).click();
    await form.getByRole("combobox", { name: "Tipo", exact: true }).click();
    await page.getByRole("option", { name: "CARRO PÚBLICO", exact: true }).click();
    await panel.getByRole("button", { name: "Guardar cambios" }).click();

    await expect(page.getByText("Pedido 4127 guardado")).toBeVisible();
    await expect(form).toBeHidden();
    await expect(panel).toContainText("CARRO PÚBLICO");
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      method: "PUT",
      path: "/api/orders/42",
      body: { order_number: "4127", payment_method: "TRANSFERENCIA", lines: [{ id: 1, plate_type: "CARRO PÚBLICO", unit_price: null }] },
    });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("table", { name: "Pedidos" }).getByRole("row", { name: /4127/ })).toContainText("TRANSFERENCIA");
  });

  test("deletes an order after a confirmation that names it and its plates", async ({ page }) => {
    await page.goto("/orders?order=42");
    const panel = page.getByRole("dialog", { name: "Pedido 4127" });
    await panel.getByRole("button", { name: "Eliminar pedido" }).click();
    const confirm = page.getByRole("alertdialog", { name: "¿Eliminar el pedido 4127?" });
    await expect(confirm).toContainText("Se eliminará el pedido 4127 con su placa.");
    await confirm.getByRole("button", { name: "Eliminar pedido" }).click();

    await expect(page.getByText("Pedido 4127 eliminado")).toBeVisible();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(/\/orders$/);
    const table = page.getByRole("table", { name: "Pedidos" });
    await expect(table).toContainText("MARIA LOPEZ");
    await expect(table).not.toContainText("TRANSITOS SAS");
    expect(writes).toEqual([{ method: "DELETE", path: "/api/orders/42", body: null }]);
  });

  test("delivers a ready order from its panel and sees the signed delivery", async ({ page }) => {
    await page.goto("/orders?order=43");
    const panel = page.getByRole("dialog", { name: "Pedido 4128", exact: true });
    await panel.getByRole("button", { name: "Entregar" }).click();
    const delivery = page.getByRole("dialog", { name: "Entregar pedido 4128" });
    await expect(delivery).toBeVisible();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(/order=43/);
    await delivery.getByLabel("Nombre de quien recibe").fill("JUAN PEREZ");
    const pad = delivery.getByRole("img", { name: "Firma de quien recibe" });
    const box = (await pad.boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    for (const [x, y] of [[0.3, 0.3], [0.5, 0.7], [0.8, 0.4]]) {
      await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 4 });
    }
    await page.mouse.up();
    await delivery.getByRole("button", { name: "Confirmar entrega" }).click();

    await expect(delivery).toBeHidden();
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Entrega" })).toBeVisible();
    await expect(panel.getByRole("img", { name: "Firma de JUAN PEREZ" })).toBeVisible();
    await expect(panel).toContainText("Entregada");
    await expect(panel.getByRole("button", { name: "Entregar" })).toHaveCount(0);
    expect(writes).toEqual([{ method: "POST", path: "/api/production-orders/43/delivery", body: null }]);
  });
});

test("a user without records.view sees Sin permiso and no Pedidos in the palette", async ({ page }) => {
  await signIn(page, ["inventory.manage"]);
  const { lists } = await stubOrders(page);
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

    test(`the panel in edit mode has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, ADMIN);
      await stubOrders(page);
      await page.goto("/orders?order=42");
      const panel = page.getByRole("dialog", { name: "Pedido 4127" });
      await panel.getByRole("button", { name: "Editar" }).click();
      await expect(panel.getByRole("form", { name: "Editar el pedido 4127" })).toBeVisible();
      await panel.getByRole("button", { name: "Agregar placa" }).click();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });

    test(`the lookup panel with a result has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, VIEW);
      await stubOrders(page);
      await stubLookup(page);
      await page.goto("/orders?lookup=1");
      const lookup = page.getByRole("dialog", { name: "Buscar por archivo" });
      await expect(lookup).toBeVisible();
      await dropPedido(page);
      await expect(lookup).toContainText("Se revisaron 2 placas de pedido-4130.pdf.");
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });

    test(`the delete confirmation has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, ADMIN);
      await stubOrders(page);
      await page.goto("/orders?order=42");
      await page.getByRole("dialog", { name: "Pedido 4127" }).getByRole("button", { name: "Eliminar pedido" }).click();
      await expect(page.getByRole("alertdialog", { name: "¿Eliminar el pedido 4127?" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
