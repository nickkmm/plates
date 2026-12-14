import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The users screen on next dev, with /api/auth/*, /api/users and /api/roles
// stubbed by an in-memory store: each role maps to its permissions, the login
// checks the stored passwords and /me answers the union of the signed-in
// user's role permissions. Behind the proxy it is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the users spec stubs the API and runs on next dev only");

const ROLES = [
  { name: "admin", label: "Administrador" },
  { name: "point_of_sale", label: "Punto de venta" },
  { name: "production", label: "Producción" },
];
const PERMISSIONS: Record<string, string[]> = {
  admin: [
    "orders.capture",
    "records.view",
    "duplicates.review",
    "customers.manage",
    "production.view",
    "inventory.manage",
    "declarations.review",
    "pricing.manage",
    "cash_summary.view",
    "users.manage",
  ],
  point_of_sale: ["orders.capture", "records.view"],
  production: ["production.view", "records.view"],
};

type StoredUser = { id: number; username: string; password: string; roles: string[]; active: boolean; created_at: string | null };

function error(route: Route, status: number, code: string, message: string) {
  return route.fulfill({ status, json: { error: { code, message } } });
}

// What the API answers: never the password.
function out({ id, username, roles, active, created_at }: StoredUser) {
  return { id, username, roles: [...roles].sort(), active, created_at };
}

// Kept per test: a reload keeps the routes, so it keeps the store too.
async function stubApi(page: Page) {
  const users: StoredUser[] = [
    { id: 1, username: "admin", password: "adminclave123", roles: ["admin"], active: true, created_at: "2026-01-05T15:00:00Z" },
    { id: 2, username: "planta", password: "plantaclave123", roles: ["production"], active: true, created_at: null },
  ];
  let signedIn: StoredUser | null = users[0];
  const me = (user: StoredUser) => ({
    user: { id: user.id, username: user.username },
    permissions: [...new Set(user.roles.flatMap((role) => PERMISSIONS[role] ?? []))].sort(),
  });

  await page.route("**/api/auth/me", (route) =>
    signedIn ? route.fulfill({ json: me(signedIn) }) : error(route, 401, "not_authenticated", "Inicia sesión."),
  );
  await page.route("**/api/auth/refresh", (route) => error(route, 401, "not_authenticated", "Inicia sesión."));
  await page.route("**/api/auth/logout", (route) => {
    signedIn = null;
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/auth/login", (route) => {
    const { username, password } = route.request().postDataJSON() as { username: string; password: string };
    const user = users.find((u) => u.username === username.trim() && u.password === password && u.active);
    if (!user) return error(route, 401, "invalid_credentials", "Usuario o contraseña incorrectos.");
    signedIn = user;
    return route.fulfill({
      json: { user: { id: user.id, username: user.username, roles: user.roles }, permissions: me(user).permissions },
    });
  });
  await page.route("**/api/roles", (route) => route.fulfill({ json: { items: ROLES } }));
  await page.route("**/api/users**", (route) => {
    const request = route.request();
    const [, id] = new URL(request.url()).pathname.match(/^\/api\/users(?:\/(\d+))?$/) ?? [];
    if (!id && request.method() === "POST") {
      const body = request.postDataJSON() as { username: string; password: string; roles: string[] };
      if (users.some((u) => u.username === body.username)) return error(route, 409, "username_exists", "Ese usuario ya existe.");
      const user = { id: users.length + 1, username: body.username, password: body.password, roles: body.roles, active: true, created_at: "2026-12-13T15:00:00Z" };
      users.push(user);
      return route.fulfill({ status: 201, json: out(user) });
    }
    if (!id) return route.fulfill({ json: { items: users.map(out) } });
    const user = users.find((u) => u.id === Number(id));
    if (!user) return error(route, 404, "not_found", "No encontramos lo que buscas.");
    if (request.method() === "PATCH") {
      const changes = request.postDataJSON() as { roles?: string[]; active?: boolean };
      if (user.id === signedIn?.id && changes.roles && !changes.roles.includes("admin")) {
        return error(route, 409, "cannot_remove_own_admin", "No puedes quitarte el rol de administrador.");
      }
      Object.assign(user, changes);
    }
    return route.fulfill({ json: out(user) });
  });
}

