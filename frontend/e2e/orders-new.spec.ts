import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The point of sale on next dev, with the session and the API stubbed by an
// in-memory store that answers like app/orders/service.py where the screen
// depends on it. Behind the proxy it is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the orders spec stubs the API and runs on next dev only");

type Line = { line_type: string; plate_type: string; plate_number: string | null; city: string | null; quantity: number };
type Body = {
  order_number: string | null;
  order_date: string;
  requested_by: string;
  customer: Record<string, string | null>;
  lines: Line[];
  declaration_id: number | null;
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
  parent: null, members: [], billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
};
const COMPANY = {
  ...MARIA, id: 30, name: "FLOTA ANDINA SAS", type: "EMPRESA", document_type: "NIT", document_number: "900123456",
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

const NO_CUSTOMER = {
  type: null, document_type: null, document_number: null, document_relation: null,
  phone: null, email: null, address: null, neighborhood: null, municipality: null,
};
const HEADER = {
  order_date: null, order_number: null, requested_by: null, receipt_type: null, receipt_number: null,
  payment_method: null, tracking_number: null, client_order_number: null, delivery_date: null,
  payment_date: null, dispatched_by: null, received_by: null, notes: null,
};
const draftLine = (changes: object = {}) => ({
  line_type: "placa", plate_type: "MOTO PARTICULAR", plate_number: null, plate_to: null, quantity: 1,
  city: null, reason: null, vehicle_brand: null, unit_price: null, ...changes,
});

// What POST /api/order-drafts answers for the synthetic pedido (tests/pdf_fixtures.py).
function fileDraft(changes: object = {}) {
  return {
    header: { ...HEADER, order_number: "4130", order_date: "2026-05-10", requested_by: "MARIA LOPEZ", payment_method: "TRANSFERENCIA" },
    customer_id: 12, customer: NO_CUSTOMER,
    lines: [draftLine({ plate_number: "kwd 92g" }), draftLine({ plate_type: "CARRO PARTICULAR", plate_number: "HMF922", city: "CALI" })],
    notices: [], existing_orders: [], declaration_id: null, exempt_plates: [], ...changes,
  };
}

// Declaration #3: a stored customer, one plate that an order already holds.
const DECLARATION_DRAFT = {
  header: { ...HEADER, requested_by: "MARIA LOPEZ" },
  customer_id: 12, customer: NO_CUSTOMER,
  lines: [draftLine({ plate_number: "KWD91G", city: "COLOMBIA", reason: "DETERIORO" })],
  notices: [
    { field: "order_number", message: "Escribe el N.º de pedido." },
    { field: "payment_method", message: "Elige la forma de pago." },
  ],
  existing_orders: [], declaration_id: 3, exempt_plates: ["KWD91G"],
};

const ATTENDED = {
  code: "declaration_unusable",
  message: "La declaración #3 ya fue atendida por el pedido 4127. Abre ese pedido para revisarla.",
  attended_order: { id: 41, order_number: "4127" },
};

// What each test sees: the saved orders, every POST body, and `refuse`, which
// answers the next POST instead of the store. `draft` answers POST
// /api/order-drafts: a file gets `fileDraft()`, a declaration DECLARATION_DRAFT.
async function stubApi(page: Page, { lastNumber = null as number | null } = {}) {
  const orders: SavedOrder[] = [
    { id: 41, order_number: "4127", order_date: "2026-05-04", customer: "PTO.V", plates: ["KWD91G"], plate_count: 3 },
  ];
  const posts: Body[] = [];
  const drafts: string[] = [];
  const api = {
    orders, posts, drafts,
    refuse: null as ((route: Route) => Promise<void>) | null,
    draft: null as ((route: Route) => Promise<void>) | null,
  };

  await page.route("**/api/order-drafts", async (route) => {
    const request = route.request();
    const isFile = (request.headers()["content-type"] ?? "").startsWith("multipart/form-data");
    drafts.push(isFile ? "file" : String((request.postDataJSON() as { declaration_id: number }).declaration_id));
    if (api.draft) {
      const answer = api.draft;
      api.draft = null;
      return answer(route);
    }
    return route.fulfill({ json: isFile ? fileDraft() : DECLARATION_DRAFT });
  });
  const named = ({ id, order_number, order_date, customer }: SavedOrder) => ({ id, order_number, order_date, customer });

  await page.route("**/api/orders/settings", (route) =>
    route.fulfill({ json: { assigns_order_number: lastNumber !== null } }),
  );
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
    if (route.request().url().endsWith("/municipalities")) return route.fulfill({ json: { items: ["CALI", "PALMIRA"] } });
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/12")) return route.fulfill({ json: MARIA });
    const q = (url.searchParams.get("q") ?? "").toUpperCase();
    return route.fulfill({ json: { items: [MARIA, COMPANY].filter(({ name }) => name.includes(q)) } });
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
    // The save doesn't count the declaration's own plates as duplicates.
    const exempt = body.declaration_id === DECLARATION_DRAFT.declaration_id ? DECLARATION_DRAFT.exempt_plates : [];
    const repeated = plates
      .filter((plate) => !exempt.includes(plate))
      .map((plate) => ({ plate_number: plate, orders: orders.filter((order) => order.plates.includes(plate)).map(named) }))
      .filter((plate) => plate.orders.length > 0);
    if (repeated.length > 0 && !body.confirm_duplicate && !body.replace) {
      return error(route, 409, "duplicate_plates", "Hay placas que ya existen.", { plates: repeated });
    }
    if (body.replace) orders.splice(0, orders.length, ...orders.filter((order) => !sameNumber.includes(order)));
    const saved = {
      id: 100 + posts.length,
      order_number: lastNumber === null ? (body.order_number ?? "") : String(lastNumber + orders.length), order_date: body.order_date,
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

// Drops a file on the Cargar pedido zone, as a person dragging it there.
async function dropFile(page: Page, name = "pedido-4130.pdf", type = "application/pdf") {
  const dataTransfer = await page.evaluateHandle(
    ([fileName, fileType]) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["%PDF-1.4 pedido"], fileName, { type: fileType }));
      return transfer;
    },
    [name, type],
  );
  await page.getByRole("button", { name: /Arrastra el pedido/ }).dispatchEvent("drop", { dataTransfer });
}

