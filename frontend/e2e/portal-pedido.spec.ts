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
};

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
    if (path === "/api/portal/pedidos/open") return route.fulfill({ json: { id: lines.length ? 3 : null, lines, updated_at: null } });
    if (path === "/api/portal/pedidos/open/lines" && request.method() === "POST") {
      const body = request.postDataJSON() as Omit<Line, "id" | "added_at" | "warnings">;
      const line = { ...body, id: nextId++, added_at: "2026-12-19T15:00:00Z", warnings: [] };
      lines = [...lines, line];
      return route.fulfill({ status: 201, json: line });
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
  const form = page.getByRole("form", { name: "Agregar placa" });
  if (!(await form.getByRole("combobox", { name: /Tipo de placa/ }).textContent())?.includes("CARRO PARTICULAR")) {
    await form.getByRole("combobox", { name: /Tipo de placa/ }).click();
    await page.getByRole("option", { name: "CARRO PARTICULAR", exact: true }).click();
  }
  await form.getByRole("textbox", { name: /^Placa/ }).fill(plate);
  const city = form.getByRole("textbox", { name: /^Ciudad/ });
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
  await dialog.getByRole("button", { name: "Continuar" }).click();
  await expect(dialog).toContainText("Vas a enviar 3 placas. Después de enviarlo ya no puedes cambiarlo.");
  await page.waitForTimeout(450);
  await dialog.getByRole("button", { name: "Enviar pedido" }).click();

  await expect(page.getByText("Enviamos tu pedido P-0001")).toBeVisible();
  await expect(page.getByText("Aún no tienes placas en tu pedido.")).toBeVisible();
  expect(submitted).toEqual([{ payment_method: "TRANSFERENCIA" }]);
});

test("a car range fills its quantity and an empty pedido says what is missing", async ({ page }) => {
  await stubApi(page);
  await page.goto("/portal");
  await page.getByRole("button", { name: "Enviar a INGSE" }).click({ timeout: 20_000 });
  await expect(page.getByText("Agrega al menos una placa para enviar tu pedido.")).toBeVisible();

  const form = page.getByRole("form", { name: "Agregar placa" });
  await form.getByRole("radio", { name: "Rango" }).click();
  await form.getByRole("combobox", { name: /Tipo de placa/ }).click();
  await page.getByRole("option", { name: "CARRO PARTICULAR", exact: true }).click();
  await form.getByRole("textbox", { name: /^Desde/ }).fill("LZP111");
  await form.getByRole("textbox", { name: /^Hasta/ }).fill("LZP120");
  await expect(form.getByRole("textbox", { name: /^Cantidad/ })).toHaveValue("20");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await form.getByRole("textbox", { name: /^Ciudad/ }).fill("CALI");
  await form.getByRole("button", { name: "Agregar placa" }).click();
  await expect(page.getByText("20 placas en tu pedido")).toBeVisible();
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
  });
}
