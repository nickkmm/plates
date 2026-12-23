import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The duplicates review on next dev, with the session and /api/plates stubbed
// by an in-memory store that applies the writes like the API. Behind the
// proxy it is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the duplicates spec stubs the API and runs on next dev only");

type Write = { method: string; id: number; body: Record<string, unknown> | null };
type Plate = ReturnType<typeof plate>;

function plate(id: number, plate_number: string, extra: Record<string, unknown> = {}) {
  return {
    id, plate_number, plate_type: "CARRO PARTICULAR", plate_to: null, quantity: 1, city: "PALMIRA" as string | null, reason: null,
    vehicle_brand: null, is_voided: false, is_plate_annulled: false, is_batch_replacement: false, is_possible_duplicate: true,
    order: { id: 100 + id, order_number: `${1000 + id}`, order_date: "2026-12-04", customer: "TRANSITOS SAS", production_status: "pending" },
    ...extra,
  };
}

async function signIn(page: Page, permissions = ["duplicates.review"]) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["admin"] }, permissions } }),
  );
  await page.route("**/api/auth/refresh", (route) =>
    route.fulfill({ status: 401, json: { error: { code: "not_authenticated", message: "Inicia sesión." } } }),
  );
}

// 1 and 2 share a number, 3 is alone and voided. `answer` may take over a write.
async function stubPlates(page: Page, options: { answer?: (route: Route, write: Write) => Promise<void> | undefined; only?: number[] } = {}) {
  let store: Plate[] = [
    plate(1, "ABC123"),
    plate(2, "ABC123", { quantity: 2, city: null }),
    plate(3, "DEF456", { is_voided: true }),
  ].filter((item) => !options.only || options.only.includes(item.id));
  const writes: Write[] = [];
  const lists = { count: 0 };
  await page.route("**/api/review-cases**", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("**/api/plates**", (route) => {
    const request = route.request();
    const id = Number(new URL(request.url()).pathname.split("/")[3]);
    if (!id) {
      lists.count += 1;
      const items = store
        .filter((item) => item.is_possible_duplicate)
        .map((item) => ({ ...item, collisions: store.filter((other) => other.id !== item.id && other.plate_number === item.plate_number && !other.is_voided) }));
      return route.fulfill({ json: { items } });
    }
    const body = request.method() === "PATCH" ? (request.postDataJSON() as Record<string, unknown>) : null;
    const write = { method: request.method(), id, body };
    writes.push(write);
    const answered = options.answer?.(route, write);
    if (answered) return answered;
    if (!body) {
      const gone = store.find((item) => item.id === id);
      store = store.filter((item) => item.id !== id);
      const survivors = store.filter((item) => item.is_possible_duplicate && item.plate_number === gone?.plate_number);
      if (survivors.length === 1) survivors[0].is_possible_duplicate = false;
      return route.fulfill({ status: 204 });
    }
    store = store.map((item) => (item.id === id ? { ...item, is_possible_duplicate: false, ...body } : item));
    return route.fulfill({ json: { ...store.find((item) => item.id === id), collisions: [] } });
  });
  return { writes, lists };
}

const error = (status: number, message: string, fields?: Record<string, string>) => ({
  status,
  json: { error: { code: fields ? "invalid_fields" : "error", message, ...(fields && { fields }) } },
});
const row = (page: Page, id: number) => page.locator(`[data-plate-id="${id}"]`);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("No es duplicado opens the next plate and Deshacer brings it back", async ({ page }) => {
  await signIn(page);
  const { writes } = await stubPlates(page);
  await page.goto("/orders/duplicates");
  await row(page, 1).click();
  await expect(page).toHaveURL(/plate=1/);

  await button(page, "No es duplicado").click();
  await expect(page).toHaveURL(/plate=2/);
  await expect(row(page, 2)).toBeFocused();
  await expect(row(page, 1)).toHaveCount(0);
  expect(writes).toEqual([{ method: "PATCH", id: 1, body: { is_possible_duplicate: false } }]);

  await button(page, "Deshacer").click();
  await expect(page).toHaveURL(/plate=1/);
  await expect(row(page, 1)).toBeFocused();
  await expect(row(page, 1)).toHaveAttribute("aria-current", "true");
  expect(writes.at(-1)).toEqual({ method: "PATCH", id: 1, body: { is_possible_duplicate: true } });
});

test("Deshacer also brings back the last plate", async ({ page }) => {
  await signIn(page);
  await stubPlates(page, { only: [3] });
  await page.goto("/orders/duplicates?plate=3");
  await button(page, "No es duplicado").click();
  await expect(page.getByText("No hay nada por revisar")).toBeVisible();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);

  await button(page, "Deshacer").click();
  await expect(page).toHaveURL(/plate=3/);
  await expect(row(page, 3)).toBeFocused();
});