const banner = (page: Page) => page.locator("#order-banner");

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

test("a new customer whose document exists can be swapped for the stored one", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);
  await page.getByLabel("N.º de pedido").fill("4999");
  await choose(page, "Forma de pago", "EFECTIVO");
  await page.getByRole("combobox", { name: "Cliente", exact: true }).click();
  await page.getByPlaceholder("Nombre o documento").fill("Luis Pérez");
  await page.getByRole("option", { name: 'Crear cliente nuevo "Luis Pérez"' }).click();
  await choose(page, "Tipo de documento", "CÉDULA");
  await page.getByLabel("N.º de documento").fill(MARIA.document_number);
  await page.getByLabel("Placa", { exact: true }).fill("ABC12D");
  api.refuse = (route) =>
    error(route, 409, "customer_document_exists", "Este documento ya es de otro cliente.", { customers: [{ id: 12, name: MARIA.name, company: null }] });
  await save(page).click();
  const dialog = page.getByRole("alertdialog", { name: "Este documento ya es de otro cliente" });
  await dialog.getByRole("button", { name: `Usar ${MARIA.name}` }).click();
  await expect(page.getByText("Pedido 4999 guardado")).toBeVisible();
  expect(api.posts.at(-1)).toMatchObject({ requested_by: MARIA.name, confirm_new_customer: false });
});

async function newCustomer(page: Page, name: string) {
  await page.getByLabel("N.º de pedido").fill("4999");
  await choose(page, "Forma de pago", "EFECTIVO");
  await page.getByRole("combobox", { name: "Cliente", exact: true }).click();
  await page.getByPlaceholder("Nombre o documento", { exact: true }).fill(name);
  await page.getByRole("option", { name: `Crear cliente nuevo "${name}"` }).click();
  await page.getByLabel("Placa", { exact: true }).fill("ABC12D");
}

