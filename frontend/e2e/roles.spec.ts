import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The roles screen on next dev, with /api/auth/*, /api/roles, /api/permissions
// and /api/users stubbed by an in-memory store: each role holds its
// permissions, the login checks the stored passwords and /me answers the
// union of the signed-in user's role permissions. Behind the proxy it is
// skipped, like the users spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the roles spec stubs the API and runs on next dev only");

const CATALOG = [
  { code: "orders.capture", label: "Registrar y editar órdenes" },
  { code: "cash_summary.view", label: "Ver el cuadre de caja" },
  { code: "declarations.review", label: "Revisar declaraciones" },
  { code: "production.view", label: "Ver el tablero de producción" },
  { code: "records.view", label: "Consultar registros" },
  { code: "inventory.manage", label: "Gestionar inventario" },
  { code: "pricing.manage", label: "Editar precios" },
  { code: "customers.manage", label: "Gestionar clientes" },
  { code: "users.manage", label: "Gestionar usuarios y roles" },
];

type StoredRole = { name: string; label: string; is_system: boolean; permissions: string[] };
type StoredUser = { id: number; username: string; password: string; roles: string[]; active: boolean; created_at: string | null };

function error(route: Route, status: number, code: string, message: string) {
  return route.fulfill({ status, json: { error: { code, message } } });
}

// Kept per test: a reload keeps the routes, so it keeps the store too.
async function stubApi(page: Page) {
  const roles: StoredRole[] = [
    { name: "admin", label: "Administrador", is_system: true, permissions: CATALOG.map((p) => p.code).sort() },
    { name: "point_of_sale", label: "Punto de venta", is_system: true, permissions: ["orders.capture", "records.view"] },
    { name: "production", label: "Producción", is_system: true, permissions: ["production.view", "records.view"] },
    { name: "custom_despachos", label: "Despachos", is_system: false, permissions: ["records.view"] },
  ];
  const users: StoredUser[] = [
    { id: 1, username: "admin", password: "adminclave123", roles: ["admin"], active: true, created_at: "2026-01-05T15:00:00Z" },
    { id: 2, username: "planta", password: "plantaclave123", roles: ["production"], active: true, created_at: null },
  ];
  let signedIn: StoredUser | null = users[0];
  const userCount = (name: string) => users.filter((user) => user.roles.includes(name)).length;
  const detail = (role: StoredRole) => ({ ...role, user_count: userCount(role.name) });
  const summary = ({ name, label, is_system, permissions }: StoredRole) => ({
    name,
    label,
    is_system,
    user_count: userCount(name),
    permission_count: permissions.length,
  });
  const me = (user: StoredUser) => ({
    user: { id: user.id, username: user.username },
    permissions: [...new Set(user.roles.flatMap((name) => roles.find((role) => role.name === name)?.permissions ?? []))].sort(),
  });
  const userOut = ({ id, username, roles: names, active, created_at }: StoredUser) => ({
    id,
    username,
    roles: [...names].sort(),
    active,
    created_at,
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
  await page.route("**/api/permissions", (route) => route.fulfill({ json: { items: CATALOG } }));
  await page.route("**/api/roles**", (route) => {
    const request = route.request();
    const [, name] = new URL(request.url()).pathname.match(/^\/api\/roles(?:\/([A-Za-z0-9_]+))?$/) ?? [];
    if (!name && request.method() === "POST") {
      const body = request.postDataJSON() as { label: string; permissions: string[] };
      if (roles.some((role) => role.label === body.label.trim())) {
        return error(route, 409, "role_label_exists", "Ya existe un rol con ese nombre.");
      }
      const role = { name: `custom_${roles.length}`, label: body.label.trim(), is_system: false, permissions: [...body.permissions].sort() };
      roles.push(role);
      return route.fulfill({ status: 201, json: detail(role) });
    }
    if (!name) return route.fulfill({ json: { items: roles.map(summary) } });
    const role = roles.find((r) => r.name === name);
    if (!role) return error(route, 404, "not_found", "No encontramos lo que buscas.");
    if (request.method() === "PATCH") {
      Object.assign(role, request.postDataJSON());
    }
    if (request.method() === "DELETE") {
      if (userCount(name) > 0) return error(route, 409, "role_in_use", "No se puede eliminar un rol con usuarios asignados.");
      roles.splice(roles.indexOf(role), 1);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: detail(role) });
  });
  await page.route("**/api/users**", (route) => {
    const request = route.request();
    const [, id] = new URL(request.url()).pathname.match(/^\/api\/users(?:\/(\d+))?$/) ?? [];
    if (!id) return route.fulfill({ json: { items: users.map(userOut) } });
    const user = users.find((u) => u.id === Number(id));
    if (!user) return error(route, 404, "not_found", "No encontramos lo que buscas.");
    if (request.method() === "PATCH") Object.assign(user, request.postDataJSON());
    return route.fulfill({ json: userOut(user) });
  });
}

