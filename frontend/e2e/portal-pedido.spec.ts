import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

test.skip(Boolean(process.env.E2E_BASE_URL), "the portal pedido spec stubs the API and runs on next dev only");

type Line = {
  id: number;
  added_at: string;
  line_type: string;
  plate_type: string;
  plate_number: string | null;
  plate_to: string | null;
  quantity: number;
  city: string | null;
  warnings: string[];
  photos: { front: string | null; back: string | null };
};

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const RETURNED = {
  id: 9,
  number: "P-0231",
  payment_method: "EFECTIVO",
  return_note: "Revisa la ciudad.",
  returned_at: "2026-12-18T10:00:00Z",
  state: { code: "returned", label: "Devuelto", delivered_at: null, order_number: null, received_by_name: null },
  submitted_at: "2026-12-17T10:00:00Z",
};

function error(route: Route, status: number, code: string, message: string) {
  return route.fulfill({ status, json: { error: { code, message } } });
}

async function stubApi(page: Page, { returned = false } = {}) {
  let lines: Line[] = [];
  let nextId = 1;
  const submitted: unknown[] = [];

  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: {
        user: { id: 7, username: "tramites.ana" },
        permissions: [],
        must_change_password: false,
        customer: { id: 12, name: "TRAMITES DEL VALLE" },
      },
    }),
  );
  await page.route("**/api/auth/refresh", (route) => error(route, 401, "not_authenticated", "Inicia sesión."));
  await page.route("**/api/portal/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/portal/pedidos") return route.fulfill({ json: { items: returned ? [RETURNED] : [] } });
    if (path === "/api/portal/cities") return route.fulfill({ json: { items: ["BOGOTÁ", "CALI", "CALIFORNIA", "CALIMA", "COLOMBIA", "PALMIRA"] } });
    if (path === "/api/portal/pedidos/open") return route.fulfill({ json: { id: lines.length ? 3 : null, lines, updated_at: null } });
    if (path === "/api/portal/pedidos/open/lines" && request.method() === "POST") {
      const body = request.postDataJSON() as Omit<Line, "id" | "added_at" | "warnings" | "photos">;
      const line = { ...body, id: nextId++, added_at: "2026-12-19T15:00:00Z", warnings: [], photos: { front: null, back: null } };
      lines = [...lines, line];
      return route.fulfill({ status: 201, json: line });
    }
    const lineId = Number(/^\/api\/portal\/pedidos\/open\/lines\/(\d+)$/.exec(path)?.[1]);
    if (lineId && request.method() === "PATCH") {
      lines = lines.map((line) => (line.id === lineId ? { ...line, ...request.postDataJSON() } : line));
      return route.fulfill({ json: lines.find((line) => line.id === lineId) });
    }
    const photo = /\/lines\/(\d+)\/photos\/(front|back)$/.exec(path);
    if (photo && request.method() === "GET") return route.fulfill({ contentType: "image/png", body: PIXEL });
    if (photo) {
      const [, id, side] = photo;
      const url = request.method() === "PUT" ? `${path}?v=${nextId++}` : null;
      lines = lines.map((line) => (line.id === Number(id) ? { ...line, photos: { ...line.photos, [side]: url } } : line));
      return url ? route.fulfill({ json: lines.find((line) => line.id === Number(id)) }) : route.fulfill({ status: 204 });
    }
    if (path === "/api/portal/pedidos/open/submit") {
      submitted.push(request.postDataJSON());
      if (lines.length === 0) return error(route, 409, "empty_pedido", "Tu pedido no tiene placas.");
      const sent = { id: 3, number: "P-0001", payment_method: "TRANSFERENCIA", status: "sent", submitted_at: "2026-12-19T16:00:00Z", lines };
      lines = [];
      return route.fulfill({ status: 201, json: sent });
    }
    return error(route, 404, "not_found", "No encontramos lo que buscas.");
  });
  return { submitted };
}

async function addLine(page: Page, plate: string) {
  const form = page.getByRole("form", { name: "Agrega las placas" });
  if (!(await form.getByRole("combobox", { name: /Tipo de placa/ }).textContent())?.includes("CARRO PARTICULAR")) {
    await form.getByRole("combobox", { name: /Tipo de placa/ }).click();
    await page.getByRole("option", { name: "CARRO PARTICULAR", exact: true }).click();
  }
  await form.getByRole("textbox", { name: /^Placa/ }).fill(plate);
  const city = form.getByRole("combobox", { name: /^Ciudad/ });
  if (!(await city.inputValue())) await city.fill("CALI");
  await form.getByRole("button", { name: "Agregar placa" }).click();
  await expect(page.getByText("Guardado")).toBeVisible();
}