test("a new person of a company needs no document and takes its name", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page);
  await newCustomer(page, "Luis");
  await page.getByRole("combobox", { name: "Pertenece a" }).click();
  await page.getByRole("option", { name: COMPANY.name }).click();
  await page.getByRole("button", { name: "Usar el nombre FLOTA ANDINA LUIS" }).click();
  await expect(page.getByLabel("Nombre")).toHaveValue("FLOTA ANDINA LUIS");
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await save(page).click();
  await expect(page.getByText("Pedido 4999 guardado")).toBeVisible();
  expect(api.posts.at(-1)).toMatchObject({
    requested_by: "FLOTA ANDINA LUIS", customer: { parent_customer_id: COMPANY.id, document_number: null },
  });
});

test("the repeated document dialog creates the person under the company", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);
  await newCustomer(page, "Luis");
  await choose(page, "Tipo de documento", "NIT");
  await page.getByLabel("N.º de documento").fill(COMPANY.document_number);
  const ref = { id: COMPANY.id, name: COMPANY.name };
  api.refuse = (route) =>
    error(route, 409, "customer_document_exists", "Este documento ya es de otro cliente.", { customers: [{ ...ref, company: ref }] });
  await save(page).click();
  const dialog = page.getByRole("alertdialog", { name: "Este documento ya es de otro cliente" });
  await expect(dialog).toContainText("Crear FLOTA ANDINA LUIS");
  await dialog.getByRole("button", { name: "Pertenece a FLOTA ANDINA SAS" }).click();
  await expect(page.getByText("Pedido 4999 guardado")).toBeVisible();
  expect(api.posts.at(-1)).toMatchObject({ requested_by: "FLOTA ANDINA LUIS", customer: { parent_customer_id: COMPANY.id } });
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

test("dropping the pedido fills the form, says where it came from and saves those values", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);

  await dropFile(page);
  await expect(banner(page)).toBeFocused();
  await expect(banner(page)).toHaveText("Datos cargados del archivo. Revísalos antes de guardar.");
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("4130");
  await expect(page.locator("#order-order-date")).toHaveValue("2026-05-10");
  await expect(page.getByLabel("N.º de documento")).toHaveValue("1020304050");
  await expect(page.getByLabel("Placa", { exact: true })).toHaveCount(2);
  await expect(page.getByLabel("Placa", { exact: true }).first()).toHaveValue("KWD92G");
  expect(api.drafts).toEqual(["file"]);

  await save(page).click();
  await expect(page.getByText("Pedido 4130 guardado")).toBeVisible();
  expect(api.posts.at(-1)).toMatchObject({
    order_number: "4130", order_date: "2026-05-10", requested_by: "MARIA LOPEZ", payment_method: "TRANSFERENCIA",
    declaration_id: null,
  });
  expect(api.posts.at(-1)?.lines.map((line) => [line.plate_type, line.plate_number, line.city])).toEqual([
    ["MOTO PARTICULAR", "KWD92G", "COLOMBIA"],
    ["CARRO PARTICULAR", "HMF922", "CALI"],
  ]);
});

test("an assigned order number is read-only, never sent, and named once saved", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page, { lastNumber: 4200 });
  await open(page);
  const number = page.getByLabel("N.º de pedido");
  await expect(number).toHaveValue("Se asigna al guardar");
  await expect(number).toHaveAttribute("readonly", "");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  await dropFile(page);
  await expect(number).toHaveAccessibleDescription("Número en el documento: 4130");
  await save(page).click();
  await expect(page.getByText("Pedido 4201 guardado")).toBeVisible();
  expect(api.posts).toHaveLength(1);
  expect(api.posts[0].order_number).toBeNull();
  await expect(page.locator("#order-order-date")).toBeFocused();
});

