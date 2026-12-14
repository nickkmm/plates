import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, test, type Page, type Route } from "@playwright/test";

// The production board on next dev, with the session and
// /api/production-orders stubbed by an in-memory store that applies the
// steps like the API (a stale expected_status is a 409). Behind the proxy it
// is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the production spec stubs the API and runs on next dev only");

type Plate = { plate_number: string | null; plate_type: string };
type Order = { id: number; order_number: string; customer: string; plates: Plate[]; delivery_date: string | null; has_declaration: boolean; status: string };
type Post = { path: string; body: unknown };

const STEPS = ["pending", "in_progress", "ready", "delivered"];
const MANAGE = ["production.view", "production.manage"];

function seed(): Order[] {
  const plate = (plate_number: string | null, plate_type = "CARRO PARTICULAR") => ({ plate_number, plate_type });
  return [
    { id: 1, order_number: "8001", customer: "TRANSITOS SAS", plates: [plate("ABC123")], delivery_date: "2020-01-10", has_declaration: true, status: "pending" },
    { id: 2, order_number: "8002", customer: "MARIA LOPEZ", plates: [plate("XYZ98D", "MOTO PARTICULAR"), plate(null, "REMOLQUE")], delivery_date: null, has_declaration: false, status: "pending" },
    { id: 3, order_number: "8003", customer: "GESTORES DEL VALLE LTDA", plates: [plate("TAX123", "CARRO PÚBLICO")], delivery_date: "2099-12-31", has_declaration: false, status: "ready" },
    { id: 4, order_number: "8004", customer: "PTO.V", plates: [plate("R12345", "REMOLQUE"), plate("DEF456"), plate("GHI789"), plate("JKL012")], delivery_date: null, has_declaration: false, status: "delivered" },
  ];
}

function detail(order: Order) {
  return {
    ...order,
    order_date: "2026-12-01",
    client_order_number: null,
    tracking_number: null,
    notes: null,
    received_by: null,
    status_changed_at: null,
    plates: order.plates.map((plate, index) => ({
      ...plate, id: order.id * 10 + index, plate_to: null, quantity: 1, city: null, reason: null, vehicle_brand: null,
      is_voided: false, is_plate_annulled: false, is_batch_replacement: false,
    })),
    events: [],
    declaration_ids: [],
    delivery: null,
  };
}

async function signIn(page: Page, permissions: string[]) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["production"] }, permissions } }),
  );
  await page.route("**/api/auth/refresh", (route) =>
    route.fulfill({ status: 401, json: { error: { code: "not_authenticated", message: "Inicia sesión." } } }),
  );
}

// Every POST is recorded in `posts`; the store survives a reload.
async function stubOrders(page: Page) {
  const orders = seed();
  const posts: Post[] = [];
  await page.route("**/api/production-orders**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const [, id, action] = url.pathname.match(/^\/api\/production-orders(?:\/(\d+))?(?:\/(events|delivery))?$/) ?? [];
    if (!id) {
      const q = (url.searchParams.get("q") ?? "").toUpperCase();
      const customer = (url.searchParams.get("customer") ?? "").toUpperCase();
      const items = orders
        .filter((o) => !q || o.order_number.includes(q) || o.plates.some((p) => (p.plate_number ?? "").includes(q)))
        .filter((o) => !customer || o.customer.includes(customer))
        .map((o) => ({ ...o, status_changed_at: null }));
      return route.fulfill({ json: { items } });
    }
    const order = orders.find((o) => o.id === Number(id))!;
    if (!action) return route.fulfill({ json: detail(order) });
    if (action === "delivery") {
      posts.push({ path: url.pathname, body: null });
      order.status = "delivered";
      return route.fulfill({ status: 201, json: detail(order) });
    }
    const body = request.postDataJSON() as { type: string; expected_status: string };
    posts.push({ path: url.pathname, body });
    if (body.expected_status !== order.status) {
      return route.fulfill({
        status: 409,
        json: { error: { code: "status_changed", message: "El estado de la orden cambió mientras tanto.", current_status: order.status } },
      });
    }
    order.status = STEPS[STEPS.indexOf(order.status) + (body.type === "advance" ? 1 : -1)];
    return route.fulfill({ json: detail(order) });
  });
  return posts;
}

