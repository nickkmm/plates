import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The point of sale on next dev, with the session and the API stubbed by an
// in-memory store that answers like app/orders/service.py where the screen
// depends on it. Behind the proxy it is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the orders spec stubs the API and runs on next dev only");

type Line = { line_type: string; plate_type: string; plate_number: string | null; city: string | null; quantity: number };
type Body = {
  order_number: string;
  order_date: string;
  requested_by: string;
  customer: Record<string, string | null>;
  lines: Line[];
  confirm_order_duplicate: boolean;
  confirm_duplicate: boolean;
  replace: boolean;
};
type SavedOrder = { id: number; order_number: string; order_date: string; customer: string; plates: string[]; plate_count: number };

const PERMISSIONS = ["orders.capture", "records.view", "customers.manage"];
const DRAFT_KEY = "orders.draft";
const MARIA = {
  id: 12, name: "MARIA LOPEZ", type: "CLIENTE", document_type: "CÉDULA", document_number: "1020304050",
  document_relation: null, phone: "3001112233", email: null, address: null, neighborhood: null, municipality: null,
};

function error(route: Route, status: number, code: string, message: string, details: object = {}) {
  return route.fulfill({ status, json: { error: { code, message, ...details } } });
}

async function signIn(page: Page, { id = 1, permissions = PERMISSIONS } = {}) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id, username: "ana", roles: ["point_of_sale"] }, permissions } }),
  );
  await page.route("**/api/auth/refresh", (route) => error(route, 401, "not_authenticated", "Inicia sesión."));
  await page.route("**/api/auth/logout", (route) => route.fulfill({ status: 204 }));
}

// What each test sees: the saved orders, every POST body, and `refuse`, which
// answers the next POST instead of the store.
async function stubApi(page: Page) {
  const orders: SavedOrder[] = [
    { id: 41, order_number: "4127", order_date: "2026-05-04", customer: "PTO.V", plates: ["KWD91G"], plate_count: 3 },
  ];
  const posts: Body[] = [];
  const api = { orders, posts, refuse: null as ((route: Route) => Promise<void>) | null };
  const named = ({ id, order_number, order_date, customer }: SavedOrder) => ({ id, order_number, order_date, customer });

  await page.route("**/api/orders/cities", (route) => route.fulfill({ json: { items: ["CALI", "PALMIRA", "CANDELARIA"] } }));
  await page.route("**/api/plate-type-prices", (route) =>
    route.fulfill({
      json: {
        items: [
          { plate_type: "MOTO PARTICULAR", unit_price: 35000, updated_at: null },
          { plate_type: "CARRO PARTICULAR", unit_price: 60000, updated_at: null },
          { plate_type: "ORNAMENTAL", unit_price: null, updated_at: null },
        ],
      },
    }),
  );
  await page.route("**/api/customers**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/12")) return route.fulfill({ json: MARIA });
    const q = (url.searchParams.get("q") ?? "").toUpperCase();
    return route.fulfill({ json: { items: MARIA.name.includes(q) ? [MARIA] : [] } });
  });
  await page.route(/\/api\/orders(\?.*)?$/, async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      const params = new URL(request.url()).searchParams;
      const [plate, number] = [params.get("plate_number"), params.get("order_number")];
      const items = orders
        .filter((order) => (!plate || order.plates.includes(plate)) && (!number || order.order_number === number))
        .map((order) => ({
          ...named(order), payment_method: "EFECTIVO", step: "Registrado", plate_count: order.plate_count, delivered_at: null,
        }));
      return route.fulfill({ json: { items } });
    }
    const body = request.postDataJSON() as Body;
    posts.push(body);
    if (api.refuse) {
      const refuse = api.refuse;
      api.refuse = null;
      return refuse(route);
    }
    const sameNumber = orders.filter((order) => order.order_number === body.order_number);
    if (sameNumber.length > 0 && !body.confirm_order_duplicate && !body.replace) {
      const message = `Ya existe un pedido con el número ${body.order_number}.`;
      return error(route, 409, "order_number_exists", message, { orders: sameNumber.map(named) });
    }
    const plates = body.lines.flatMap((line) => line.plate_number ?? []);
    const repeated = plates
      .map((plate) => ({ plate_number: plate, orders: orders.filter((order) => order.plates.includes(plate)).map(named) }))
      .filter((plate) => plate.orders.length > 0);
    if (repeated.length > 0 && !body.confirm_duplicate && !body.replace) {
      return error(route, 409, "duplicate_plates", "Hay placas que ya existen.", { plates: repeated });
    }
    if (body.replace) orders.splice(0, orders.length, ...orders.filter((order) => !sameNumber.includes(order)));
    const saved = {
      id: 100 + posts.length, order_number: body.order_number, order_date: body.order_date,
      customer: body.requested_by.toUpperCase(), plates, plate_count: body.lines.reduce((sum, line) => sum + line.quantity, 0),
    };
    orders.push(saved);
    return route.fulfill({ status: 201, json: named(saved) });
  });
  return api;
}