test("with typed data a file asks first: cancelling keeps every value, confirming replaces them", async ({ page }) => {
  await signIn(page);
  await stubApi(page);
  await open(page);
  await fillOrder(page);

  const ask = page.getByRole("alertdialog", { name: "Reemplazar los datos del pedido" });
  await dropFile(page);
  await ask.getByRole("button", { name: "Cancelar" }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("598");
  await expect(page.getByLabel("Placa", { exact: true })).toHaveValue("ABC12D");

  await dropFile(page);
  await ask.getByRole("button", { name: "Reemplazar datos" }).click();
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("4130");
  await expect(page.getByLabel("Placa", { exact: true }).first()).toHaveValue("KWD92G");
});

test("a refused file and a failed request say why, keep the form, and a second try works", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);
  await fillOrder(page);
  const zone = page.getByRole("button", { name: /Arrastra el pedido/ });

  const invalid = "No pudimos leer el archivo. Sube el pedido en PDF o Excel.";
  api.draft = (route) => error(route, 400, "invalid_file", invalid);
  await dropFile(page);
  await expect(page.getByText(invalid)).toBeVisible();
  await expect(zone).toHaveAccessibleDescription(new RegExp(invalid));
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("598");

  api.draft = (route) => route.abort();
  await dropFile(page);
  await expect(page.getByText("No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.")).toBeVisible();
  await expect(page.getByLabel("Placa", { exact: true })).toHaveValue("ABC12D");

  await dropFile(page);
  await page.getByRole("alertdialog").getByRole("button", { name: "Reemplazar datos" }).click();
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("4130");
  await expect(page.getByText(invalid)).toHaveCount(0);
});

test("a notice shows under its line's field until it is filled, and a line without plate type isn't sent", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await open(page);
  const notice = "El archivo no marca el tipo de placa. Elígelo antes de guardar.";
  api.draft = (route) =>
    route.fulfill({
      json: fileDraft({
        lines: [draftLine({ plate_number: "KWD92G" }), draftLine({ plate_type: null, plate_number: "HMF922", city: "CALI" })],
        notices: [{ field: "lines.1.plate_type", message: notice }, { field: null, message: "Revisa el total del pedido." }],
      }),
    });
  await dropFile(page);
  await expect(banner(page)).toContainText("Revisa el total del pedido.");
  const second = page.getByRole("group", { name: "Línea 2" });
  const type = second.getByRole("combobox", { name: "Tipo de placa" });
  await expect(type).toHaveAccessibleDescription(notice);
  await expect(type).not.toHaveAttribute("aria-invalid");

  await save(page).click();
  await expect(type).toHaveAccessibleDescription("Elige el tipo de placa.");
  await expect(type).toBeFocused();
  expect(api.posts).toHaveLength(0);

  await choose(page, "Tipo de placa", "CARRO PARTICULAR", 1);
  await expect(second.getByText(notice)).toHaveCount(0);
  await expect(second.getByText("Elige el tipo de placa.")).toHaveCount(0);
});

