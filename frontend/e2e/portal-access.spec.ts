import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// Acceso al portal, the forced password change and /portal on next dev, with
// /api/auth/*, the customer and its portal users stubbed by an in-memory
// store: the login checks the stored passwords, /me answers the signed-in
// user's must_change_password and customer, and PUT /me/password clears the
// flag. Behind the proxy it is skipped, like the users spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the portal access spec stubs the API and runs on next dev only");

const CUSTOMER = {
  id: 12,
  name: "TRAMITES DEL VALLE",
  type: "GESTOR",
  document_type: "NIT",
  document_number: "900123456",
  document_relation: null,
  phone: null,
  email: null,
  address: null,
  neighborhood: null,
  municipality: "PALMIRA",
  parent: null,
  members: [],
  billing: { name: "TRAMITES ANA", document_type: "CÉDULA", document_number: "1020304050" },
};

type StoredUser = {
  id: number;
  username: string;
  password: string;
  permissions: string[];
  customerId: number | null;
  mustChange: boolean;
  active: boolean;
  lastLogin: string | null;
};

function error(route: Route, status: number, code: string, message: string) {
  return route.fulfill({ status, json: { error: { code, message } } });
}

// What GET /api/customers/{id}/users answers: never the password.
function portalOut(user: StoredUser) {
  return {
    id: user.id,
    username: user.username,
    active: user.active,
    created_at: "2026-12-19T15:00:00Z",
    must_change_password: user.mustChange,
    last_login_at: user.lastLogin,
    invitation_pending: false,
  };
}

// Kept per test: a reload keeps the routes, so it keeps the store too.
async function stubApi(page: Page) {
  const users: StoredUser[] = [
    { id: 1, username: "admin", password: "adminclave123", permissions: ["customers.manage"], customerId: null, mustChange: false, active: true, lastLogin: null },
  ];
  let signedIn: StoredUser | null = users[0];
  const me = (user: StoredUser) => ({
    user: { id: user.id, username: user.username },
    permissions: user.permissions,
    must_change_password: user.mustChange,
    customer: user.customerId === null ? null : { id: CUSTOMER.id, name: CUSTOMER.name },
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
    user.lastLogin = "2026-12-19T16:00:00Z";
    return route.fulfill({ json: { user: { id: user.id, username: user.username, roles: [] }, permissions: user.permissions } });
  });
  await page.route("**/api/auth/me/password", (route) => {
    const body = route.request().postDataJSON() as { current_password: string; new_password: string };
    if (!signedIn) return error(route, 401, "not_authenticated", "Inicia sesión.");
    if (body.current_password !== signedIn.password) {
      return route.fulfill({
        status: 400,
        json: { error: { code: "invalid_fields", message: "Revisa los campos.", fields: { current_password: "La contraseña actual no es correcta." } } },
      });
    }
    signedIn.password = body.new_password;
    signedIn.mustChange = false;
    return route.fulfill({ json: { user: { id: signedIn.id, username: signedIn.username, roles: [] }, permissions: [] } });
  });
  await page.route("**/api/portal/**", (route) =>
    route.fulfill({ json: new URL(route.request().url()).pathname.endsWith("/open") ? { id: null, lines: [], updated_at: null } : { items: [] } }),
  );
  await page.route("**/api/customers**", (route) => {
    if (route.request().url().endsWith("/municipalities")) return route.fulfill({ json: { items: ["CALI", "PALMIRA"] } });
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/customers") return route.fulfill({ json: { items: [CUSTOMER] } });
    if (path === "/api/customers/12") return route.fulfill({ json: CUSTOMER });
    if (path === "/api/customers/12/ownership-cards") return route.fulfill({ json: { items: [] } });
    const portalUsers = () => users.filter((u) => u.customerId === CUSTOMER.id);
    if (path === "/api/customers/12/users" && request.method() === "POST") {
      const body = request.postDataJSON() as { email: string; temporary_password: string };
      if (users.some((u) => u.username === body.email)) return error(route, 409, "email_exists", "Ya hay un usuario con ese correo.");
      const user = {
        id: users.length + 1,
        username: body.email,
        password: body.temporary_password,
        permissions: [],
        customerId: CUSTOMER.id,
        mustChange: true,
        active: true,
        lastLogin: null,
      };
      users.push(user);
      return route.fulfill({ status: 201, json: portalOut(user) });
    }
    if (path === "/api/customers/12/users") return route.fulfill({ json: { items: portalUsers().map(portalOut) } });
    const user = portalUsers().find((u) => path === `/api/customers/12/users/${u.id}`);
    if (!user) return error(route, 404, "not_found", "No encontramos lo que buscas.");
    user.active = (request.postDataJSON() as { active: boolean }).active;
    return route.fulfill({ json: portalOut(user) });
  });
}

