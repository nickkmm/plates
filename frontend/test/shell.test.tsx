import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/(app)/page";
import { Providers } from "@/app/providers";
import { AppShell, registerCommands } from "@/features/shell";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({
  usePathname: () => "/no-existe",
  useRouter: () => router,
}));

type Handler = (request: Request) => Promise<Response> | Response;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let requests: Request[];
let pending: number;
const COUNTS = { awaiting_notarization: 1, ready: 2, attended: 4, rejected: 0 };
let assign: ReturnType<typeof vi.fn>;
let replace: ReturnType<typeof vi.fn>;

// /api/auth/me answers the user with these permissions; /api/auth/logout
// answers `logout` (204 by default).
function mockApi(permissions: string[], logout: Handler = () => new Response(null, { status: 204 })) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      requests.push(request);
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return json(200, { user: { id: 1, username: "ana" }, permissions });
      if (path === "/api/auth/logout") return logout(request);
      if (path === "/api/declarations") {
        return json(200, { items: [], counts: { ...COUNTS, to_review: pending, all: pending + 7 } });
      }
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderShell(children: React.ReactNode = <p>Contenido</p>) {
  return render(
    <Providers>
      <AppShell>{children}</AppShell>
    </Providers>,
  );
}

function pressCtrlK() {
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
}

