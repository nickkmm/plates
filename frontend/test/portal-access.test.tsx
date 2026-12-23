import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { type Customer, CustomersScreen, PORTAL_TYPE_MESSAGE, type PortalUser } from "@/features/customers";
import { SessionProvider } from "@/lib/auth";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const GESTOR: Customer = {
  id: 12,
  name: "TRAMITES ANA",
  type: "GESTOR",
  document_type: "CÉDULA",
  document_number: "1020304050",
  document_relation: null,
  phone: null,
  email: null,
  address: null,
  neighborhood: null,
  municipality: null,
  parent: null,
  members: [],
  billing: { name: "TRAMITES ANA", document_type: "CÉDULA", document_number: "1020304050" },
};
const ANA: PortalUser = {
  id: 40,
  username: "gestor.ana",
  active: true,
  created_at: "2026-12-01T15:00:00Z",
  must_change_password: false,
  last_login_at: "2026-12-15T19:42:00Z",
};

let customer: Customer;
let users: PortalUser[];
let requests: { method: string; path: string; body: unknown }[];
let createAnswer: ((body: { username: string; temporary_password: string }) => Response) | null;
let permissions: string[];

// /api/auth/me, the customer, its ownership cards and an in-memory list of portal users.
function mockApi() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      const body = request.method === "GET" ? null : await request.clone().json();
      requests.push({ method: request.method, path, body });
      if (path === "/api/auth/me") {
        return json(200, { user: { id: 1, username: "admin" }, permissions, must_change_password: false, customer: null });
      }
      if (path === "/api/customers") return json(200, { items: [] });
      if (path === "/api/customers/12") return json(200, customer);
      if (path === "/api/customers/12/ownership-cards") return json(200, { items: [] });
      if (path === "/api/customers/12/users" && request.method === "GET") return json(200, { items: users });
      if (path === "/api/customers/12/users") {
        if (createAnswer) return createAnswer(body);
        const user = { ...ANA, id: 41, username: body.username, must_change_password: true, last_login_at: null };
        users = [...users, user];
        return json(201, user);
      }
      const match = path.match(/^\/api\/customers\/12\/users\/(\d+)$/);
      if (match && request.method === "PATCH") {
        users = users.map((user) => (user.id === Number(match[1]) ? { ...user, active: body.active } : user));
        return json(200, users.find((user) => user.id === Number(match[1])));
      }
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams="?customer=12" hasMemory>
          <CustomersScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
  return client;
}

async function openSection() {
  renderPanel();
  const dialog = await screen.findByRole("dialog", { name: customer.name });
  return within(dialog).getByRole("region", { name: "Acceso al portal" });
}