test("three lines survive a reload and are sent with TRANSFERENCIA", async ({ page }) => {
  const { submitted } = await stubApi(page);
  await page.goto("/portal");
  await expect(page.getByRole("heading", { name: "Mi pedido" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Aún no tienes placas en tu pedido.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Principal" })).toHaveCount(0);

  for (const plate of ["ABC123", "DEF456", "GHI789"]) await addLine(page, plate);
  const list = page.getByRole("list", { name: "Placas de tu pedido" });
  await expect(list.getByRole("listitem")).toHaveCount(3);

  await page.reload();
  await expect(page.getByRole("list", { name: "Placas de tu pedido" }).getByRole("listitem")).toHaveCount(3);

  await page.getByRole("button", { name: "Enviar a INGSE" }).click();
  const dialog = page.getByRole("dialog", { name: "Enviar a INGSE" });
  await dialog.getByRole("radio", { name: "TRANSFERENCIA" }).click();
  await expect(dialog).toContainText("Vas a enviar 3 placas. Después de enviarlo ya no puedes cambiarlo.");
  await dialog.getByRole("button", { name: "Enviar pedido" }).click();

  await expect(page.getByText("Enviamos tu pedido P-0001")).toBeVisible();
  await expect(page.getByText("Aún no tienes placas en tu pedido.")).toBeVisible();
  await expect(page.getByRole("main")).toBeFocused();
  expect(submitted).toEqual([{ payment_method: "TRANSFERENCIA" }]);
});

test("a car range shows its total, and an empty pedido has nothing to send", async ({ page }) => {
  await stubApi(page);
  await page.goto("/portal");
  await expect(page.getByText("Aún no tienes placas en tu pedido.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Enviar a INGSE" })).toHaveCount(0);

  const form = page.getByRole("form", { name: "Agrega las placas" });
  await form.getByRole("radio", { name: "Un rango" }).click();
  await form.getByRole("combobox", { name: /Tipo de placa/ }).click();
  await page.getByRole("option", { name: "CARRO PARTICULAR", exact: true }).click();
  await form.getByRole("textbox", { name: /^Desde/ }).fill("LZP111");
  await form.getByRole("textbox", { name: /^Hasta/ }).fill("LZP120");
  await expect(form.getByRole("status", { name: "Total del rango" })).toHaveText("20 placas");
  await expect(form.getByRole("textbox", { name: /^Cantidad/ })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await form.getByRole("combobox", { name: /^Ciudad/ }).fill("CALI");
  await form.getByRole("button", { name: "Agregar rango" }).click();
  await expect(page.getByText("20 placas", { exact: true })).toBeVisible();
});

test("editing by keyboard: tooltips, Escape in the open list and Enter with a bad value", async ({ page }) => {
  await stubApi(page);
  await page.goto("/portal");
  await expect(page.getByText("Aún no tienes placas en tu pedido.")).toBeVisible({ timeout: 20_000 });
  await addLine(page, "ABC123");

  const list = page.getByRole("list", { name: "Placas de tu pedido" });
  await list.getByRole("button", { name: "Editar la placa ABC123" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tooltip", { name: "Eliminar" })).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("tooltip", { name: "Editar" })).toBeVisible();
  await page.keyboard.press("Enter");

  const quantity = list.getByRole("textbox", { name: /^Cantidad/ });
  await quantity.fill("1000");
  await list.getByRole("combobox", { name: /Tipo de placa/ }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(quantity).toHaveValue("1000");

  await quantity.fill("2000");
  await quantity.press("Enter");
  await expect(list.getByText("La cantidad debe ser un número entre 1 y 999.")).toBeVisible();
  await expect(quantity).toBeFocused();
  await quantity.fill("5");
  await quantity.press("Enter");
  await expect(page.getByText("5 placas", { exact: true })).toBeVisible();
});

test("Enviar pedido without a payment method focuses the first option and announces why", async ({ page }) => {
  await stubApi(page);
  await page.goto("/portal");
  await expect(page.getByText("Aún no tienes placas en tu pedido.")).toBeVisible({ timeout: 20_000 });
  await addLine(page, "ABC123");
  await page.getByRole("button", { name: "Enviar a INGSE" }).click();
  const dialog = page.getByRole("dialog", { name: "Enviar a INGSE" });
  await dialog.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Elige la forma de pago.");
  await expect(dialog.getByRole("radio").first()).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a returned pedido shows its banner", async ({ page }) => {
  await stubApi(page, { returned: true });
  await page.goto("/portal");
  await expect(page.getByText("El pedido P-0231 fue devuelto para corregir.")).toBeVisible({ timeout: 20_000 });
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme, viewport: { width: 375, height: 812 } });

    test(`/portal has no accessibility violations at 375 px in ${colorScheme}`, async ({ page }) => {
      await stubApi(page, { returned: true });
      await page.goto("/portal");
      await expect(page.getByText("Aún no tienes placas en tu pedido.")).toBeVisible({ timeout: 20_000 });
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await addLine(page, "ABC123");
      await expect(page.getByRole("button", { name: "Enviar a INGSE" })).toBeEnabled();
      await page.waitForTimeout(300);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.getByRole("button", { name: "Enviar a INGSE" }).click();
      await expect(page.getByRole("dialog", { name: "Enviar a INGSE" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });

    test(`the card photos fit at 375 px with no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await stubApi(page);
      await page.goto("/portal");
      await expect(page.getByText("Aún no tienes placas en tu pedido.")).toBeVisible({ timeout: 20_000 });
      await addLine(page, "ABC123");
      await page.getByRole("button", { name: "Agregar tarjeta, placa ABC123" }).click();
      const front = page.getByRole("group", { name: "Tarjeta (frente)" });
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await front.locator("input[type=file]").last().setInputFiles({ name: "tarjeta.png", mimeType: "image/png", buffer: PIXEL });
      await expect(front.getByText("Foto guardada")).toBeVisible();
      await expect(page.getByRole("button", { name: "Tarjeta, 1 foto, placa ABC123" })).toBeVisible();
      await page.waitForTimeout(300);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: test.info().outputPath("card-photos.png"), fullPage: true });

      await front.getByRole("button", { name: "Quitar foto, Tarjeta (frente)" }).click();
      const dialog = page.getByRole("alertdialog", { name: "¿Quitar la foto del frente?" });
      await expect(dialog).toBeVisible();
      await page.waitForTimeout(300);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await dialog.getByRole("button", { name: "Quitar foto" }).click();
      await expect(page.getByRole("button", { name: "Agregar tarjeta, placa ABC123" })).toBeVisible();
      await expect(front.getByRole("button", { name: "Tomar foto, Tarjeta (frente)" })).toBeFocused();
    });
  });
}