function sidebar(page: Page) {
  return page.getByRole("navigation", { name: "Principal" });
}

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test("a role created here, assigned in /users, gives its user the Inventario entry", async ({ page }) => {
  await page.goto("/users");
  await page.getByRole("link", { name: "Roles y permisos" }).click();
  await expect(page).toHaveURL(/\/users\/roles$/);
  await expect(sidebar(page).getByRole("link", { name: "Usuarios" })).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "Nuevo rol" }).click();
  await expect(page).toHaveURL(/[?&]role=new/);
  const dialog = page.getByRole("dialog", { name: "Nuevo rol" });
  await dialog.getByLabel("Nombre del rol").fill("Bodega");
  await dialog.getByRole("group", { name: "Producción" }).getByRole("checkbox", { name: "Gestionar inventario" }).check();
  await dialog.getByRole("button", { name: "Crear rol" }).click();

  await expect(page.getByText("Rol creado")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Nuevo rol" })).toBeFocused();
  await expect(page.getByRole("row", { name: /Bodega/ })).toContainText("1 permiso");

  await page.getByRole("link", { name: "Usuarios" }).first().click();
  await page.getByRole("row", { name: /planta/ }).click();
  const user = page.getByRole("dialog", { name: "planta" });
  await user.getByRole("checkbox", { name: "Bodega" }).check();
  await user.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados")).toBeVisible();

  // The login page asks /me once it has hydrated: only then does its form post through the app.
  const loginReady = page.waitForResponse((response) => response.url().endsWith("/api/auth/me") && response.status() === 401);
  await user.getByRole("button", { name: "Cerrar" }).click();
  await page.getByRole("button", { name: "admin" }).click();
  await page.getByRole("menuitem", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await loginReady;
  await page.getByLabel("Usuario").fill("planta");
  await page.getByLabel("Contraseña", { exact: true }).fill("plantaclave123");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).not.toHaveURL(/\/login/);
  await expect(sidebar(page).getByRole("link", { name: "Inventario" })).toBeVisible();
});

test("a role with users can't be deleted, and says why", async ({ page }) => {
  await page.goto("/users/roles?role=production");
  const dialog = page.getByRole("dialog", { name: "Producción" });
  const remove = dialog.getByRole("button", { name: "Eliminar rol" });
  await expect(remove).toBeDisabled();
  await expect(dialog.getByText("No se puede eliminar un rol del sistema.")).toBeVisible();

  await page.goto("/users/roles");
  await page.getByRole("button", { name: "Nuevo rol" }).click();
  const create = page.getByRole("dialog", { name: "Nuevo rol" });
  await create.getByLabel("Nombre del rol").fill("Bodega");
  await create.getByRole("checkbox", { name: "Gestionar inventario" }).check();
  await create.getByRole("button", { name: "Crear rol" }).click();
  await expect(create).toBeHidden();

  await page.goto("/users?user=2");
  const user = page.getByRole("dialog", { name: "planta" });
  await user.getByRole("checkbox", { name: "Bodega" }).check();
  await user.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cambios guardados")).toBeVisible();

  await page.goto("/users/roles");
  await page.getByRole("row", { name: /Bodega/ }).click();
  const bodega = page.getByRole("dialog", { name: "Bodega" });
  await expect(bodega.getByRole("button", { name: "Eliminar rol" })).toBeDisabled();
  await expect(bodega.getByText("No se puede eliminar: 1 usuario tiene este rol.")).toBeVisible();
  await expect(bodega.getByRole("button", { name: "Eliminar rol" })).toHaveAccessibleDescription(
    "No se puede eliminar: 1 usuario tiene este rol.",
  );
});

test("a role without users is deleted after its confirmation", async ({ page }) => {
  await page.goto("/users/roles?role=custom_despachos");
  const dialog = page.getByRole("dialog", { name: "Despachos" });
  await dialog.getByRole("button", { name: "Eliminar rol" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Eliminar el rol Despachos" });
  await expect(confirm).toContainText("Ningún usuario tiene este rol. No se puede deshacer.");
  await confirm.getByRole("button", { name: "Eliminar rol" }).click();

  await expect(page.getByText("Rol eliminado")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("row", { name: /Despachos/ })).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the list and the open panel have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await page.goto("/users/roles");
      await expect(page.getByRole("row", { name: /Despachos/ })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.getByRole("row", { name: /Despachos/ }).click();
      const dialog = page.getByRole("dialog", { name: "Despachos" });
      await expect(dialog.getByRole("checkbox", { name: "Consultar registros" })).toBeChecked();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.goto("/users/roles?role=admin");
      await expect(page.getByRole("dialog", { name: "Administrador" }).getByRole("checkbox").first()).toBeDisabled();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
