import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

test.skip(Boolean(process.env.E2E_BASE_URL), "the sent pedidos spec stubs the API and runs on next dev only");

function state(code: string, label: string, changes = {}) {
  return { code, label, order_number: null, received_by_name: null, delivered_at: null, ...changes };
}

function line(id: number, plate: string) {
  return {
    id, added_at: "2026-12-17T10:00:00Z", line_type: "placa", plate_type: "CARRO PARTICULAR", plate_number: plate,
    plate_to: null, quantity: 1, city: "CALI", warnings: [], photos: { front: null, back: null },
  };
}

const RETURNED = {
  id: 9, number: "P-0231", payment_method: "EFECTIVO", submitted_at: "2026-12-17T15:00:00Z",
  returned_at: "2026-12-18T15:00:00Z", return_note: "Revisa la ciudad de la placa ABC123.",
  state: state("returned", "Devuelto para corregir"), lines: [line(1, "ABC123"), line(2, "DEF456")],
};

const DELIVERED = {
  id: 7, number: "P-0198", payment_method: "TRANSFERENCIA", submitted_at: "2026-12-10T15:00:00Z",
  returned_at: null, return_note: null, lines: [line(3, "GHI789")],
  state: state("delivered", "Entregado", {
    order_number: "4123", received_by_name: "ANA RUIZ", delivered_at: "2026-12-15T16:00:00Z",
  }),
};

function error(route: Route, status: number, code: string, message: string) {
  return route.fulfill({ status, json: { error: { code, message } } });
}

async function stubApi(page: Page) {
  let pedidos = [structuredClone(RETURNED), structuredClone(DELIVERED)];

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
    const { pathname: path, searchParams } = new URL(request.url());
    if (path === "/api/portal/cities") return route.fulfill({ json: { items: ["CALI", "PALMIRA"] } });
    if (path === "/api/portal/pedidos") {
      const plate = searchParams.get("plate");
      const items = plate ? pedidos.filter(({ lines }) => lines.some((item) => item.plate_number === plate)) : pedidos;
      return route.fulfill({ json: { items } });
    }
    const [, id, rest = ""] = /^\/api\/portal\/pedidos\/(\d+)(.*)$/.exec(path) ?? [];
    const pedido = pedidos.find((item) => item.id === Number(id));
    if (!pedido) return error(route, 404, "not_found", "No encontramos lo que buscas.");
    const replace = (changes: object) => {
      pedidos = pedidos.map((item) => (item.id === pedido.id ? { ...item, ...changes } : item));
      return pedidos.find((item) => item.id === pedido.id);
    };
    if (rest === "/submit") {
      return route.fulfill({
        json: replace({ state: state("pending_review", "Por revisar"), returned_at: null, return_note: null }),
      });
    }
    if (rest.startsWith("/lines/")) {
      const lines = pedido.lines.map((item) => (rest === `/lines/${item.id}` ? { ...item, ...request.postDataJSON() } : item));
      replace({ lines });
      return route.fulfill({ json: lines.find((item) => rest === `/lines/${item.id}`) });
    }
    return route.fulfill({ json: pedido });
  });
}

test("a returned pedido is corrected and resent with the same number", async ({ page }) => {
  await stubApi(page);
  await page.goto("/portal/sent");
  await page.getByRole("link", { name: /P-0231/ }).click();
  await expect(page.getByText("Revisa la ciudad de la placa ABC123.")).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "Editar la placa ABC123" }).click();
  const form = page.getByRole("form", { name: "Editar la placa ABC123" });
  await form.getByRole("combobox", { name: /^Ciudad/ }).fill("PALMIRA");
  await form.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("CARRO PARTICULAR, 1 placa, PALMIRA")).toBeVisible();

  await page.getByRole("button", { name: "Reenviar a INGSE" }).click();
  const dialog = page.getByRole("dialog", { name: "Reenviar a INGSE" });
  await expect(dialog.getByRole("radio", { name: "EFECTIVO" })).toBeChecked();
  await dialog.getByRole("button", { name: "Reenviar pedido" }).click();

  await expect(page.getByText("Reenviamos tu pedido P-0231")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pedido P-0231" })).toBeVisible();
  await expect(page.getByRole("listitem").and(page.locator('[aria-current="step"]'))).toContainText("Por revisar");
  await expect(page.getByRole("button", { name: "Reenviar a INGSE" })).toHaveCount(0);
  await expect(page.getByRole("main")).toBeFocused();
});

test("a delivered pedido shows who received it", async ({ page }) => {
  await stubApi(page);
  await page.goto("/portal/sent/7");
  const progress = page.getByRole("list", { name: "Avance del pedido" });
  await expect(progress.locator('[aria-current="step"]')).toContainText("Entregado", { timeout: 20_000 });
  await expect(progress).toContainText("Recibió ANA RUIZ");
  await expect(progress).toContainText("15/12/2026");
});

test("searching a plate finds its pedido, survives a reload and goes back", async ({ page }) => {
  await stubApi(page);
  await page.goto("/portal/sent");
  const rows = page.getByRole("list", { name: "Pedidos enviados" }).getByRole("listitem");
  await expect(rows).toHaveCount(2, { timeout: 20_000 });

  await page.getByRole("textbox", { name: "Placa" }).fill("ghi 789");
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("P-0198");
  await expect(page).toHaveURL(/\?plate=GHI789$/);
  await page.reload();
  await expect(rows).toHaveCount(1);

  await page.goBack();
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("textbox", { name: "Placa" })).toHaveValue("");
});

test("an id that is not a pedido says so", async ({ page }) => {
  await stubApi(page);
  for (const id of ["999", "abc"]) {
    await page.goto(`/portal/sent/${id}`);
    await expect(page.getByText("No encontramos este pedido.")).toBeVisible({ timeout: 20_000 });
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme, viewport: { width: 375, height: 812 } });

    for (const [path, ready] of [
      ["/portal/sent", "P-0231"],
      ["/portal/sent/9", "Revisa la ciudad de la placa ABC123."],
      ["/portal/sent/7", "Recibió ANA RUIZ"],
    ] as const) {
      test(`${path} has no accessibility violations or overflow at 375 px in ${colorScheme}`, async ({ page }) => {
        await stubApi(page);
        await page.goto(path);
        await expect(page.getByText(ready)).toBeVisible({ timeout: 20_000 });
        await page.waitForTimeout(300);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        const root = page.locator("html");
        expect(await root.evaluate((html) => html.scrollWidth <= html.clientWidth)).toBe(true);
      });
    }

    test(`the resend dialog has no accessibility violations at 375 px in ${colorScheme}`, async ({ page }) => {
      await stubApi(page);
      await page.goto("/portal/sent/9");
      await page.getByRole("button", { name: "Reenviar a INGSE" }).click({ timeout: 20_000 });
      await expect(page.getByRole("dialog", { name: "Reenviar a INGSE" })).toBeVisible();
      await page.waitForTimeout(300);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
