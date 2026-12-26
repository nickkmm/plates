import { type APIRequestContext, expect, test, type Page } from "@playwright/test";

const { E2E_BASE_URL, E2E_USERNAME, E2E_PASSWORD } = process.env;

test.skip(
  !E2E_BASE_URL || !E2E_USERNAME || !E2E_PASSWORD,
  "needs the full stack behind one origin: set E2E_BASE_URL, E2E_USERNAME and E2E_PASSWORD",
);

const HEADERS = { "X-Requested-With": "XMLHttpRequest" };
const NOTE = "Falta la segunda placa. Escríbela y envía el pedido de nuevo.";
const TEMPORARY_PASSWORD = "Temporal-2026-valle";
const PORTAL_PASSWORD = "Definitiva-2026-valle";

const letters = (count: number) =>
  Array.from({ length: count }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");
const digits = (count: number) => String(Math.floor(Math.random() * 10 ** count)).padStart(count, "0");
const newOrderNumber = () => String(100_000 + Math.floor(Math.random() * 900_000));
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());

async function send(api: APIRequestContext, method: "post" | "put", path: string, data?: object) {
  const answer = await api[method](path, { headers: HEADERS, data });
  expect(answer.ok(), `${method} ${path}: ${answer.status()} ${await answer.text()}`).toBe(true);
  return answer.json();
}

async function read(api: APIRequestContext, path: string) {
  const answer = await api.get(path);
  expect(answer.ok(), `get ${path}: ${answer.status()}`).toBe(true);
  return answer.json();
}

async function signIn(page: Page, username: string, password: string) {
  await page.getByLabel("Usuario").fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function createPortalUser(staff: APIRequestContext, name: string) {
  await send(staff, "post", "/api/orders", {
    order_date: today(), order_number: newOrderNumber(), requested_by: name, payment_method: "EFECTIVO",
    customer: { type: "GESTOR", document_type: "CÉDULA", document_number: digits(10) },
    lines: [{ line_type: "placa", plate_type: "CARRO PARTICULAR", plate_number: `${letters(3)}${digits(3)}`, city: "CALI" }],
  });
  const { items } = await read(staff, `/api/customers?q=${encodeURIComponent(name)}`);
  const username = `cliente.${letters(8).toLowerCase()}@example.com`;
  await send(staff, "post", `/api/customers/${items[0].id}/users`, { email: username, temporary_password: TEMPORARY_PASSWORD });
  return username;
}

async function sendPedido(page: Page, plate: string) {
  const form = page.getByRole("form", { name: "Agrega las placas" });
  await form.getByRole("combobox", { name: /Tipo de placa/ }).click();
  await page.getByRole("option", { name: "CARRO PARTICULAR", exact: true }).click();
  await form.getByRole("textbox", { name: /^Placa/ }).fill(plate);
  await form.getByRole("combobox", { name: /^Ciudad/ }).fill("CALI");
  await form.getByRole("button", { name: "Agregar placa" }).click();
  await expect(page.getByText("Guardado")).toBeVisible();
  await page.getByRole("button", { name: "Enviar a INGSE" }).click();
  const dialog = page.getByRole("dialog", { name: "Enviar a INGSE" });
  await dialog.getByRole("radio", { name: "TRANSFERENCIA" }).click();
  await dialog.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(page.getByText(/Enviamos tu pedido P-\d+/)).toBeVisible();
}

async function drawSignature(page: Page) {
  const box = (await page.getByRole("img", { name: "Firma de quien recibe" }).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.7, { steps: 6 });
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.3, { steps: 6 });
  await page.mouse.up();
}