test("/ingest?declaration_id=3 opens the point of sale with the declaration, and the save attends it", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  await page.goto("/ingest?declaration_id=3");

  await expect(page).toHaveURL(/\/orders\/new$/);
  await expect(banner(page)).toHaveText("Datos cargados de la declaración #3. Revísalos antes de guardar.");
  await expect(page.getByLabel("Placa", { exact: true })).toHaveValue("KWD91G");
  await expect(page.getByLabel("N.º de pedido")).toHaveAccessibleDescription("Escribe el N.º de pedido.");
  // Its plate is what the order attends: no warning, though order 4127 holds it.
  await page.waitForTimeout(600);
  await expect(page.getByText("Ya está en el pedido 4127")).toHaveCount(0);

  await page.getByLabel("N.º de pedido").fill("700");
  await choose(page, "Forma de pago", "EFECTIVO");
  await page.reload();
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("700");
  expect(api.drafts).toEqual(["3"]);
  await save(page).click();
  await expect(page.getByText("Pedido 700 guardado. La declaración #3 quedó atendida.")).toBeVisible();
  expect(api.posts.at(-1)?.declaration_id).toBe(3);

  // The next order goes without it, after a save, a discard or a file.
  await fillOrder(page, { number: "701" });
  await save(page).click();
  await expect(page.getByText("Pedido 701 guardado")).toBeVisible();
  expect(api.posts.at(-1)?.declaration_id).toBeNull();

  await page.goto("/orders/new?declaration_id=3");
  await expect(banner(page)).toContainText("declaración #3");
  await page.getByRole("button", { name: "Descartar borrador" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Descartar borrador" }).click();
  await fillOrder(page, { number: "702", plate: "ABC13D" });
  await save(page).click();
  await expect(page.getByText("Pedido 702 guardado")).toBeVisible();
  expect(api.posts.at(-1)?.declaration_id).toBeNull();

  await page.goto("/orders/new?declaration_id=3");
  await expect(banner(page)).toContainText("declaración #3");
  await dropFile(page);
  await page.getByRole("alertdialog").getByRole("button", { name: "Reemplazar datos" }).click();
  await expect(banner(page)).toHaveText("Datos cargados del archivo. Revísalos antes de guardar.");
  await save(page).click();
  await expect(page.getByText("Pedido 4130 guardado")).toBeVisible();
  expect(api.posts.at(-1)?.declaration_id).toBeNull();
});

test("an attended declaration says so on opening and on saving, and the next save goes without it", async ({ page }) => {
  await signIn(page);
  const api = await stubApi(page);
  api.draft = (route) => error(route, 409, "declaration_unusable", ATTENDED.message, { attended_order: ATTENDED.attended_order });
  await page.goto("/orders/new?declaration_id=3");
  await expect(banner(page)).toContainText("ya fue atendida por el pedido 4127");
  await expect(banner(page).getByRole("link", { name: /4127/ })).toHaveAttribute("href", "/orders?order=41");
  await expect(page).toHaveURL(/\/orders\/new$/);

  await page.goto("/orders/new?declaration_id=3");
  await expect(banner(page)).toContainText("declaración #3");
  await page.getByLabel("N.º de pedido").fill("700");
  await choose(page, "Forma de pago", "EFECTIVO");
  api.refuse = (route) => error(route, 409, "declaration_unusable", ATTENDED.message, { attended_order: ATTENDED.attended_order });
  await save(page).click();
  await expect(banner(page)).toBeFocused();
  await expect(banner(page)).toContainText("Si guardas de nuevo, el pedido queda sin declaración.");
  await expect(banner(page).getByRole("link", { name: /4127/ })).toHaveAttribute("href", "/orders?order=41");
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("700");
  expect(api.posts.at(-1)?.declaration_id).toBe(3);

  await save(page).click();
  await page.getByRole("alertdialog", { name: "Esta placa ya existe" }).getByRole("button", { name: "Guardar de todas formas" }).click();
  await expect(page.getByText("Pedido 700 guardado")).toBeVisible();
  expect(api.posts.at(-1)?.declaration_id).toBeNull();

  await page.goto("/orders/new?declaration_id=abc");
  await expect(banner(page)).toHaveText(
    "No encontramos esa declaración. Búscala en la lista de declaraciones e intenta de nuevo.",
  );
});

test("at 375px a loaded file never makes the page scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await signIn(page);
  await stubApi(page);
  await open(page);
  await dropFile(page);
  await expect(banner(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

const DELIVER = [...PERMISSIONS, "production.view", "production.deliver"];

// /api/production-orders for MARIA (customer 12): order 4127 is ready. The
// list filters by status and customer_id like the API; a delivery is stored.
async function stubProduction(page: Page) {
  const order = {
    id: 41, order_number: "4127", customer: "MARIA LOPEZ", customer_id: 12,
    plates: [{ plate_number: "KWD91G", plate_type: "MOTO PARTICULAR" }],
    delivery_date: null, has_declaration: false, status: "ready", status_changed_at: null,
  };
  const deliveries: string[] = [];
  await page.route("**/api/production-orders**", (route) => {
    const url = new URL(route.request().url());
    const { customer_id, ...summary } = order;
    if (url.pathname.endsWith("/delivery")) {
      deliveries.push(url.pathname);
      order.status = "delivered";
    }
    if (url.pathname !== "/api/production-orders") {
      return route.fulfill({
        status: url.pathname.endsWith("/delivery") ? 201 : 200,
        json: {
          ...summary, order_date: "2026-05-04", client_order_number: null, tracking_number: null, notes: null,
          received_by: null, plates: [], events: [], declaration_ids: [], declarations: [], delivery: null,
        },
      });
    }
    const statuses = url.searchParams.get("status")?.split(",");
    const customer = url.searchParams.get("customer_id");
    const matches = (!statuses || statuses.includes(order.status)) && (!customer || Number(customer) === customer_id);
    return route.fulfill({ json: { items: matches ? [summary] : [] } });
  });
  return deliveries;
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

const readyOrders = (page: Page) => page.getByRole("heading", { name: "Listos para entregar" });

test("a ready order of the chosen customer is delivered without touching the draft", async ({ page }) => {
  await signIn(page, { permissions: DELIVER });
  const api = await stubApi(page);
  const deliveries = await stubProduction(page);
  await open(page);
  await fillOrder(page, { number: "598", plate: "ABC12D" });

  await expect(readyOrders(page)).toBeVisible();
  await expect(page.getByText("Pedido 4127", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Entregar pedido 4127" }).click();
  const dialog = page.getByRole("dialog", { name: "Entregar pedido 4127" });
  await dialog.getByLabel("Nombre de quien recibe").fill("JUAN PEREZ");
  await sign(page);
  await dialog.getByRole("button", { name: "Confirmar entrega" }).click();

  await expect(page.getByText("Pedido 4127 entregado")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Entregar pedido 4127" })).toBeHidden();
  await expect(readyOrders(page)).toBeHidden();
  expect(deliveries).toEqual(["/api/production-orders/41/delivery"]);
  expect(api.posts).toEqual([]);
  await expect(page.getByLabel("N.º de pedido")).toHaveValue("598");
  await expect(page.getByLabel("Placa", { exact: true })).toHaveValue("ABC12D");
  await expect(page.getByLabel("N.º de documento")).toHaveValue("1020304050");

  await page.goto("/production");
  await expect(page.getByRole("region", { name: "Entregada" }).getByRole("article", { name: "Pedido 4127" })).toBeVisible();
});

test("without production.deliver the chosen customer's ready orders are not offered", async ({ page }) => {
  await signIn(page, { permissions: [...PERMISSIONS, "production.view"] });
  await stubApi(page);
  await stubProduction(page);
  await open(page);
  await fillOrder(page);
  await expect(page.getByRole("button", { name: "Guardar pedido" }).filter({ visible: true })).toBeVisible();
  await expect(readyOrders(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Entregar pedido/ })).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the ready orders of the chosen customer have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, { permissions: DELIVER });
      await stubApi(page);
      await stubProduction(page);
      await open(page);
      await fillOrder(page);
      await expect(page.getByRole("button", { name: "Entregar pedido 4127" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });

    test(`the filled form and an open dialog have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page);
      await stubApi(page);
      await open(page);
      await fillOrder(page, { number: "4127", plate: "KWD91G" });
      await expect(page.getByText("Ya está en el pedido 4127")).toHaveCount(2);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await save(page).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();
      await dialog.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });

    test(`a loaded declaration with its banner and notices has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page);
      await stubApi(page);
      await page.goto("/orders/new?declaration_id=3");
      await expect(banner(page)).toContainText("declaración #3");
      await expect(page.getByText("Elige la forma de pago.")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
