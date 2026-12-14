import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { RolesScreen } from "@/features/roles";
import { SessionProvider } from "@/lib/auth";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const ADMIN_ME = { user: { id: 1, username: "admin" }, permissions: ["users.manage"] };
const PERMISSIONS = [
  { code: "orders.capture", label: "Registrar y editar órdenes" },
  { code: "declarations.review", label: "Revisar declaraciones" },
  { code: "production.view", label: "Ver el tablero de producción" },
  { code: "records.view", label: "Consultar registros" },
  { code: "inventory.manage", label: "Gestionar inventario" },
  { code: "users.manage", label: "Gestionar usuarios y roles" },
];
const ALL_CODES = PERMISSIONS.map((p) => p.code).sort();
const DETAILS = {
  admin: { name: "admin", label: "Administrador", is_system: true, user_count: 1, permissions: ALL_CODES },
  production: { name: "production", label: "Producción", is_system: true, user_count: 0, permissions: ["production.view"] },
  custom_bodega: { name: "custom_bodega", label: "Bodega", is_system: false, user_count: 2, permissions: ["inventory.manage"] },
  custom_despachos: { name: "custom_despachos", label: "Despachos", is_system: false, user_count: 0, permissions: ["records.view"] },
} as const;
const ROLES = [
  { name: "admin", label: "Administrador", is_system: true, user_count: 1, permission_count: ALL_CODES.length },
  { name: "production", label: "Producción", is_system: true, user_count: 0, permission_count: 1 },
  { name: "custom_bodega", label: "Bodega", is_system: false, user_count: 2, permission_count: 1 },
  { name: "custom_despachos", label: "Despachos", is_system: false, user_count: 0, permission_count: 3 },
];

let writes: { method: string; path: string; body: unknown }[] = [];

function mockApi(me: unknown = ADMIN_ME) {
  writes = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return json(200, me);
      if (path === "/api/permissions") return json(200, { items: PERMISSIONS });
      if (path === "/api/roles" && request.method === "POST") {
        const body = await request.json();
        writes.push({ method: "POST", path, body });
        if (body.label === "Bodega") {
          return json(409, { error: { code: "role_label_exists", message: "Ya existe un rol con ese nombre." } });
        }
        return json(201, { name: "custom_nuevo", label: body.label, is_system: false, user_count: 0, permissions: body.permissions });
      }
      if (path === "/api/roles") return json(200, { items: ROLES });
      const name = path.replace("/api/roles/", "") as keyof typeof DETAILS;
      const role = DETAILS[name];
      if (!role) return json(404, { error: { code: "not_found", message: "No encontramos lo que buscas." } });
      if (request.method === "PATCH") {
        const body = await request.json();
        writes.push({ method: "PATCH", path, body });
        return json(200, { ...role, ...body });
      }
      return json(200, role);
    }),
  );
}