async function createPortalUser(page: Page) {
  await page.goto("/customers?customer=12");
  const section = page.getByRole("dialog", { name: CUSTOMER.name }).getByRole("region", { name: "Acceso al portal" });
  await expect(section.getByText("Este cliente aún no tiene usuarios del portal.")).toBeVisible();
  await section.getByRole("button", { name: "Usar contraseña temporal" }).click();
  await section.getByLabel("Correo", { exact: true }).fill("ana@tramites.example");
  await section.getByLabel("Contraseña temporal", { exact: true }).fill("Valle-2026-temporal");
  await section.getByRole("button", { name: "Crear usuario" }).click();
  return section;
}

// Staff close the panel, sign out, and the portal user signs in with the temporary password.
async function signInAsPortalUser(page: Page) {
  // The login page asks /me once it has hydrated: only then does its form post through the app.
  const loginReady = page.waitForResponse((response) => response.url().endsWith("/api/auth/me") && response.status() === 401);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "admin" }).click();
  await page.getByRole("menuitem", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await loginReady;
  await page.getByLabel("Usuario o correo", { exact: true }).fill("ana@tramites.example");
  await page.getByLabel("Contraseña", { exact: true }).fill("Valle-2026-temporal");
  await page.getByRole("button", { name: "Entrar" }).click();
  // The first visit compiles the page on next dev.
  await expect(page).toHaveURL(/\/account\/password$/, { timeout: 20_000 });
}

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test("a portal user created by staff changes the password first and then lands on /portal", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const section = await createPortalUser(page);

  const box = section.getByRole("region", { name: "Copia la contraseña ahora" });
  await expect(box.getByLabel("Contraseña temporal", { exact: true })).toHaveValue("Valle-2026-temporal");
  await box.getByRole("button", { name: "Copiar contraseña temporal" }).click();
  await expect(page.getByText("Copiada", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Valle-2026-temporal");
  await expect(section.getByRole("list", { name: "Usuarios del portal" })).toContainText("Debe cambiar la contraseña");
  await box.getByRole("button", { name: "Listo" }).click();
  await expect(box).toHaveCount(0);
  await expect(page.getByText("Valle-2026-temporal")).toHaveCount(0);

  await signInAsPortalUser(page);
  await expect(page.getByRole("heading", { name: "Cambia tu contraseña" })).toBeVisible();
  for (const blocked of ["/", "/customers", "/portal"]) {
    await page.goto(blocked);
    await expect(page).toHaveURL(/\/account\/password$/);
    await expect(page.getByRole("navigation", { name: "Principal" })).toHaveCount(0);
  }

  await page.getByLabel("Contraseña actual").fill("Valle-2026-temporal");
  await page.getByLabel("Nueva contraseña", { exact: true }).fill("mi-clave-nueva-2026");
  await page.getByLabel("Repite la nueva contraseña").fill("otra-clave-2026");
  await page.getByLabel("Contraseña actual").click();
  await expect(page.getByText("Las contraseñas no coinciden.")).toBeVisible();
  await page.getByLabel("Repite la nueva contraseña").fill("mi-clave-nueva-2026");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();

  await expect(page).toHaveURL(/\/portal$/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Mi pedido" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Principal" })).toHaveCount(0);
  await page.goto("/orders");
  await expect(page).toHaveURL(/\/portal$/);
});

test("a wrong current password shows the API message under Contraseña actual", async ({ page }) => {
  const section = await createPortalUser(page);
  await section.getByRole("button", { name: "Listo" }).click();
  await signInAsPortalUser(page);

  await page.getByLabel("Contraseña actual").fill("no-es-esta-clave");
  await page.getByLabel("Nueva contraseña", { exact: true }).fill("mi-clave-nueva-2026");
  await page.getByLabel("Repite la nueva contraseña").fill("mi-clave-nueva-2026");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page.getByLabel("Contraseña actual")).toHaveAccessibleDescription("La contraseña actual no es correcta.");
});

test("Desactivar turns the user off, and Deshacer turns it on again", async ({ page }) => {
  const section = await createPortalUser(page);
  await section.getByRole("button", { name: "Listo" }).click();
  const list = section.getByRole("list", { name: "Usuarios del portal" });
  await list.getByRole("button", { name: "Desactivar ana@tramites.example" }).click();
  await expect(list).toContainText("Inactivo");
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(list).toContainText("Activo");
  await expect(list.getByRole("button", { name: "Desactivar ana@tramites.example" })).toBeVisible();
});

test("staff who open /portal or /account/password end on /", async ({ page }) => {
  for (const path of ["/portal", "/account/password"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/$/);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the section and both pages have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      const section = await createPortalUser(page);
      await expect(section.getByRole("region", { name: "Copia la contraseña ahora" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await section.getByRole("button", { name: "Listo" }).click();
      await expect(section.getByLabel("Correo", { exact: true })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await signInAsPortalUser(page);
      await expect(page.getByRole("heading", { name: "Cambia tu contraseña" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.getByLabel("Contraseña actual").fill("Valle-2026-temporal");
      await page.getByLabel("Nueva contraseña", { exact: true }).fill("mi-clave-nueva-2026");
      await page.getByLabel("Repite la nueva contraseña").fill("mi-clave-nueva-2026");
      await page.getByRole("button", { name: "Cambiar contraseña" }).click();
      await expect(page.getByRole("heading", { name: "Mi pedido" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
