import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The customers screen on next dev, with the session and /api/customers
// stubbed by an in-memory store: a PATCH is seen by the next GETs and
// survives a reload. Behind the proxy it is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the customers spec stubs the API and runs on next dev only");

type Customer = {
  id: number;
  name: string;
  type: string | null;
  document_type: string | null;
  document_number: string | null;
  document_relation: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  neighborhood: string | null;
  municipality: string | null;
  parent: { id: number; name: string } | null;
};

const EMPTY = { document_relation: null, email: null, address: null, neighborhood: null, parent: null };

function seed(): Customer[] {
  return [
    { id: 12, name: "MARIA LOPEZ", type: "CLIENTE", document_type: "CÉDULA", document_number: "1020304050", phone: "3001112233", municipality: "PALMIRA", ...EMPTY, document_relation: "DUEÑO", address: "CALLE 1 # 2-3", neighborhood: "CENTRO" },
    { id: 20, name: "PTO.V", type: "EMPRESA", document_type: "NIT", document_number: "900123456", phone: "6022750000", municipality: null, ...EMPTY },
    { id: 31, name: "SIN DATOS HISTORICO", type: null, document_type: null, document_number: null, phone: null, municipality: null, ...EMPTY },
  ];
}

function error(route: Route, status: number, code: string, message: string) {
  return route.fulfill({ status, json: { error: { code, message } } });
}

async function signIn(page: Page) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["admin"] }, permissions: ["customers.manage"] } }),
  );
  await page.route("**/api/auth/refresh", (route) => error(route, 401, "not_authenticated", "Inicia sesión."));
}

// Kept per test: a reload keeps the routes, so it keeps the saved data too.
async function stubCustomers(page: Page) {
  const customers = seed();
  await page.route("**/api/customers**", async (route) => {
    if (route.request().url().endsWith("/municipalities")) return route.fulfill({ json: { items: ["CALI", "PALMIRA"] } });
    const request = route.request();
    const url = new URL(request.url());
    const [, id, sub] = url.pathname.match(/^\/api\/customers(?:\/(\d+))?(\/ownership-cards|\/users)?$/) ?? [];
    if (!id) {
      const q = (url.searchParams.get("q") ?? "").toUpperCase();
      const type = url.searchParams.get("type");
      const items = customers
        .filter((c) => !q || c.name.includes(q) || (c.document_number ?? "").includes(q))
        .filter((c) => !type || c.type === type)
        .map(({ id, name, type, document_type, document_number, phone, email, municipality, parent }) => ({
          id, name, type, document_type, document_number, phone, email, municipality, parent,
        }));
      return route.fulfill({ json: { items } });
    }
    const customer = customers.find((c) => c.id === Number(id));
    if (!customer) return error(route, 404, "not_found", "No encontramos lo que buscas.");
    if (sub) return route.fulfill({ json: { items: [] } });
    if (request.method() === "PATCH") {
      const { parent_customer_id, ...changes } = request.postDataJSON() as Partial<Customer> & { parent_customer_id?: number | null };
      const name = changes.name?.toUpperCase();
      if (name && customers.some((c) => c.id !== customer.id && c.name === name)) {
        return error(route, 409, "customer_name_exists", `Ya existe otro cliente con el nombre '${name}'.`);
      }
      Object.assign(customer, changes, name ? { name } : {});
      if (parent_customer_id !== undefined) {
        const company = customers.find((c) => c.id === parent_customer_id);
        customer.parent = company ? { id: company.id, name: company.name } : null;
      }
    }
    const parent = customers.find((c) => c.id === customer.parent?.id);
    const { name, document_type, document_number } = parent ?? customer;
    const members = customers.filter((c) => c.parent?.id === customer.id).map((c) => ({ id: c.id, name: c.name }));
    return route.fulfill({ json: { ...customer, members, billing: { name, document_type, document_number } } });
  });
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await stubCustomers(page);
});

test("an admin searches, edits the phone and still sees it after a reload", async ({ page }) => {
  await page.goto("/customers");
  await expect(page.getByRole("row", { name: /SIN DATOS HISTORICO/ })).toBeVisible();

  await page.getByRole("searchbox", { name: "Buscar por nombre o documento" }).fill("lopez");
  await expect(page).toHaveURL(/[?&]q=lopez/);
  await expect(page.getByRole("row", { name: /PTO\.V/ })).toHaveCount(0);
  await page.getByRole("row", { name: /MARIA LOPEZ/ }).click();

  const dialog = page.getByRole("dialog", { name: "MARIA LOPEZ" });
  await expect(page).toHaveURL(/[?&]customer=12/);
  await dialog.getByLabel("Teléfono").fill("3109998877");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Cliente guardado")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("dialog", { name: "MARIA LOPEZ" }).getByLabel("Teléfono")).toHaveValue("3109998877");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("row", { name: /MARIA LOPEZ/ })).toContainText("3109998877");
  await expect(page.getByRole("searchbox", { name: "Buscar por nombre o documento" })).toHaveValue("lopez");
});

test("a customer is put under a company, seen from both, and taken out", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/customers?customer=12");
  const person = page.getByRole("dialog", { name: "MARIA LOPEZ" });
  await person.getByRole("combobox", { name: "Pertenece a" }).click();
  await expect(page.getByRole("option", { name: "MARIA LOPEZ" })).toHaveCount(0);
  await page.getByRole("option", { name: "PTO.V" }).click();
  await person.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(person.getByText("Se factura con los datos de PTO.V.")).toBeVisible();
  expect((await new AxeBuilder({ page }).include("[role=dialog]").analyze()).violations).toEqual([]);

  await page.goto("/customers?customer=20");
  const company = page.getByRole("dialog", { name: "PTO.V" });
  await expect(company.getByRole("combobox", { name: "Pertenece a" })).toBeDisabled();
  await company.getByRole("region", { name: "Personas y sedes" }).getByRole("link", { name: "MARIA LOPEZ" }).click();

  await person.getByRole("combobox", { name: "Pertenece a" }).click();
  await page.getByRole("option", { name: "Ninguna empresa" }).click();
  await person.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(person.getByRole("combobox", { name: "Pertenece a" })).toHaveText("Ninguna empresa");
});

test("an old /customers/<id> link opens that customer's panel", async ({ page }) => {
  await page.goto("/customers/12");

  await expect(page).toHaveURL(/\/customers\?customer=12$/);
  await expect(page.getByRole("dialog", { name: "MARIA LOPEZ" })).toBeVisible();
});

test("a name that another customer has shows the API message under Nombre", async ({ page }) => {
  await page.goto("/customers?customer=12");
  const dialog = page.getByRole("dialog", { name: "MARIA LOPEZ" });
  const name = dialog.getByLabel("Nombre");
  await name.fill("PTO.V");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(name).toHaveAccessibleDescription("Ya existe otro cliente con el nombre 'PTO.V'.");
  await expect(name).toHaveAttribute("aria-invalid", "true");
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the list and the open panel have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await page.goto("/customers");
      await expect(page.getByRole("row", { name: /MARIA LOPEZ/ })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.getByRole("row", { name: /MARIA LOPEZ/ }).click();
      const dialog = page.getByRole("dialog", { name: "MARIA LOPEZ" });
      await expect(dialog.getByLabel("Nombre")).toHaveValue("MARIA LOPEZ");
      await expect(dialog.getByText("Sin tarjetas de propiedad")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