async function choose(page: Page, label: string, option: string, index = 0) {
  await page.getByRole("combobox", { name: label }).nth(index).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function chooseMaria(page: Page) {
  await page.getByRole("combobox", { name: "Cliente", exact: true }).click();
  await page.getByPlaceholder("Nombre o documento").fill("maria");
  await page.getByRole("option", { name: /MARIA LOPEZ/ }).click();
  await expect(page.getByLabel("N.º de documento")).toHaveValue("1020304050");
}

async function fillOrder(page: Page, { number = "598", plate = "ABC12D" } = {}) {
  await page.getByLabel("N.º de pedido").fill(number);
  await choose(page, "Forma de pago", "EFECTIVO");
  await chooseMaria(page);
  await page.getByLabel("Placa", { exact: true }).fill(plate);
}

const save = (page: Page) => page.getByRole("button", { name: "Guardar pedido" }).filter({ visible: true });
const storedDraft = (page: Page) => page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY);
const open = async (page: Page) => {
  await page.goto("/orders/new");
  await expect(page.getByRole("heading", { name: "Nuevo pedido" })).toBeVisible();
};

test("an order with a new customer and two lines is saved, and the form starts again blank", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);

  await page.getByLabel("N.º de pedido").fill("598");
  await choose(page, "Forma de pago", "EFECTIVO");
  await page.getByRole("combobox", { name: "Cliente", exact: true }).click();
  await page.getByPlaceholder("Nombre o documento").fill("Luis Pérez");
  await page.getByRole("option", { name: 'Crear cliente nuevo "Luis Pérez"' }).click();
  await expect(page.getByLabel("Nombre")).toHaveValue("Luis Pérez");
  await choose(page, "Tipo de documento", "CÉDULA");
  await page.getByLabel("N.º de documento").fill("94500111");
  await page.getByLabel("Placa", { exact: true }).fill("abc12d");
  await page.getByRole("button", { name: "Agregar placa" }).click();
  await choose(page, "Tipo de placa", "CARRO PARTICULAR", 1);
  await page.getByLabel("Placa", { exact: true }).nth(1).fill("hmf922");
  await page.getByRole("combobox", { name: "Ciudad" }).nth(1).fill("cal");
  await page.getByRole("option", { name: "CALI" }).click();
  const summary = page.getByRole("complementary", { name: "Resumen del pedido" });
  await expect(summary).toContainText("95.000");
  await expect(summary.getByText("2 placas")).toBeVisible();
  await save(page).click();

  await expect(page.getByText("Pedido 598 guardado")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver pedido" })).toHaveAttribute("href", "/orders?order=101");
  expect(api.posts).toHaveLength(1);
  expect(api.posts[0].customer.document_number).toBe("94500111");
  expect(api.posts[0].lines.map((line) => [line.plate_number, line.city])).toEqual([["ABC12D", "COLOMBIA"], ["HMF922", "CALI"]]);
  const listed = await page.evaluate(async () => (await fetch("/api/orders?order_number=598")).json());
  expect(listed.items).toHaveLength(1);
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("");
  await expect(page.getByLabel("N.º de pedido")).toBeFocused();
  await expect(page.getByLabel("Placa", { exact: true })).toHaveCount(1);
  await page.reload();
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("");
  expect(await storedDraft(page)).toBeNull();
});