function renderScreen(search = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory>
          <RolesScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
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

describe("roles screen", () => {
  it("tells a user without users.manage they have no access", async () => {
    mockApi({ user: { id: 2, username: "planta" }, permissions: ["production.view"] });
    renderScreen();
    expect(await screen.findByText("Sin permiso para esta pantalla")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("lists every role with its badge, permission count and user count", async () => {
    mockApi();
    renderScreen();
    const admin = await screen.findByRole("row", { name: /Administrador/ });
    expect(within(admin).getByText("Del sistema")).toBeInTheDocument();
    expect(within(admin).getByText("Todos")).toBeInTheDocument();
    const bodega = screen.getByRole("row", { name: /Bodega/ });
    expect(within(bodega).queryByText("Del sistema")).not.toBeInTheDocument();
    expect(within(bodega).getByText("1 permiso")).toBeInTheDocument();
    expect(within(bodega).getByText("2")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Despachos/ })).getByText("3 permisos")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByText(/custom_|production/)).not.toBeInTheDocument();
    expect(screen.getByText("4 roles")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Usuarios" })).toHaveAttribute("href", "/users");
  });

  it("shows admin read-only: every box ticked and disabled, no save or delete", async () => {
    mockApi();
    renderScreen("?role=admin");
    const dialog = await screen.findByRole("dialog", { name: "Administrador" });
    expect(
      await within(dialog).findByText("El rol Administrador siempre tiene todos los permisos y no se puede editar."),
    ).toBeInTheDocument();
    const boxes = within(dialog).getAllByRole("checkbox");
    expect(boxes).toHaveLength(PERMISSIONS.length);
    for (const box of boxes) {
      expect(box).toBeChecked();
      expect(box).toBeDisabled();
    }
    expect(within(dialog).queryByRole("button", { name: "Guardar cambios" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Eliminar rol" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("group", { name: "Ventas" })).toBeInTheDocument();
  });

  it("keeps a system role's label and says why it can't be deleted", async () => {
    mockApi();
    renderScreen("?role=production");
    const dialog = await screen.findByRole("dialog", { name: "Producción" });
    const label = await within(dialog).findByLabelText("Nombre del rol");
    expect(label).toBeDisabled();
    expect(label).toHaveAccessibleDescription("El nombre de un rol del sistema no se cambia.");
    const remove = within(dialog).getByRole("button", { name: "Eliminar rol" });
    expect(remove).toBeDisabled();
    expect(remove).toHaveAccessibleDescription("No se puede eliminar un rol del sistema.");

    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Consultar registros" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Cambios guardados")).toBeInTheDocument();
    expect(writes).toEqual([
      { method: "PATCH", path: "/api/roles/production", body: { permissions: ["production.view", "records.view"] } },
    ]);
  });

  it("says how many users hold a role that can't be deleted", async () => {
    mockApi();
    renderScreen("?role=custom_bodega");
    const dialog = await screen.findByRole("dialog", { name: "Bodega" });
    const remove = await within(dialog).findByRole("button", { name: "Eliminar rol" });
    expect(remove).toBeDisabled();
    expect(remove).toHaveAccessibleDescription("No se puede eliminar: 2 usuarios tienen este rol.");
  });

  it("saves only the changed label of a custom role and stays open", async () => {
    mockApi();
    renderScreen("?role=custom_despachos");
    const dialog = await screen.findByRole("dialog", { name: "Despachos" });
    const label = await within(dialog).findByLabelText("Nombre del rol");
    expect(within(dialog).getByRole("button", { name: "Eliminar rol" })).toBeEnabled();
    fireEvent.change(label, { target: { value: "Despachos sede norte" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Cambios guardados")).toBeInTheDocument();
    expect(writes).toEqual([{ method: "PATCH", path: "/api/roles/custom_despachos", body: { label: "Despachos sede norte" } }]);
    expect(await screen.findByRole("dialog", { name: "Despachos sede norte" })).toBeInTheDocument();
  });

  it("creates a role, and puts a taken label under Nombre del rol", async () => {
    mockApi();
    renderScreen("?role=new");
    const dialog = await screen.findByRole("dialog", { name: "Nuevo rol" });
    fireEvent.change(await within(dialog).findByLabelText("Nombre del rol"), { target: { value: "Bodega" } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Gestionar inventario" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear rol" }));

    expect(await within(dialog).findByText("Ya existe un rol con ese nombre.")).toBeInTheDocument();
    const label = within(dialog).getByLabelText("Nombre del rol");
    expect(label).toHaveAttribute("aria-invalid", "true");
    expect(label).toHaveValue("Bodega");

    fireEvent.change(label, { target: { value: "Bodega norte" } });
    await waitFor(() => expect(within(dialog).queryByText("Ya existe un rol con ese nombre.")).not.toBeInTheDocument());
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear rol" }));
    expect(await screen.findByText("Rol creado")).toBeInTheDocument();
    expect(writes.map((write) => write.body)).toEqual([
      { label: "Bodega", permissions: ["inventory.manage"] },
      { label: "Bodega norte", permissions: ["inventory.manage"] },
    ]);
  });

  it("shows the client rules on submit without calling the API", async () => {
    mockApi();
    renderScreen("?role=new");
    const dialog = await screen.findByRole("dialog", { name: "Nuevo rol" });
    await within(dialog).findByRole("checkbox", { name: "Gestionar inventario" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Crear rol" }));
    expect(await within(dialog).findByText("Escribe el nombre del rol.")).toBeInTheDocument();
    expect(within(dialog).getByText("Marca al menos un permiso.")).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it("says when the role in the URL doesn't exist", async () => {
    mockApi();
    renderScreen("?role=custom_nada");
    expect(await screen.findByText("No encontramos este rol")).toBeInTheDocument();
  });
});
