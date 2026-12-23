import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.skip(Boolean(process.env.E2E_BASE_URL), "the review cases spec stubs the API and runs on next dev only");

const plate = { id: 40, plate_type: "CARRO PARTICULAR", plate_number: "ABC123", plate_to: null, quantity: 1, city: "PALMX", is_voided: false };
const order = (id: number, number: string) => ({ id, order_number: number, order_date: "2026-12-04", customer: `CLIENTE ${id}`, plates: [{ ...plate, id: id * 10 }] });
const customer = (id: number) => ({
  id, name: `PERSONA ${id} DE UNA EMPRESA CON NOMBRE LARGO`, type: "CLIENTE", document_type: "CÉDULA", document_number: "1000000001",
  phone: `300000000${id}`, email: null, municipality: null, company: null, order_count: 2, last_order_date: "2026-12-04",
});
const base = { fingerprint: "1", hint: null as string | null, is_postponed: false, plate_id: null as number | null, orders: [] as unknown[], customers: [] as unknown[] };
const CASES = [
  { ...base, key: "repeated_order_number:4000", kind: "repeated_order_number", value: "4000", orders: [order(1, "4000"), order(2, "4000")] },
  { ...base, key: "unknown_city:40", kind: "unknown_city", value: "PALMX", hint: "Parece Palmira.", plate_id: 40, orders: [order(4, "4002")] },
  { ...base, key: "shared_document:1", kind: "shared_document", value: "1000000001", customers: [customer(1), customer(2)] },
];

async function open(page: Page, path: string) {
  let store = [...CASES];
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["admin"] }, permissions: ["duplicates.review", "customers.manage", "records.delete"] } }),
  );
  await page.route("**/api/plates**", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("**/api/review-cases**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/cities")) return route.fulfill({ json: { items: ["CALI", "PALMIRA"] } });
    if (route.request().method() === "GET") return route.fulfill({ json: { items: store } });
    const body = route.request().postDataJSON() as Record<string, unknown>;
    writes.push({ path, body });
    store = store.filter((item) => item.key !== body.key);
    return route.fulfill({ status: 204 });
  });
  await page.goto(path);
  return writes;
}

const row = (page: Page, key: string) => page.locator(`[data-case-key="${key}"]`);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("the keyboard reaches a case, corrects its city and moves on", async ({ page }) => {
  const writes = await open(page, "/orders/duplicates");
  await row(page, "repeated_order_number:4000").click();
  await page.keyboard.press("ArrowDown");
  await expect(row(page, "unknown_city:40")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Caso abierto" })).toBeFocused();
  await expect(page.getByText("Parece Palmira.")).toBeVisible();
  await button(page, "Corregir ciudad").click();
  await expect(page.getByLabel("Ciudad", { exact: true })).toBeFocused();
  await page.keyboard.type("pal");
  await page.getByRole("option", { name: "PALMIRA" }).click();
  await button(page, "Guardar corrección").click();
  await expect(row(page, "shared_document:1")).toBeFocused();
  expect(writes).toEqual([
    { path: "/api/review-cases/correction", body: { key: "unknown_city:40", fingerprint: "1", target_id: 40, city: "PALMIRA" } },
  ]);
});

test("the type filter stays in the URL", async ({ page }) => {
  await open(page, "/orders/duplicates");
  await page.getByRole("combobox", { name: "Tipo de caso" }).click();
  await page.getByRole("option", { name: "Documento compartido (1)" }).click();
  await expect(page).toHaveURL(/type=shared_document/);
  await expect(page.getByText("1 caso por revisar")).toBeVisible();
});

test("at 375 px no case scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const { key } of CASES) {
    await open(page, `/orders/duplicates?case=${key}`);
    await expect(button(page, "Está bien así")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the cases have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      for (const { key } of CASES) {
        await open(page, `/orders/duplicates?case=${key}`);
        await expect(button(page, "Está bien así")).toBeVisible();
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        await page.screenshot({ path: `test-results/case-${key.split(":")[0]}-${colorScheme}.png`, fullPage: true });
      }
    });
  });
}