test("a customer's pedido goes from the portal to its signed delivery", async ({ page: staffPage, browser }) => {
  test.setTimeout(240_000);
  const staff = staffPage.request;
  await staffPage.goto("/login?next=/customer-pedidos");
  await signIn(staffPage, E2E_USERNAME ?? "", E2E_PASSWORD ?? "");
  await expect(staffPage.getByRole("heading", { level: 1, name: "Pedidos de clientes" })).toBeVisible({ timeout: 60_000 });
  const username = await createPortalUser(staff, `PRUEBA ${letters(8)}`);

  const customerContext = await browser.newContext({ baseURL: E2E_BASE_URL });
  const customerPage = await customerContext.newPage();
  const customer = customerPage.request;
  await send(customer, "post", "/api/auth/login", { username, password: TEMPORARY_PASSWORD });
  await send(customer, "put", "/api/auth/me/password", { current_password: TEMPORARY_PASSWORD, new_password: PORTAL_PASSWORD });
  await customerPage.goto("/portal");
  await expect(customerPage.getByRole("heading", { name: "Mi pedido" })).toBeVisible({ timeout: 60_000 });
  const plate = `${letters(3)}${digits(3)}`;
  await sendPedido(customerPage, plate);
  const [{ id, number }] = (await read(customer, "/api/portal/pedidos")).items;

  await staffPage.goto("/customer-pedidos");
  await staffPage.getByRole("button", { name: new RegExp(number) }).click();
  const heading = staffPage.getByRole("heading", { name: `Pedido de cliente ${number}` });
  await expect(heading).toBeVisible();
  await staffPage.getByRole("button", { name: "Devolver para corregir" }).click();
  await staffPage.getByLabel("Qué debe corregir").fill(NOTE);
  await staffPage.getByRole("button", { name: "Devolver pedido" }).click();
  await expect(heading).toBeFocused();
  await expect(staffPage.getByText(NOTE)).toBeVisible();

  await customerPage.reload();
  await expect(customerPage.getByText(`El pedido ${number} fue devuelto para corregir.`)).toBeVisible({ timeout: 20_000 });
  expect((await read(customer, `/api/portal/pedidos/${id}`)).return_note).toBe(NOTE);
  await send(customer, "post", `/api/portal/pedidos/${id}/submit`);

  await staffPage.goto(`/customer-pedidos?pedido=${id}`);
  await staffPage.getByRole("link", { name: "Crear pedido" }).click();
  await expect(staffPage.locator("#order-banner")).toContainText(number, { timeout: 60_000 });
  await expect(staffPage).toHaveURL(/\/orders\/new$/);
  await expect(staffPage.getByLabel("Placa", { exact: true })).toHaveValue(plate);
  const orderNumber = newOrderNumber();
  await staffPage.getByLabel("N.º de pedido").fill(orderNumber);
  await staffPage.getByRole("button", { name: "Guardar pedido" }).filter({ visible: true }).click();
  await expect(staffPage.getByText(`Pedido ${orderNumber} guardado`)).toBeVisible({ timeout: 20_000 });
  expect((await read(customer, `/api/portal/pedidos/${id}`)).state).toMatchObject({ code: "received", order_number: orderNumber });

  const { order } = await read(staff, `/api/customer-pedidos/${id}`);
  await send(staff, "post", `/api/production-orders/${order.id}/events`, { type: "advance", expected_status: "pending" });
  await send(staff, "post", `/api/production-orders/${order.id}/events`, { type: "advance", expected_status: "in_progress" });
  await staffPage.goto(`/production?order=${order.id}`);
  await staffPage.getByRole("dialog").getByRole("button", { name: /^Entregar/ }).click();
  await staffPage.getByLabel("Nombre de quien recibe").fill("JUAN PEREZ");
  await drawSignature(staffPage);
  await staffPage.getByRole("button", { name: "Confirmar entrega" }).click();
  await expect(staffPage.getByRole("button", { name: "Confirmar entrega" })).toBeHidden();
  await expect.poll(async () => (await read(customer, `/api/portal/pedidos/${id}`)).state, { timeout: 20_000 }).toMatchObject({
    code: "delivered", order_number: orderNumber, received_by_name: "JUAN PEREZ",
  });
  await customerContext.close();
});
