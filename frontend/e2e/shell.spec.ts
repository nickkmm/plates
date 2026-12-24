import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The shell on next dev, with the session stubbed: no backend needed. Behind
// the proxy only "/" reaches Next, and as a real user, so it is skipped there.
test.skip(Boolean(process.env.E2E_BASE_URL), "the shell spec stubs the API and runs on next dev only");

const ADMIN = [
  "orders.capture",
  "records.view",
  "records.delete",
  "duplicates.review",
  "customers.manage",
  "production.view",
  "production.manage",
  "production.deliver",
  "inventory.manage",
  "declarations.review",
  "customer_pedidos.review",
  "pricing.manage",
  "cash_summary.view",
  "users.manage",
];
const PRODUCTION_ONLY = ["production.view", "production.manage", "production.deliver"];
const GROUPS = ["Ventas", "Producción", "Declaraciones", "Administración"];

function unauthenticated() {
  return {
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ error: { code: "not_authenticated", message: "Inicia sesión." } }),
  };
}

// /api/auth/me answers this user until they log out; then every auth call is a 401.
async function signIn(page: Page, permissions: string[]) {
  let signedIn = true;
  await page.route("**/api/auth/me", (route) =>
    route.fulfill(
      signedIn
        ? { json: { user: { id: 1, username: "ana", roles: [] }, permissions } }
        : unauthenticated(),
    ),
  );
  await page.route("**/api/auth/refresh", (route) => route.fulfill(unauthenticated()));
  // The Declaraciones count: three waiting for review.
  await page.route("**/api/declarations?**", (route) =>
    route.fulfill({
      json: { items: [], counts: { to_review: 3, awaiting_notarization: 0, ready: 0, attended: 0, rejected: 0, all: 3 } },
    }),
  );
  await page.route("**/api/customer-pedidos**", (route) =>
    route.fulfill({ json: { items: [], counts: { to_attend: 2, returned: 0, attended: 0 } } }),
  );
  await page.route("**/api/auth/logout", (route) => {
    signedIn = false;
    return route.fulfill({ status: 204 });
  });
}

function sidebar(page: Page) {
  return page.getByRole("navigation", { name: "Principal" });
}

test("a Producción-only user sees only the Producción group", async ({ page }) => {
  await signIn(page, PRODUCTION_ONLY);
  await page.goto("/no-existe");

  await expect(sidebar(page).getByRole("heading", { name: "Producción" })).toBeVisible();
  await expect(sidebar(page).getByRole("link", { name: "Tablero" })).toHaveAttribute("href", "/production");
  for (const group of ["Ventas", "Declaraciones", "Administración"]) {
    await expect(sidebar(page).getByRole("heading", { name: group })).toHaveCount(0);
  }
});

test("an admin sees Inicio, the four groups and their eleven entries", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/no-existe");

  for (const group of GROUPS) {
    await expect(sidebar(page).getByRole("heading", { name: group, exact: true })).toBeVisible();
  }
  await expect(sidebar(page).getByRole("link")).toHaveCount(12);
  await expect(sidebar(page).getByRole("link", { name: /^Pedidos de clientes\s*, 2 por atender$/ })).toBeVisible();
});

test("Control+K opens the palette and Enter goes to the chosen screen", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/no-existe");
  await expect(sidebar(page)).toBeVisible();

  await page.keyboard.press("Control+K");
  const palette = page.getByRole("dialog", { name: "Buscar" });
  await expect(palette).toBeVisible();
  await page.keyboard.type("Inventario");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/inventory$/);
});

test("an unknown URL shows the not-found state inside the shell", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/no-existe");

  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  await expect(page.getByText("La página que buscas no existe o ya no está disponible.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/");
  await expect(page).toHaveTitle("Página no encontrada");
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the not-found page with the sidebar has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page, ADMIN);
      await page.goto("/no-existe");
      await expect(sidebar(page)).toBeVisible();
      await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();

      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  });
}

test("/ stays on Inicio, the active entry, and links a user with no block to their first screen", async ({ page }) => {
  await signIn(page, ["orders.capture"]);
  await page.goto("/");

  await expect(page.getByRole("link", { name: "Ir a Punto de venta" })).toHaveAttribute("href", "/orders/new");
  await expect(sidebar(page).getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/\/$/);
});

test("/ says Sin permisos to a user without permissions", async ({ page }) => {
  await signIn(page, []);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Sin permisos" })).toBeVisible();
  await expect(
    page.getByText("Tu usuario no tiene permisos asignados. Pide a un administrador que te asigne un rol."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("Cerrar sesión posts the logout and ends on /login", async ({ page }) => {
  await signIn(page, []);
  await page.goto("/");

  const logout = page.waitForRequest(
    (request) => request.url().endsWith("/api/auth/logout") && request.method() === "POST",
  );
  await page.getByRole("button", { name: "ana" }).click();
  await page.getByRole("menuitem", { name: "Cerrar sesión" }).click();

  await logout;
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
});

test.describe("at 375px", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("the sidebar is hidden and the menu button opens a drawer that Esc closes", async ({ page }) => {
    await signIn(page, ADMIN);
    await page.goto("/no-existe");
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    await expect(sidebar(page)).toBeHidden();

    const menu = page.getByRole("button", { name: "Abrir menú" });
    await menu.click();
    const drawer = page.getByRole("dialog", { name: "Menú" });
    await expect(drawer.getByRole("link", { name: "Punto de venta" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();
  });
});

test("the collapsed sidebar stays collapsed after a reload", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/no-existe");

  await page.getByRole("button", { name: "Contraer menú" }).click();
  await expect(page.getByRole("button", { name: "Expandir menú" })).toBeVisible();
  await page.reload();

  await expect(page.getByRole("button", { name: "Expandir menú" })).toBeVisible();
  await expect(sidebar(page).getByRole("link", { name: "Inventario" })).toBeVisible();
});