test("Eliminar asks first, and skips the match whose flag was cleared", async ({ page }) => {
  await signIn(page);
  const { writes } = await stubPlates(page);
  await page.goto("/orders/duplicates?plate=1");
  await button(page, "Eliminar").click();
  const dialog = page.getByRole("alertdialog", { name: "¿Eliminar la placa ABC123?" });
  await expect(dialog).toContainText("1001");
  await button(page, "Cancelar").click();
  await expect(dialog).toHaveCount(0);
  await expect(button(page, "Eliminar")).toBeFocused();
  expect(writes).toEqual([]);

  await button(page, "Eliminar").click();
  await button(page, "Eliminar placa").click();
  await expect(page).toHaveURL(/plate=3/);
  await expect(dialog).toHaveCount(0);
  await expect(row(page, 3)).toBeFocused();
  await expect(row(page, 2)).toHaveCount(0);
  expect(writes).toEqual([{ method: "DELETE", id: 1, body: null }]);
});

test("Editar keeps what was typed on a 400 and a valid save opens the next plate", async ({ page }) => {
  const message = "La placa no tiene el formato de CARRO PARTICULAR.";
  let refused = false;
  await signIn(page);
  const { writes } = await stubPlates(page, {
    answer: (route) => {
      if (refused) return undefined;
      refused = true;
      return route.fulfill(error(400, "Revisa los campos marcados.", { plate_number: message }));
    },
  });
  await page.goto("/orders/duplicates?plate=1");
  await button(page, "Editar").click();
  await expect(page.getByRole("combobox", { name: "Tipo", exact: true })).toBeFocused();
  await expect(page.getByRole("checkbox", { name: "Anulada" })).not.toBeChecked();
  await page.getByLabel("Placa", { exact: true }).fill("abc 12");
  await page.getByLabel("Cantidad").fill("4");
  await button(page, "Guardar cambios").click();

  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByLabel("Placa", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Placa", { exact: true })).toHaveValue("ABC12");
  await expect(page.getByLabel("Cantidad")).toHaveValue("4");

  await page.getByLabel("Placa", { exact: true }).fill("ABC124");
  await button(page, "Guardar cambios").click();
  await expect(page).toHaveURL(/plate=2/);
  await expect(row(page, 1)).toHaveCount(0);
  await expect(row(page, 2)).toBeFocused();
  expect(writes.at(-1)?.body).toEqual({ is_voided: false, plate_number: "ABC124", quantity: 4 });
});

test("a link opens its plate, and one outside the queue says so", async ({ page }) => {
  await signIn(page);
  await stubPlates(page);
  await page.goto("/orders/duplicates?plate=2");
  await expect(row(page, 2)).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("region", { name: "Placa abierta" }).getByText("1002")).toBeVisible();

  await page.goto("/orders/duplicates?plate=99");
  await expect(page.getByText("Esta placa ya no está en la revisión")).toBeVisible();
  await button(page, "Elegir otro caso").click();
  await expect(page.getByText("Elige un caso de la lista")).toBeVisible();
  await expect(page).not.toHaveURL(/plate=/);
});