function column(page: Page, name: string) {
  return page.getByRole("region", { name });
}

function card(scope: Page | Locator, number: string) {
  return scope.getByRole("article", { name: `Pedido ${number}` });
}

// The keyboard drag of dnd-kit: pick the card up, one column per arrow, drop.
async function keyboardDrag(page: Page, number: string, arrow: "ArrowRight" | "ArrowLeft") {
  await page.getByRole("button", { name: `Mover pedido ${number}` }).focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(100);
  await page.keyboard.press(arrow);
  await page.waitForTimeout(100);
  await page.keyboard.press("Space");
}

async function sign(page: Page) {
  const pad = page.getByRole("img", { name: "Firma de quien recibe" });
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  for (const [x, y] of [[0.3, 0.3], [0.5, 0.7], [0.8, 0.4]]) {
    await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 4 });
  }
  await page.mouse.up();
}

test.describe("a production.manage user", () => {
  let posts: Post[];

  test.beforeEach(async ({ page }) => {
    await signIn(page, [...MANAGE, "production.deliver"]);
    posts = await stubOrders(page);
  });

  test("advances a card with the button and Deshacer returns it", async ({ page }) => {
    await page.goto("/production");
    await card(column(page, "Por realizar"), "8001").getByRole("button", { name: "Empezar realización" }).click();
    await expect(card(column(page, "En realización"), "8001")).toBeVisible();
    await expect(page.getByText("Pedido 8001 pasó a En realización")).toBeVisible();
    expect(posts.at(-1)?.body).toEqual({ type: "advance", expected_status: "pending" });

    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(card(column(page, "Por realizar"), "8001")).toBeVisible();
    expect(posts.at(-1)?.body).toEqual({ type: "undo", expected_status: "in_progress" });
  });

  test("advances a card by dragging it and Deshacer returns it", async ({ page }) => {
    await page.goto("/production");
    await expect(card(column(page, "Por realizar"), "8002")).toBeVisible();
    await keyboardDrag(page, "8002", "ArrowRight");
    await expect(card(column(page, "En realización"), "8002")).toBeVisible();
    expect(posts.at(-1)?.body).toEqual({ type: "advance", expected_status: "pending" });

    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(card(column(page, "Por realizar"), "8002")).toBeVisible();
  });

  test("drags a card back with the mouse, and the menu steps back too", async ({ page }) => {
    await page.goto("/production");
    await card(column(page, "Por realizar"), "8001").getByRole("button", { name: "Empezar realización" }).click();
    await expect(card(column(page, "En realización"), "8001")).toBeVisible();

    await page.getByRole("button", { name: "Ver acciones del pedido 8001" }).click();
    await page.getByRole("menuitem", { name: "Devolver a Por realizar" }).click();
    await expect(card(column(page, "Por realizar"), "8001")).toBeVisible();
    expect(posts.at(-1)?.body).toEqual({ type: "undo", expected_status: "in_progress" });

    const from = (await card(page, "8002").boundingBox())!;
    const to = (await column(page, "En realización").boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 12 });
    await page.mouse.up();
    await expect(card(column(page, "En realización"), "8002")).toBeVisible();
  });

  test("delivers from Lista para entregar with a signature, and Deshacer undoes the delivery", async ({ page }) => {
    await page.goto("/production");
    await card(page, "8003").getByRole("button", { name: "Entregar" }).click();
    const panel = page.getByRole("dialog", { name: "Entregar pedido 8003" });
    await expect(panel).toBeVisible();
    await panel.getByLabel("Nombre de quien recibe").fill("JUAN PEREZ");
    await sign(page);
    await panel.getByRole("button", { name: "Confirmar entrega" }).click();

    await expect(panel).toBeHidden();
    await expect(card(column(page, "Entregada"), "8003")).toBeVisible();
    expect(posts.filter((post) => post.path.endsWith("/events"))).toEqual([]);

    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(card(column(page, "Lista para entregar"), "8003")).toBeVisible();
    expect(posts.at(-1)).toEqual({ path: "/api/production-orders/3/events", body: { type: "undo", expected_status: "delivered" } });
  });

  test("dragging a ready card to Entregada opens the delivery panel and posts no advance", async ({ page }) => {
    await page.goto("/production");
    await expect(card(column(page, "Lista para entregar"), "8003")).toBeVisible();
    await keyboardDrag(page, "8003", "ArrowRight");
    await expect(page.getByRole("dialog", { name: "Entregar pedido 8003" })).toBeVisible();
    expect(posts).toEqual([]);
  });

  test("voiding a delivery asks first", async ({ page }) => {
    await page.goto("/production");
    await page.getByRole("button", { name: "Ver acciones del pedido 8004" }).click();
    await page.getByRole("menuitem", { name: "Devolver a Lista para entregar" }).click();
    const confirm = page.getByRole("alertdialog", { name: "¿Anular la entrega del pedido 8004?" });
    await expect(confirm).toBeVisible();
    expect(posts).toEqual([]);
    await confirm.getByRole("button", { name: "Anular entrega" }).click();
    await expect(card(column(page, "Lista para entregar"), "8004")).toBeVisible();
    await expect(page.getByText("Pedido 8004 pasó a Lista para entregar")).toBeVisible();
    await expect(page.getByRole("button", { name: "Deshacer" })).toHaveCount(0);
  });
});