test("an existing plate and order number warn while typing, and the plate is saved once confirmed", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);

  await page.getByLabel("N.º de pedido").fill("4127");
  await expect(page.getByLabel("N.º de pedido")).toHaveAccessibleDescription(/Ya está en el pedido 4127/);
  await fillOrder(page, { plate: "KWD91G" });
  await expect(page.getByText("Ya está en el pedido 4127")).toHaveCount(1);
  await expect(page.getByLabel("Placa", { exact: true })).toHaveAccessibleDescription(/Ya está en el pedido 4127/);
  const link = page.getByRole("link", { name: /4127/ });
  await expect(link).toHaveAttribute("href", "/orders?order=41");
  await expect(link).toHaveAttribute("target", "_blank");
  await save(page).click();

  const dialog = page.getByRole("alertdialog", { name: "Esta placa ya existe" });
  await expect(dialog).toContainText("KWD91G");
  await dialog.getByRole("button", { name: "Guardar de todas formas" }).click();
  await expect(page.getByText("Pedido 598 guardado")).toBeVisible();
  expect(api.posts.at(-1)).toMatchObject({ confirm_duplicate: true, confirm_order_duplicate: false });
});

test("cancelling a conflict forgets what was confirmed; confirming both sends both flags", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);
  await fillOrder(page, { number: "4127", plate: "KWD91G" });

  const byNumber = page.getByRole("alertdialog", { name: "Ya existe el pedido 4127" });
  const byPlate = page.getByRole("alertdialog", { name: "Esta placa ya existe" });
  await save(page).click();
  await byNumber.getByRole("button", { name: "Guardar de todas formas" }).click();
  await byPlate.getByRole("button", { name: "Cancelar" }).click();
  await expect(save(page)).toBeFocused();

  await save(page).click();
  await byNumber.getByRole("button", { name: "Guardar de todas formas" }).click();
  await byPlate.getByRole("button", { name: "Guardar de todas formas" }).click();
  await expect(page.getByText("Pedido 4127 guardado")).toBeVisible();
  expect(api.posts.at(-1)).toMatchObject({ confirm_order_duplicate: true, confirm_duplicate: true, replace: false });
});

test("Reemplazar counts the plates it deletes first, and a delivered order keeps the form", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);
  await fillOrder(page, { number: "4127" });
  const replace = async () => {
    await save(page).click();
    await page.getByRole("button", { name: "Reemplazar" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Reemplazar el pedido 4127" });
    await expect(dialog).toContainText("el pedido 4127 de PTO.V del 04/05/2026, con 3 placas");
    expect(api.posts.every((body) => !body.replace)).toBe(true);
    return dialog.getByRole("button", { name: "Reemplazar pedido" });
  };

  const confirm = await replace();
  const message = "El pedido 4127 ya se entregó y no se puede reemplazar.";
  api.refuse = (route) => error(route, 409, "order_delivered", message);
  await confirm.click();
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByLabel("Placa", { exact: true })).toHaveValue("ABC12D");
  api.posts.length = 0;

  await (await replace()).click();
  await expect(page.getByText("Pedido 4127 reemplazado")).toBeVisible();
  expect(api.posts.at(-1)?.replace).toBe(true);
});

test("the draft survives a reload, and is gone after discarding it, for another user and after logging out", async ({ page }) => {
  await signIn(page);
  await stubApi(page);
  await open(page);
  const number = page.getByLabel("N.º de pedido");
  await fillOrder(page);
  // At once: leaving the page flushes what the debounce still holds.
  await page.reload();
  await expect(number).toHaveValue("598");
  await expect(page.getByLabel("Placa", { exact: true })).toHaveValue("ABC12D");
  await expect(page.getByLabel("N.º de documento")).toHaveValue("1020304050");

  await page.getByRole("button", { name: "Descartar borrador" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Descartar borrador" }).click();
  await expect(number).toHaveValue("");
  await page.reload();
  await expect(number).toHaveValue("");

  await number.fill("700");
  await expect.poll(() => storedDraft(page)).toContain("700");
  await signIn(page, { id: 2 });
  await page.reload();
  await expect(number).toHaveValue("");
  expect(await storedDraft(page)).toBeNull();

  await number.fill("701");
  await page.route("**/login", (route) => route.fulfill({ contentType: "text/html", body: "<h1>Login</h1>" }));
  await page.getByRole("button", { name: /ana/ }).click();
  await page.getByRole("menuitem", { name: "Cerrar sesión" }).click();
  await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
  expect(await storedDraft(page)).toBeNull();
});

test("the shortcuts save once, add lines and open the customer search", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);
  const plates = page.getByLabel("Placa", { exact: true });
  const search = page.getByPlaceholder("Nombre o documento");

  await page.getByLabel("Guía").fill("");
  await page.getByLabel("Guía").press("/");
  await expect(page.getByLabel("Guía")).toHaveValue("/");
  await expect(search).toHaveCount(0);
  await page.getByRole("button", { name: "Agregar placa" }).focus();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");

  await fillOrder(page);
  await plates.first().press("Enter");
  await expect(plates).toHaveCount(2);
  await expect(plates.nth(1)).toBeFocused();
  await page.keyboard.press("Alt+KeyN");
  await expect(plates).toHaveCount(3);
  await expect(plates.nth(2)).toBeFocused();
  // Choosing a city from the open list doesn't add a line.
  await page.getByRole("combobox", { name: "Ciudad" }).nth(2).fill("pal");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "Ciudad" }).nth(2)).toHaveValue("PALMIRA");
  await expect(plates).toHaveCount(3);
  await page.getByRole("button", { name: "Quitar línea 3" }).click();
  await expect(plates.nth(1)).toBeFocused();

  await page.keyboard.press("Control+Enter");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText("Pedido 598 guardado")).toBeVisible();
  expect(api.posts).toHaveLength(1);
});