test("the keyboard moves through the list and runs the actions, never while typing or confirming", async ({ page }) => {
  await signIn(page);
  const { writes } = await stubPlates(page);
  await page.goto("/orders/duplicates");
  await row(page, 1).click();
  await page.keyboard.press("ArrowDown");
  await expect(page).toHaveURL(/plate=2/);
  await page.keyboard.press("ArrowUp");
  await expect(page).toHaveURL(/plate=1/);
  await expect(row(page, 1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Placa abierta" })).toBeFocused();

  await page.keyboard.press("e");
  await page.getByLabel("Cantidad").focus();
  for (const key of ["n", "e", "Delete"]) await page.keyboard.press(key);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await button(page, "Cancelar").click();
  await expect(button(page, "Editar")).toBeFocused();

  await page.keyboard.press("Delete");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  for (const key of ["n", "e"]) await page.keyboard.press(key);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(writes).toEqual([]);

  await page.keyboard.press("n");
  await expect(row(page, 2)).toBeFocused();
  expect(writes).toHaveLength(1);
});

test("a failed write keeps the plate open; a 404 refreshes the list", async ({ page }) => {
  await signIn(page);
  let answer: (route: Route) => Promise<void> = (route) => route.abort();
  const { lists } = await stubPlates(page, { answer: (route) => answer(route) });
  await page.goto("/orders/duplicates?plate=1");
  await button(page, "No es duplicado").click();
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos conectar con el servidor" })).toBeVisible();
  await expect(row(page, 1)).toHaveAttribute("aria-current", "true");
  // The focus stays in the pane, never on the page body.
  await expect
    .poll(() => page.evaluate(() => document.querySelector("[aria-label='Placa abierta']")?.contains(document.activeElement)))
    .toBe(true);

  answer = (route) => route.fulfill(error(403, "No tienes permiso para hacer esto."));
  await button(page, "Eliminar").click();
  await button(page, "Eliminar placa").click();
  await expect(page.getByRole("alert").filter({ hasText: "No tienes permiso" })).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  answer = (route) => route.fulfill(error(404, "No encontrado."));
  const before = lists.count;
  await button(page, "No es duplicado").click();
  await expect(page.getByText("Placa ABC123 ya no existe. Actualizamos la lista.")).toBeVisible();
  await expect(page).toHaveURL(/plate=2/);
  expect(lists.count).toBeGreaterThan(before);
});

test("without duplicates.review it asks for no plates", async ({ page }) => {
  await signIn(page, ["records.view"]);
  const { lists } = await stubPlates(page);
  await page.goto("/orders/duplicates");
  await expect(page.getByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeVisible();
  expect(lists.count).toBe(0);
});

test("only Revisión is active in the menu", async ({ page }) => {
  await signIn(page, ["duplicates.review", "records.view"]);
  await stubPlates(page);
  await page.goto("/orders/duplicates");
  const active = page.getByRole("navigation", { name: "Principal" }).locator("[aria-current='page']");
  await expect(active).toHaveCount(1);
  await expect(active).toContainText("Revisión");
});

test("at 375 px the list and the plate never scroll sideways", async ({ page }) => {
  await signIn(page);
  await stubPlates(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/orders/duplicates");
  await expect(row(page, 1)).toBeVisible();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);

  await row(page, 1).press("Enter");
  const pane = page.getByRole("region", { name: "Placa abierta" });
  await expect(pane).toBeFocused();
  await expect(row(page, 1)).toBeHidden();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await button(page, "Editar").click();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await button(page, "Cancelar").click();

  // The next row is hidden here, so the focus goes to the pane.
  await button(page, "No es duplicado").click();
  await expect(page).toHaveURL(/plate=2/);
  await expect(pane).toBeFocused();
  await button(page, "Volver a la lista").click();
  await expect(row(page, 2)).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the plate, its form and the confirmation have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page);
      await stubPlates(page);
      await page.goto("/orders/duplicates?plate=1");
      await expect(page.getByRole("rowheader", { name: /Cantidad/ })).toContainText("Diferente");
      const scan = async () => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await scan();
      await button(page, "Editar").click();
      await expect(page.getByLabel("Cantidad")).toBeVisible();
      await scan();
      await button(page, "Cancelar").click();
      await button(page, "Eliminar").click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();
      await dialog.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
      await scan();
    });
  });
}
