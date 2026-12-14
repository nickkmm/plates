import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { type ManagedUser, UsersScreen } from "@/features/users";
import { SessionProvider } from "@/lib/auth";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const ADMIN_ME = { user: { id: 1, username: "admin" }, permissions: ["users.manage"] };
const ROLES = [
  { name: "admin", label: "Administrador" },
  { name: "point_of_sale", label: "Punto de venta" },
  { name: "production", label: "Producción" },
];
const USERS: ManagedUser[] = [
  { id: 1, username: "admin", roles: ["admin"], active: true, created_at: "2026-01-05T15:00:00Z" },
  { id: 2, username: "planta", roles: ["production"], active: true, created_at: null },
  { id: 3, username: "planta.vieja", roles: ["production"], active: false, created_at: "2026-02-01T15:00:00Z" },
  { id: 4, username: "cajero", roles: ["point_of_sale", "production"], active: true, created_at: "2026-03-01T15:00:00Z" },
];

let created: unknown[] = [];

function mockApi(me: unknown = ADMIN_ME) {
  created = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return json(200, me);
      if (path === "/api/roles") return json(200, { items: ROLES });
      if (path === "/api/users" && request.method === "POST") {
        const body = await request.json();
        created.push(body);
        if (body.username === "admin") return json(409, { error: { code: "username_exists", message: "Ese usuario ya existe." } });
        return json(201, { id: 9, username: body.username, roles: body.roles, active: true, created_at: null });
      }
      if (path === "/api/users") return json(200, { items: USERS });
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderScreen(search = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory>
          <UsersScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

function rowNames() {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  // Radix Checkbox measures itself; jsdom has no ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("users screen", () => {
  it("tells a user without users.manage they have no access", async () => {
    mockApi({ user: { id: 2, username: "planta" }, permissions: ["production.view"] });
    renderScreen();
    expect(await screen.findByText("Sin permiso para esta pantalla")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("lists every user with role labels, state and date, and the header actions", async () => {
    mockApi();
    renderScreen();
    expect(await screen.findByRole("cell", { name: "Producción, Punto de venta" })).toBeInTheDocument();
    expect(rowNames()).toEqual(["admin", "planta", "planta.vieja", "cajero"]);
    const table = screen.getByRole("table");
    expect(within(table).queryByText(/point_of_sale|production/)).not.toBeInTheDocument();
    expect(within(table).getAllByText("Inactivo")).toHaveLength(1);
    expect(within(table).getByText("Sin fecha")).toBeInTheDocument();
    expect(within(table).getByText("05/01/2026")).toBeInTheDocument();
    expect(screen.getByText("4 usuarios")).toBeInTheDocument();
    expect(screen.getByText("Un usuario no se borra: se desactiva.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Roles y permisos" })).toHaveAttribute("href", "/usuarios/roles");
    expect(screen.getByRole("button", { name: "Nuevo usuario" })).toBeInTheDocument();
  });

  it("applies the role and state filters from the URL", async () => {
    mockApi();
    renderScreen("?role=production&active=true");
    await screen.findByRole("cell", { name: "planta" });
    expect(rowNames()).toEqual(["planta", "cajero"]);
    expect(screen.getByText("2 usuarios")).toBeInTheDocument();
  });

  it("offers to clear filters that match nobody", async () => {
    mockApi();
    renderScreen("?q=nadie");
    expect(await screen.findByText("Sin usuarios que coincidan con los filtros")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Limpiar filtros" }).at(-1)!);
    expect(await screen.findByText("4 usuarios")).toBeInTheDocument();
  });

  it("opens the create panel from ?user=new and puts a taken username under Usuario", async () => {
    mockApi();
    renderScreen("?user=new");
    const dialog = await screen.findByRole("dialog", { name: "Nuevo usuario" });
    fireEvent.change(await within(dialog).findByLabelText("Usuario"), { target: { value: "admin" } });
    fireEvent.change(within(dialog).getByLabelText("Contraseña"), { target: { value: "nuevaclave123" } });
    fireEvent.change(within(dialog).getByLabelText("Repite la contraseña"), { target: { value: "nuevaclave123" } });
    fireEvent.click(await within(dialog).findByRole("checkbox", { name: "Producción" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear usuario" }));

    expect(await within(dialog).findByText("Ese usuario ya existe.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Usuario")).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog).getByLabelText("Usuario")).toHaveValue("admin");
    expect(created).toEqual([
      { username: "admin", password: "nuevaclave123", password_confirm: "nuevaclave123", roles: ["production"] },
    ]);

    fireEvent.change(within(dialog).getByLabelText("Usuario"), { target: { value: "cajero.bodega" } });
    await waitFor(() => expect(within(dialog).queryByText("Ese usuario ya existe.")).not.toBeInTheDocument());
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear usuario" }));
    expect(await screen.findByText("Usuario creado")).toBeInTheDocument();
  });

  it("shows the client rules on submit without calling the API", async () => {
    mockApi();
    renderScreen("?user=new");
    const dialog = await screen.findByRole("dialog", { name: "Nuevo usuario" });
    await within(dialog).findByRole("checkbox", { name: "Producción" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear usuario" }));
    expect(await within(dialog).findByText("Elige al menos un rol.")).toBeInTheDocument();
    expect(within(dialog).getByText("La contraseña debe tener al menos 10 caracteres.")).toBeInTheDocument();
    expect(created).toEqual([]);
  });
});