test("a production.view-only user sees the board with no moves", async ({ page }) => {
  await signIn(page, ["production.view"]);
  await stubOrders(page);
  await page.goto("/production");
  await expect(card(page, "8001")).toBeVisible();
  await expect(page.getByRole("main").getByRole("article").getByRole("button")).toHaveCount(0);
});

test.describe("the URL state", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, MANAGE);
    await stubOrders(page);
  });

  test("the list view shows the table and survives a reload", async ({ page }) => {
    await page.goto("/production?view=list");
    const table = page.getByRole("table", { name: "Pedidos en producción" });
    await expect(table).toContainText("GESTORES DEL VALLE LTDA");
    await page.reload();
    await expect(table).toContainText("8004");
  });

  test("the wall display hides the shell and Salir de pantalla grande returns", async ({ page }) => {
    await page.goto("/production");
    await page.getByRole("button", { name: "Pantalla grande" }).click();
    await expect(page).toHaveURL(/display=wall/);
    await page.reload();
    const wall = page.getByRole("dialog", { name: "Producción" });
    await expect(card(wall, "8001")).toBeVisible();
    await expect(wall.getByRole("button", { name: "Mover pedido 8001" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Principal" })).not.toBeInViewport();
    await wall.getByRole("button", { name: "Salir de pantalla grande" }).click();
    await expect(page).not.toHaveURL(/display=wall/);
    await expect(wall).toBeHidden();
  });

  test("the filters go to the URL and survive a reload", async ({ page }) => {
    await page.goto("/production");
    await page.getByRole("searchbox", { name: "Buscar por N.º de pedido o placa" }).fill("8003");
    await expect(page).toHaveURL(/q=8003/);
    await expect(card(page, "8001")).toHaveCount(0);
    await page.getByRole("button", { name: "Filtros", exact: true }).click();
    await page.getByLabel("Cliente").fill("gestores");
    await expect(page).toHaveURL(/customer=gestores/);
    await page.getByRole("button", { name: /^Fecha de entrega/ }).click();
    await page.getByRole("button", { name: "Esta semana" }).click();
    await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);

    await page.reload();
    await expect(page.getByRole("searchbox", { name: "Buscar por N.º de pedido o placa" })).toHaveValue("8003");
    await expect(page.getByLabel("Cliente")).toHaveValue("gestores");
    await expect(card(page, "8003")).toBeVisible();
    await page.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(page).toHaveURL(/\/production$/);
    await expect(card(page, "8001")).toBeVisible();
  });
});

test.describe("at 375px", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("the columns scroll and the page never scrolls sideways", async ({ page }) => {
    await signIn(page, MANAGE);
    await stubOrders(page);
    await page.goto("/production");
    await expect(card(page, "8001")).toBeVisible();
    const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scroll).toBeLessThanOrEqual(client);
    await expect(column(page, "Entregada")).toBeAttached();
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the board and the list have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, MANAGE);
      await stubOrders(page);
      await page.goto("/production");
      await expect(card(page, "8004")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.goto("/production?view=list&display=wall");
      await expect(card(page.getByRole("dialog", { name: "Producción" }), "8001")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.goto("/production?view=list");
      await expect(page.getByRole("table", { name: "Pedidos en producción" })).toContainText("8001");
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
