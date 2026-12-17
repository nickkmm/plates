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
    { id: 5, order_number: "8005", customer: "ANTIGUO SAS", plates: [plate("OLD111")], delivery_date: null, has_declaration: false, status: "delivered" },
  ];
}

// A 1x1 PNG for the signature and the declaration photos.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");

// Order 1 has a declaration with photos; order 4 a signed delivery; order 5
// one delivered before the signature existed.
function declarations(order: Order) {
  if (!order.has_declaration) return [];
  return [
    {
      id: 12, status: "approved", declarant_name: "MARIA LOPEZ", declarant_document_type: "CÉDULA",
      declarant_document_number: "1020304050", declarant_phone: "3001112233", has_id_front: true, has_id_back: true,
      cards: [
        {
          id: 31, plate_number: "ABC123", vehicle_type: "CARRO PARTICULAR", reason: "PÉRDIDA", is_loss: true, plate_quantity: 1,
          transit_license: "LIC-001", engine_number: "ENG1", chassis_number: "CHA1", registered_in: "CALI",
          vehicle_brand: "MAZDA", has_front: true, has_back: true, has_used_plates: false,
        },
      ],
    },
  ];
}

function delivery(order: Order) {
  if (order.status !== "delivered") return null;
  if (order.id === 5) {
    return { legacy: true, received_by_name: null, received_by_document: null, delivered_at: null, delivered_by: null, has_signature: false };
  }
  return { legacy: false, received_by_name: "JUAN PEREZ", received_by_document: "1012345678", delivered_at: "2026-12-01T20:15:00Z", delivered_by: "ana", has_signature: true };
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
      is_voided: false, is_plate_annulled: false, is_batch_replacement: false, material: "CARRO PARTICULAR",
    })),
    events: [],
    declaration_ids: order.has_declaration ? [12] : [],
    declarations: declarations(order),
    delivery: delivery(order),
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
  await page.route("**/api/declarations/**", (route) => route.fulfill({ contentType: "image/png", body: PNG }));
  await page.route("**/api/production-orders**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/delivery/signature")) return route.fulfill({ contentType: "image/png", body: PNG });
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

test.describe("the order panel", () => {
  test("a delivered order shows the signature and who received it; a legacy one says it has none", async ({ page }) => {
    await signIn(page, MANAGE);
    await stubOrders(page);
    await page.goto("/production?order=4");
    const panel = page.getByRole("dialog", { name: "Pedido 8004" });
    await expect(panel.getByText("JUAN PEREZ")).toBeVisible();
    const signature = panel.getByRole("img", { name: "Firma de quien recibió" });
    await expect(signature).toHaveAttribute("src", "/api/production-orders/4/delivery/signature");
    await expect.poll(() => signature.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

    await page.goto("/production?order=5");
    await expect(page.getByRole("dialog", { name: "Pedido 8005" }).getByText("Entregado sin firma (antes de la firma digital)")).toBeVisible();
  });

  test("a production.view user opens it from the card number and zooms a declaration photo", async ({ page }) => {
    await signIn(page, ["production.view"]);
    await stubOrders(page);
    await page.goto("/production?q=8001");
    await expect(card(page, "8001")).toBeVisible();
    await page.evaluate(() => Object.assign(window, { sameDocument: true }));
    await card(page, "8001").getByRole("link", { name: "N.º de pedido 8001" }).click();

    const panel = page.getByRole("dialog", { name: "Pedido 8001" });
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/q=8001&order=1|order=1&q=8001/);
    expect(await page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument)).toBe(true);
    await expect(panel.getByRole("heading", { name: "Declaración #12" })).toBeVisible();
    await expect(panel.getByRole("button", { name: /^(Empezar|Marcar|Entregar|Devolver)/ })).toHaveCount(0);
    await expect(panel.getByRole("link", { name: "Descargar PDF" })).toHaveCount(0);

    await panel.getByRole("button", { name: "Cédula, frente" }).click();
    const zoom = page.getByRole("dialog", { name: "Cédula, frente" });
    const photo = zoom.getByRole("img", { name: "Cédula, frente" });
    await expect(photo).toHaveAttribute("src", "/api/declarations/12/files/id_front");
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(zoom).toBeHidden();
    await expect(panel.getByRole("button", { name: "Cédula, frente" })).toBeFocused();
  });

  test("closing it removes order from the URL, and a reload reopens it", async ({ page }) => {
    await signIn(page, MANAGE);
    await stubOrders(page);
    await page.goto("/production?view=list&order=2");
    const panel = page.getByRole("dialog", { name: "Pedido 8002" });
    await expect(panel).toBeVisible();
    await page.reload();
    await expect(panel).toBeVisible();
    await panel.getByRole("button", { name: "Cerrar" }).click();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(/\/production\?view=list$/);

    await page.getByRole("table", { name: "Pedidos en producción" }).getByText("8003").click();
    await expect(page.getByRole("dialog", { name: "Pedido 8003" })).toBeVisible();
    await expect(page).toHaveURL(/order=3/);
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

    test(`the open order panel has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, MANAGE);
      await stubOrders(page);
      for (const [id, name] of [[1, "Pedido 8001"], [4, "Pedido 8004"]] as const) {
        await page.goto(`/production?order=${id}`);
        const panel = page.getByRole("dialog", { name });
        await expect(panel.getByRole("heading", { name: "Historial" })).toBeVisible();
        await page.waitForTimeout(300);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      }
    });
  });
}