const writeText = vi.fn(async () => {});

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  customer = GESTOR;
  users = [ANA];
  requests = [];
  createAnswer = null;
  permissions = ["customers.manage"];
  writeText.mockClear();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  mockApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Acceso al portal", () => {
  it("lists the users with their state and last login", async () => {
    const section = await openSection();
    const list = await within(section).findByRole("list", { name: "Usuarios del portal" });
    expect(within(list).getByText("gestor.ana")).toBeInTheDocument();
    expect(within(list).getByText("Activo")).toBeInTheDocument();
    expect(within(list).getByText("Último ingreso 15/12/2026 14:42")).toBeInTheDocument();
    expect(within(section).getByText("1 usuario")).toBeInTheDocument();
  });

  it("shows the new password once, with Copiar, and drops it after Listo", async () => {
    const section = await openSection();
    fireEvent.change(within(section).getByLabelText("Usuario"), { target: { value: "gestor.luis" } });
    fireEvent.change(within(section).getByLabelText("Contraseña temporal"), { target: { value: "Valle-2026-temporal" } });
    fireEvent.click(within(section).getByRole("button", { name: "Crear usuario" }));

    const box = await within(section).findByRole("region", { name: "Copia la contraseña ahora" });
    expect(within(box).getByLabelText("Contraseña temporal")).toHaveValue("Valle-2026-temporal");
    expect(within(box).getByLabelText("Usuario")).toHaveValue("gestor.luis");
    expect(requests.find((request) => request.method === "POST")?.body).toEqual({
      username: "gestor.luis",
      temporary_password: "Valle-2026-temporal",
    });
    expect(await within(section).findByText("gestor.luis")).toBeInTheDocument();
    expect(within(section).getByText("Debe cambiar la contraseña")).toBeInTheDocument();

    fireEvent.click(within(box).getByRole("button", { name: "Copiar contraseña temporal" }));
    expect(writeText).toHaveBeenCalledWith("Valle-2026-temporal");
    expect(await screen.findByText("Copiada")).toBeInTheDocument();

    fireEvent.click(within(box).getByRole("button", { name: "Listo" }));
    expect(within(section).queryByRole("region", { name: "Copia la contraseña ahora" })).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("Valle-2026-temporal")).not.toBeInTheDocument();
    expect(within(section).getByLabelText("Usuario")).toHaveValue("");
  });

  it("puts username_exists under Usuario and keeps the typed values", async () => {
    createAnswer = () => json(409, { error: { code: "username_exists", message: "Ese usuario ya existe." } });
    const section = await openSection();
    fireEvent.change(within(section).getByLabelText("Usuario"), { target: { value: "gestor.ana" } });
    fireEvent.change(within(section).getByLabelText("Contraseña temporal"), { target: { value: "Valle-2026-temporal" } });
    fireEvent.click(within(section).getByRole("button", { name: "Crear usuario" }));

    const username = within(section).getByLabelText("Usuario");
    await waitFor(() => expect(username).toHaveAccessibleDescription("Ese usuario ya existe."));
    expect(username).toHaveValue("gestor.ana");
    expect(within(section).getByLabelText("Contraseña temporal")).toHaveValue("Valle-2026-temporal");
    expect(within(section).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("refuses a 9-character password on blur", async () => {
    const section = await openSection();
    const password = within(section).getByLabelText("Contraseña temporal");
    fireEvent.change(password, { target: { value: "123456789" } });
    fireEvent.blur(password);
    expect(await within(section).findByText("La contraseña debe tener al menos 10 caracteres.")).toBeInTheDocument();
  });

  it("shows why an ineligible customer has no form, and Editar tipo focuses the type", async () => {
    customer = { ...GESTOR, type: "CLIENTE" };
    const section = await openSection();
    expect(within(section).getByText(PORTAL_TYPE_MESSAGE)).toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: "Crear usuario" })).not.toBeInTheDocument();
    expect(await within(section).findByText("gestor.ana")).toBeInTheDocument();

    fireEvent.click(within(section).getByRole("button", { name: "Editar tipo" }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Tipo de cliente" })).toHaveFocus());
  });

  it("offers Completar documento without a document number, and the form once one is saved", async () => {
    customer = { ...GESTOR, document_number: null };
    const section = await openSection();
    fireEvent.click(within(section).getByRole("button", { name: "Completar documento" }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Tipo de documento" })).toHaveFocus());

    // The PATCH answers the saved customer, which now has its number.
    customer = GESTOR;
    const dialog = screen.getByRole("dialog", { name: GESTOR.name });
    fireEvent.change(within(dialog).getByLabelText("N.º de documento"), { target: { value: "1020304050" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
    expect(await within(section).findByRole("button", { name: "Crear usuario" })).toBeInTheDocument();
  });

  it("deactivates with a PATCH, and Deshacer turns the user on again", async () => {
    const section = await openSection();
    fireEvent.click(await within(section).findByRole("button", { name: "Desactivar gestor.ana" }));

    expect(await within(section).findByText("Inactivo")).toBeInTheDocument();
    expect(requests.filter((request) => request.method === "PATCH").map((request) => request.body)).toEqual([{ active: false }]);
    expect(await screen.findByText("Usuario desactivado")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(await within(section).findByText("Activo")).toBeInTheDocument();
    expect(requests.filter((request) => request.method === "PATCH").map((request) => request.body)).toEqual([
      { active: false },
      { active: true },
    ]);
  });

  it("asks nothing about portal users without customers.manage", async () => {
    permissions = ["records.view"];
    renderPanel();
    expect(await screen.findByText("Sin permiso para esta pantalla")).toBeInTheDocument();
    expect(requests.some((request) => request.path.endsWith("/users"))).toBe(false);
  });
});