beforeAll(() => {
  // cmdk measures its list and scrolls the selected item into view.
  Element.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  requests = [];
  pending = 3;
  assign = vi.fn();
  replace = vi.fn();
  router.push.mockClear();
  vi.stubGlobal("location", { ...window.location, pathname: "/no-existe", search: "", assign, replace });
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("app shell", () => {
  it("shows a skeleton and no navigation while the session loads", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    renderShell();

    expect(screen.getByRole("status")).toHaveTextContent("Cargando");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByText("Contenido")).not.toBeInTheDocument();
  });

  it("shows only the permitted groups and the page once signed in", async () => {
    mockApi(["production.view", "production.manage", "production.deliver"]);
    renderShell();

    const nav = await screen.findByRole("navigation", { name: "Principal" });
    expect(within(nav).getAllByRole("heading").map((heading) => heading.textContent)).toEqual(["Producción"]);
    expect(within(nav).getByRole("link", { name: "Tablero" })).toHaveAttribute("href", "/production");
    expect(screen.getByText("Contenido")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ana" })).toBeInTheDocument();
  });

  it("opens the palette with Ctrl+K and goes to an entry with a full page load", async () => {
    mockApi(["production.view", "orders.capture"]);
    renderShell();
    await screen.findByRole("navigation", { name: "Principal" });

    pressCtrlK();
    const dialog = await screen.findByRole("dialog", { name: "Buscar" });
    expect(within(dialog).getByRole("combobox", { name: "Buscar pantallas y acciones" })).toHaveFocus();
    expect(within(dialog).getByRole("option", { name: "Nuevo pedido" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("option", { name: "Cuadre de hoy" })).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "punto de" } });
    fireEvent.click(within(dialog).getByRole("option", { name: "Punto de venta" }));

    expect(assign).toHaveBeenCalledWith("/ingest");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("goes to a Next entry through the router", async () => {
    mockApi(["production.view"]);
    renderShell();
    await screen.findByRole("navigation", { name: "Principal" });

    pressCtrlK();
    const dialog = await screen.findByRole("dialog", { name: "Buscar" });
    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "tabl" } });
    expect(within(dialog).getAllByRole("option").map((option) => option.textContent)).toEqual(["Tablero"]);
    fireEvent.click(within(dialog).getByRole("option", { name: "Tablero" }));

    expect(router.push).toHaveBeenCalledWith("/production");
    expect(assign).not.toHaveBeenCalled();
  });

  it("says Sin resultados when nothing matches", async () => {
    mockApi(["inventory.manage"]);
    renderShell();
    await screen.findByRole("navigation", { name: "Principal" });

    pressCtrlK();
    const dialog = await screen.findByRole("dialog", { name: "Buscar" });
    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "zzz" } });

    expect(await within(dialog).findByText("Sin resultados.")).toBeInTheDocument();
  });

  it("logs out through the API and then loads /login", async () => {
    mockApi(["records.view"]);
    renderShell();

    fireEvent.keyDown(await screen.findByRole("button", { name: "ana" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Cerrar sesión" }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith("/login"));
    const logout = requests.find((request) => new URL(request.url).pathname === "/api/auth/logout");
    expect(logout?.method).toBe("POST");
  });

  it("stays on the page with a toast when the logout fails", async () => {
    mockApi(["records.view"], () => json(500, { error: { code: "internal", message: "x" } }));
    renderShell();

    fireEvent.keyDown(await screen.findByRole("button", { name: "ana" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Cerrar sesión" }));

    expect(await screen.findByText("No pudimos cerrar la sesión. Inténtalo de nuevo.")).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });

  it("keeps the sidebar collapsed in localStorage across a reload", async () => {
    mockApi(["records.view"]);
    const first = renderShell();

    fireEvent.click(await screen.findByRole("button", { name: "Contraer menú" }));
    expect(window.localStorage.getItem("shell.sidebar-collapsed")).toBe("true");
    expect(screen.getByRole("button", { name: "Expandir menú" })).toHaveAttribute("aria-expanded", "false");
    // In the rail the entry keeps its accessible name.
    expect(screen.getByRole("link", { name: "Pedidos" })).toBeInTheDocument();
    first.unmount();

    renderShell();
    expect(await screen.findByRole("button", { name: "Expandir menú" })).toBeInTheDocument();
  });
});

describe("the Declaraciones count", () => {
  const declarationRequests = () => requests.filter((request) => new URL(request.url).pathname === "/api/declarations");

  it("shows how many wait for review on the entry, which goes to /declarations", async () => {
    mockApi(["declarations.review"]);
    renderShell();
    const nav = await screen.findByRole("navigation", { name: "Principal" });

    const link = await within(nav).findByRole("link", { name: "Declaraciones, 3 por revisar" });
    expect(link).toHaveAttribute("href", "/declarations");
    expect(new URL(declarationRequests()[0].url).search).toBe("?stage=to_review");
  });

  it("keeps the count in the collapsed rail", async () => {
    mockApi(["declarations.review"]);
    renderShell();
    fireEvent.click(await screen.findByRole("button", { name: "Contraer menú" }));

    expect(await screen.findByRole("link", { name: "Declaraciones, 3 por revisar" })).toBeInTheDocument();
  });

  it("shows no count when none is waiting", async () => {
    pending = 0;
    mockApi(["declarations.review"]);
    renderShell();
    const nav = await screen.findByRole("navigation", { name: "Principal" });

    await waitFor(() => expect(declarationRequests()).toHaveLength(1));
    expect(within(nav).getByRole("link", { name: "Declaraciones" })).toBeInTheDocument();
  });

  it("asks nothing and shows no entry without declarations.review", async () => {
    mockApi(["production.view"]);
    renderShell();
    const nav = await screen.findByRole("navigation", { name: "Principal" });

    expect(within(nav).queryByRole("link", { name: /^Declaraciones/ })).not.toBeInTheDocument();
    expect(declarationRequests()).toEqual([]);
  });
});

describe("registerCommands", () => {
  const source = {
    id: "plates",
    heading: "Placas",
    permission: "records.view",
    getCommands: (query: string) => [{ id: "abc123", label: `Placa ${query || "ABC123"}`, href: "/records?q=ABC123" }],
  };

  it("shows a registered source under its heading to a user with its permission, until unregistered", async () => {
    const unregister = registerCommands(source);
    mockApi(["records.view"]);
    renderShell();
    await screen.findByRole("navigation", { name: "Principal" });

    pressCtrlK();
    const dialog = await screen.findByRole("dialog", { name: "Buscar" });
    expect(await within(dialog).findByText("Placas")).toBeInTheDocument();
    expect(within(dialog).getByRole("option", { name: "Placa ABC123" })).toBeInTheDocument();

    act(() => unregister());
    expect(within(dialog).queryByText("Placas")).not.toBeInTheDocument();
  });

  it("hides the source from a user without its permission", async () => {
    const unregister = registerCommands(source);
    mockApi(["inventory.manage"]);
    renderShell();
    await screen.findByRole("navigation", { name: "Principal" });

    pressCtrlK();
    const dialog = await screen.findByRole("dialog", { name: "Buscar" });
    expect(within(dialog).getByRole("option", { name: "Inventario" })).toBeInTheDocument();
    expect(within(dialog).queryByText("Placas")).not.toBeInTheDocument();
    unregister();
  });
});

describe("/ landing", () => {
  it("replaces the location with the first permitted screen", async () => {
    mockApi(["records.view", "production.view"]);
    renderShell(<HomePage />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/production"));
  });

  it("says Sin permisos to a user with none", async () => {
    mockApi([]);
    renderShell(<HomePage />);

    expect(await screen.findByRole("heading", { name: "Sin permisos" })).toBeInTheDocument();
    expect(
      screen.getByText("Tu usuario no tiene permisos asignados. Pide a un administrador que te asigne un rol."),
    ).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