function sidebar(page: Page) {
  return page.getByRole("navigation", { name: "Principal" });
}

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test("a user created with two roles signs in and sees both roles' entries", async ({ page }) => {
  await page.goto("/users");
  await page.getByRole("button", { name: "Nuevo usuario" }).click();
  const dialog = page.getByRole("dialog", { name: "Nuevo usuario" });
  await expect(page).toHaveURL(/[?&]user=new/);
  await dialog.getByLabel("Usuario").fill("cajero.bodega");
  await dialog.getByLabel("Contraseña", { exact: true }).fill("bodegaclave123");
  await dialog.getByLabel("Repite la contraseña").fill("bodegaclave123");
  await dialog.getByRole("checkbox", { name: "Producción" }).check();
  await dialog.getByRole("checkbox", { name: "Punto de venta" }).check();
  await dialog.getByRole("button", { name: "Crear usuario" }).click();

  await expect(page.getByText("Usuario creado")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Nuevo usuario" })).toBeFocused();
  await expect(page.getByRole("row", { name: /cajero\.bodega/ })).toContainText("Producción, Punto de venta");

  // The login page asks /me once it has hydrated: only then does its form post through the app.
  const loginReady = page.waitForResponse((response) => response.url().endsWith("/api/auth/me") && response.status() === 401);
  await page.getByRole("button", { name: "admin" }).click();
  await page.getByRole("menuitem", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await loginReady;
  await page.getByLabel("Usuario").fill("cajero.bodega");
  await page.getByLabel("Contraseña", { exact: true }).fill("bodegaclave123");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).not.toHaveURL(/\/login/);
  await expect(sidebar(page).getByRole("link", { name: "Tablero" })).toBeVisible();
  await expect(sidebar(page).getByRole("link", { name: "Punto de venta" })).toBeVisible();
  await expect(sidebar(page).getByRole("link", { name: "Usuarios" })).toHaveCount(0);
});

test("an admin who removes their own Administrador role sees why under Roles", async ({ page }) => {
  await page.goto("/users?user=1");
  const dialog = page.getByRole("dialog", { name: "admin" });
  const admin = dialog.getByRole("checkbox", { name: "Administrador" });
  await admin.uncheck();
  await dialog.getByRole("checkbox", { name: "Producción" }).check();
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();

  const roles = dialog.getByRole("group", { name: "Roles" });
  await expect(roles).toContainText("No puedes quitarte el rol de administrador.");
  await expect(roles).toHaveAccessibleDescription("No puedes quitarte el rol de administrador.");
  await expect(admin).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "Producción" })).toBeChecked();
});

test("the ?user= links open their panel after a reload", async ({ page }) => {
  await page.goto("/users?user=2");
  await page.reload();
  await expect(page.getByRole("dialog", { name: "planta" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "planta" }).getByRole("checkbox", { name: "Producción" })).toBeChecked();

  await page.goto("/users?user=new");
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Nuevo usuario" }).getByLabel("Usuario")).toBeVisible();
});

test("the filters live in the URL", async ({ page }) => {
  await page.goto("/users?role=production&active=true");
  await expect(page.getByRole("row", { name: /planta/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /^admin/ })).toHaveCount(0);
  await expect(page.getByText("1 usuario", { exact: true })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the list and the open panel have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await page.goto("/users");
      await expect(page.getByRole("row", { name: /planta/ })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.getByRole("row", { name: /planta/ }).click();
      const dialog = page.getByRole("dialog", { name: "planta" });
      await expect(dialog.getByRole("checkbox", { name: "Producción" })).toBeChecked();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