test("a save with missing data says so under each field and focuses the first", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);

  await save(page).click();
  await expect(page.getByLabel("N.º de pedido")).toBeFocused();
  await expect(page.getByLabel("N.º de pedido")).toHaveAccessibleDescription("Escribe el número del pedido.");
  await expect(page.getByText("Elige una forma de pago.")).toBeVisible();
  await expect(page.getByText("Elige un cliente o crea uno nuevo.")).toBeVisible();
  await page.getByLabel("N.º de pedido").fill("1");
  await expect(page.getByText("Escribe el número del pedido.")).toHaveCount(0);
  expect(api.posts).toHaveLength(0);
});

test("a network error and a 400 on the second line keep everything typed", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);
  await fillOrder(page);
  await page.keyboard.press("Alt+KeyN");
  await page.getByLabel("Placa", { exact: true }).nth(1).fill("XYZ98");

  api.refuse = (route) => route.abort();
  await save(page).click();
  await expect(page.locator("#order-banner")).toBeFocused();
  await expect(page.getByLabel("Placa", { exact: true }).nth(1)).toHaveValue("XYZ98");

  const message = "Elige la ciudad de la línea 2.";
  api.refuse = (route) => error(route, 400, "validation", message, { fields: { "lines.1.city": message } });
  await save(page).click();
  const city = page.getByRole("group", { name: "Línea 2" }).getByRole("combobox", { name: "Ciudad" });
  await expect(city).toHaveAccessibleDescription(message);
  await expect(city).toBeFocused();
  await expect(page.locator("#order-banner")).toHaveCount(0);
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("598");
  await expect(page.getByLabel("Placa", { exact: true }).first()).toHaveValue("ABC12D");
});

test("without records.view the warning has no link, and without orders.capture there is no screen", async ({ page }) => {
  await signIn(page, { permissions: ["orders.capture"] });
  await stubApi(page);
  await open(page);
  await page.getByLabel("Placa", { exact: true }).fill("KWD91G");
  await expect(page.getByText("Ya está en el pedido 4127")).toBeVisible();
  await expect(page.getByRole("link", { name: /4127/ })).toHaveCount(0);

  await signIn(page, { permissions: ["records.view"] });
  await page.reload();
  await expect(page.getByText("Sin permiso para esta pantalla")).toBeVisible();
});

test("at 375px the page never scrolls sideways and the bottom bar never covers the focused field", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await signIn(page);
  await stubApi(page);
  await open(page);
  await fillOrder(page, { plate: "KWD91G" });
  await expect(page.getByText("Ya está en el pedido 4127")).toBeVisible();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBe(0);

  await page.getByLabel("N.º de pedido").focus();
  for (let step = 0; step < 30; step += 1) {
    await page.keyboard.press("Tab");
    const covered = await page.evaluate(() => {
      const field = document.activeElement;
      const bar = document.querySelector("[data-slot=save-bar]");
      if (!field?.matches("form input, form button") || !bar) return false;
      return field.getBoundingClientRect().bottom > bar.getBoundingClientRect().top;
    });
    expect(covered).toBe(false);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the filled form and an open dialog have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page);
      await stubApi(page);
      await open(page);
      await fillOrder(page, { number: "4127", plate: "KWD91G" });
      await expect(page.getByText("Ya está en el pedido 4127")).toHaveCount(2);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await save(page).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
