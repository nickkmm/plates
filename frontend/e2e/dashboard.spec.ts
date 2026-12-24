import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Inicio on next dev, with the session, /api/dashboard and the board's list
// stubbed: the dashboard stub answers only the blocks the permissions open,
// like the API. Behind the proxy it is skipped, like the other screen specs.
test.skip(Boolean(process.env.E2E_BASE_URL), "the dashboard spec stubs the API and runs on next dev only");

const PRODUCTION_ONLY = ["production.view", "production.manage", "production.deliver"];
const ADMIN = [
  ...PRODUCTION_ONLY, "orders.capture", "records.view", "duplicates.review", "customers.manage", "inventory.manage",
  "declarations.review", "customer_pedidos.review", "pricing.manage", "cash_summary.view", "users.manage",
];
const BLOCKS = ["Producción", "Requiere atención", "Actividad reciente", "Placas registradas", "Láminas"];

// The last 14 days on the Bogota calendar.
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
const DAYS = [23, 31, 18, 0, 12, 27, 35, 41, 22, 9, 0, 16, 1, 19].map((count, index) => {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + index - 13);
  return { date: date.toISOString().slice(0, 10), count };
});
const dayMonth = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`;

function dashboard(permissions: string[]) {
  const may = (code: string) => permissions.includes(code);
  const at = new Date().toISOString();
  return {
    kpis: {
      orders_today: { count: 14, difference: 3 },
      plates_to_deliver: { plates: 32, orders: 7 },
      overdue_deliveries: { count: 2 },
      ...(may("cash_summary.view") && { cash_today: { total: 1840000, orders: 14 } }),
    },
    production: { pending: 5, in_progress: 8, ready: 3, delivered_today: 11 },
    ...(may("records.view") && { plates_by_day: DAYS }),
    attention: [
      { kind: "overdue_deliveries", count: 2, href: "/production?overdue=true", category: null, available: null },
      ...(may("customer_pedidos.review")
        ? [{ kind: "customer_pedidos_to_attend", count: 3, href: "/customer-pedidos", category: null, available: null }]
        : []),
      ...(may("inventory.manage") ? [{ kind: "low_blanks", count: null, href: "/inventory", category: "PÚBLICO", available: 18 }] : []),
    ],
    ...(may("inventory.manage") && {
      blanks: [
        { category: "CARRO PARTICULAR", available: 412, threshold: 50 },
        { category: "PÚBLICO", available: 18, threshold: 50 },
      ],
    }),
    activity: [
      { actor: "ana", text: "pasó el pedido 4127 a Lista para entregar", at, href: "/production?order=41" },
      { actor: null, text: "Pedido 4100 pasó a En realización", at: "2026-01-20T20:00:00Z", href: "/production?order=40" },
    ],
  };
}

// Signed out until POST /api/auth/login when `signedIn` is false.
async function stubApi(page: Page, permissions: string[], signedIn = true) {
  const unauthenticated = { status: 401, json: { error: { code: "not_authenticated", message: "Inicia sesión." } } };
  const me = { user: { id: 1, username: "ana", roles: [] }, permissions };
  const lists: URLSearchParams[] = [];
  await page.route("**/api/auth/me", (route) => route.fulfill(signedIn ? { json: me } : unauthenticated));
  await page.route("**/api/auth/refresh", (route) => route.fulfill(unauthenticated));
  await page.route("**/api/auth/login", (route) => {
    signedIn = true;
    return route.fulfill({ json: me });
  });
  await page.route("**/api/dashboard", (route) => route.fulfill({ json: dashboard(permissions) }));
  await page.route("**/api/production-orders**", (route) => {
    lists.push(new URL(route.request().url()).searchParams);
    return route.fulfill({ json: { items: [] } });
  });
  return lists;
}

function block(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

function greeting(page: Page) {
  return page.getByRole("heading", { level: 1, name: /^Buen(os días|as tardes|as noches), ana$/ });
}

test("signing in without next lands on Inicio", async ({ page }) => {
  await stubApi(page, ADMIN, false);
  await page.goto("/login");
  await page.getByLabel("Usuario").fill("ana");
  await page.getByLabel("Contraseña", { exact: true }).fill("secret");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(greeting(page)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});

test("an admin sees every block", async ({ page }) => {
  await stubApi(page, ADMIN);
  await page.goto("/");

  for (const name of BLOCKS) await expect(block(page, name)).toBeVisible();
  for (const kpi of ["Pedidos hoy", "Placas por entregar", "Caja de hoy"]) await expect(page.getByText(kpi, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cuadre de hoy" })).toHaveAttribute("href", "/cash-summary");
  await expect(block(page, "Requiere atención").getByRole("link", { name: /Pedidos de clientes por atender/ })).toHaveAttribute(
    "href",
    "/customer-pedidos",
  );
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link").first()).toHaveText("Inicio");
});

test("a production-only user sees no cash, chart or stock", async ({ page }) => {
  await stubApi(page, PRODUCTION_ONLY);
  await page.goto("/");

  for (const name of ["Producción", "Requiere atención", "Actividad reciente"]) await expect(block(page, name)).toBeVisible();
  for (const name of ["Placas registradas", "Láminas"]) await expect(block(page, name)).toHaveCount(0);
  await expect(page.getByText("Caja de hoy")).toHaveCount(0);
  await expect(page.getByText("Pedidos de clientes por atender")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Cuadre de hoy" })).toHaveCount(0);
});

test("a step opens the board with that status, and Limpiar filtros removes it", async ({ page }) => {
  const lists = await stubApi(page, ADMIN);
  await page.goto("/");
  await block(page, "Producción").getByRole("link", { name: /Lista para entregar/ }).click();

  await expect(page).toHaveURL(/\/production\?status=ready$/);
  await expect(page.getByText("Estado: Lista para entregar")).toBeVisible();
  expect(lists.at(-1)?.get("status")).toBe("ready");
  await page.getByRole("button", { name: "Limpiar filtros" }).first().click();
  await expect(page).toHaveURL(/\/production$/);
});

test("the overdue link opens the board with the overdue orders, and Limpiar filtros removes it", async ({ page }) => {
  const lists = await stubApi(page, ADMIN);
  await page.goto("/");
  await page.getByRole("link", { name: "Ver vencidas" }).click();

  await expect(page).toHaveURL(/\/production\?overdue=true$/);
  await expect(page.getByRole("button", { name: "Quitar filtro Entregas vencidas" })).toBeVisible();
  expect(lists.at(-1)?.get("status")).toBe("pending,in_progress,ready");
  expect(lists.at(-1)?.get("delivery_to")).toBe(DAYS[12].date);
  await page.getByRole("button", { name: "Limpiar filtros" }).first().click();
  await expect(page).toHaveURL(/\/production$/);
});

test("the chart is one tab stop with a tooltip per bar, and has a table", async ({ page }) => {
  await stubApi(page, ADMIN);
  await page.goto("/");
  const chart = block(page, "Placas registradas");
  const toggle = chart.getByRole("button", { name: "Ver como tabla" });

  await toggle.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("tooltip")).toHaveText(`19 placas · ${dayMonth(DAYS[13].date)}`);
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tooltip")).toHaveText(`1 placa · ${dayMonth(DAYS[12].date)}`);
  await page.keyboard.press("Tab");
  await expect(toggle).toBeFocused();

  await chart.getByRole("img").nth(1).hover();
  await expect(page.getByRole("tooltip")).toHaveText(`31 placas · ${dayMonth(DAYS[1].date)}`);

  await toggle.click();
  await expect(chart.getByRole("table").getByRole("row")).toHaveCount(15);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [1280, 768, 375]) {
    test.describe(`${colorScheme} at ${width}px`, () => {
      test.use({ colorScheme, viewport: { width, height: 800 } });

      test(`Inicio has no accessibility violations and no sideways scroll in ${colorScheme} at ${width}px`, async ({ page }) => {
        await stubApi(page, ADMIN);
        await page.goto("/");
        for (const name of BLOCKS) await expect(block(page, name)).toBeVisible();
        await expect(block(page, "Láminas").getByText("CARRO PARTICULAR")).toBeVisible();

        const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
        expect(scroll).toBeLessThanOrEqual(client);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    });
  }
}
