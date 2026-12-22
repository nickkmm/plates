import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { type Customer, CustomersScreen, customerKeys } from "@/features/customers";
import { SessionProvider } from "@/lib/auth";

type Handler = (request: Request) => Response | Promise<Response>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const ME = { user: { id: 1, username: "ana", roles: ["admin"] }, permissions: ["customers.manage"] };
const CLIENTE: Customer = {
  id: 12,
  name: "MARIA LOPEZ",
  type: "CLIENTE",
  document_type: "CÉDULA",
  document_number: "1020304050",
  document_relation: "DUEÑO",
  phone: "3001112233",
  email: "maria@correo.com",
  address: "CALLE 1 # 2-3",
  neighborhood: "CENTRO",
  municipality: "PALMIRA",
  parent: null,
  members: [],
  billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
};

let patches: unknown[];

// /api/auth/me signs in a customers.manage user; each /api/customers path answers its handler.
function mockApi(routes: { list?: Handler; detail?: Handler; cards?: Handler; patch?: Handler; me?: unknown }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return json(200, routes.me ?? ME);
      if (path === "/api/customers") return routes.list ? routes.list(request) : json(200, { items: [] });
      if (/^\/api\/customers\/\d+\/users$/.test(path)) return json(200, { items: [] });
      if (/^\/api\/customers\/\d+\/ownership-cards$/.test(path)) {
        return routes.cards ? routes.cards(request) : json(200, { items: [] });
      }
      if (/^\/api\/customers\/\d+$/.test(path)) {
        if (request.method === "PATCH") {
          patches.push(await request.clone().json());
          return routes.patch ? routes.patch(request) : json(200, { ...CLIENTE, ...(await request.json()) });
        }
        return routes.detail ? routes.detail(request) : json(200, CLIENTE);
      }
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderScreen(search = "", client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory>
          <CustomersScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
  return client;
}

async function openPanel(search = "?customer=12") {
  const client = renderScreen(search);
  const dialog = await screen.findByRole("dialog", { name: "MARIA LOPEZ" });
  return { client, dialog };
}

// Radix Select reads pointer capture and scrolls items into view, which jsdom lacks.
async function choose(dialog: HTMLElement, label: string, option: string) {
  fireEvent.pointerDown(within(dialog).getByLabelText(label), { button: 0, ctrlKey: false, pointerType: "mouse" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  patches = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("customers list", () => {
  it("says there are no customers yet without filters", async () => {
    mockApi({});
    renderScreen();
    expect(await screen.findByText("Sin clientes todavía")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpiar filtros" })).not.toBeInTheDocument();
  });

  it("offers to clear the filters when a search matches nothing", async () => {
    mockApi({});
    renderScreen("?q=zzz&type=GESTOR");
    expect(await screen.findByText("Sin clientes que coincidan con la búsqueda")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Limpiar filtros" })).toHaveLength(2);
  });

  it("shows the rows, the Sin datos badge and the document type and number apart", async () => {
    mockApi({
      list: () =>
        json(200, {
          items: [
            { ...CLIENTE, document_type: "NIT", document_number: "900123456" },
            { id: 3, name: "SIN NADA", type: null, document_type: null, document_number: null, phone: null, email: null, municipality: null, parent: null },
            { id: 4, name: "SOLO TIPO", type: null, document_type: "CÉDULA DE EXTRANJERÍA", document_number: null, phone: null, email: null, municipality: null, parent: null },
          ],
        }),
    });
    renderScreen();
    const table = await screen.findByRole("table", { name: "Clientes" });
    expect(await within(table).findByRole("columnheader", { name: /Tipo doc\./ })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: /N° documento/ })).toBeInTheDocument();
    expect(within(table).queryByRole("columnheader", { name: /^Documento/ })).not.toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "NIT" })).toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "900123456" })).toBeInTheDocument();
    expect(within(table).queryByText("NIT 900123456")).not.toBeInTheDocument();
    // A type with no number still shows, and counts as data.
    expect(within(table).getByRole("cell", { name: "CÉDULA DE EXTRANJERÍA" })).toBeInTheDocument();
    expect(within(table).getAllByText("Sin datos")).toHaveLength(1);
  });

  it("shows the error with Reintentar", { timeout: 10000 }, async () => {
    mockApi({ list: () => json(500, { error: { code: "internal_error", message: "Algo salió mal. Intenta de nuevo en unos minutos." } }) });
    renderScreen();
    expect(
      // A server error is retried twice before it shows.
      await screen.findByText(
        "No pudimos cargar los clientes. Algo salió mal. Intenta de nuevo en unos minutos.",
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("tells a user without customers.manage they have no permission", async () => {
    mockApi({ me: { ...ME, permissions: ["orders.capture"] } });
    renderScreen();
    expect(await screen.findByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeInTheDocument();
  });
});

describe("customer panel", () => {
  it("shows the not-found state for an unknown customer", async () => {
    mockApi({ detail: () => json(404, { error: { code: "not_found", message: "No encontramos lo que buscas." } }) });
    renderScreen("?customer=999");
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("No encontramos este cliente")).toBeInTheDocument();
    // The panel's own close button and the state's action.
    const close = within(dialog).getAllByRole("button", { name: "Cerrar" });
    expect(close).toHaveLength(2);
    fireEvent.click(close[1]);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("prefills the form and lists the ownership cards", async () => {
    mockApi({
      cards: () =>
        json(200, {
          items: [{ id: 1, transit_license: "L1", plate_number: "ABC123", engine_number: null, chassis_number: null, vehicle_type: "AUTOMOVIL", registered_in: "PALMIRA", vehicle_brand: "MAZDA" }],
        }),
    });
    const { dialog } = await openPanel();
    expect(within(dialog).getByLabelText("Nombre")).toHaveValue("MARIA LOPEZ");
    expect(within(dialog).getByLabelText("Tipo de cliente")).toHaveTextContent("CLIENTE");
    expect(within(dialog).getByText("CLIENTE, CÉDULA, N° 1020304050")).toBeInTheDocument();
    expect(await within(dialog).findByText("ABC123")).toBeInTheDocument();
  });

  it("summarizes a customer with a type and no number by its type", async () => {
    mockApi({ detail: () => json(200, { ...CLIENTE, document_number: null }) });
    const { dialog } = await openPanel();
    expect(within(dialog).getByText("CLIENTE, CÉDULA")).toBeInTheDocument();
  });

  it("disables and clears the fields a new type excludes", async () => {
    mockApi({});
    const { dialog } = await openPanel();
    const relation = within(dialog).getByLabelText("Propietario/Poseedor");
    const address = ["Dirección", "Barrio", "Municipio"].map((label) => within(dialog).getByLabelText(label));
    expect(relation).toBeEnabled();

    await choose(dialog, "Tipo de cliente", "GESTOR");
    expect(relation).toBeDisabled();
    expect(relation).toHaveTextContent("Sin definir");
    for (const field of address) expect(field).toBeEnabled();
    expect(address[2]).toHaveValue("PALMIRA");

    await choose(dialog, "Tipo de cliente", "EMPRESA");
    for (const field of address) {
      expect(field).toBeDisabled();
      expect(field).toHaveValue("");
    }
  });

  it("sends only the changed phone, shows the toast and updates the cache", async () => {
    mockApi({});
    const { client, dialog } = await openPanel();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    fireEvent.change(within(dialog).getByLabelText("Teléfono"), { target: { value: "3109998877" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findByText("Cliente guardado")).toBeInTheDocument();
    expect(patches).toEqual([{ phone: "3109998877" }]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: customerKeys.lists() });
    expect(client.getQueryData(customerKeys.detail(12))).toEqual({ ...CLIENTE, phone: "3109998877" });
    expect(screen.getByRole("dialog", { name: "MARIA LOPEZ" })).toBeInTheDocument();
  });

  it("sends the cleared fields of a type change as null", async () => {
    mockApi({});
    const { dialog } = await openPanel();
    await choose(dialog, "Tipo de cliente", "EMPRESA");
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]).toEqual({ type: "EMPRESA", document_relation: null, address: null, neighborhood: null, municipality: null });
  });

  it("shows each invalid field's message under it", async () => {
    mockApi({
      patch: () =>
        json(400, {
          error: { code: "invalid_fields", message: "Revisa los campos marcados e intenta de nuevo.", fields: { type: "El tipo de cliente no es válido." } },
        }),
    });
    const { dialog } = await openPanel();
    fireEvent.change(within(dialog).getByLabelText("Teléfono"), { target: { value: "1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));

    const type = within(dialog).getByLabelText("Tipo de cliente");
    await waitFor(() => expect(type).toHaveAccessibleDescription("El tipo de cliente no es válido."));
    expect(type).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the missing document type under Tipo de documento", async () => {
    const message = "Elige el tipo de documento para este número.";
    mockApi({
      patch: () =>
        json(400, {
          error: { code: "invalid_fields", message: "Revisa los campos marcados e intenta de nuevo.", fields: { document_type: message } },
        }),
    });
    const { dialog } = await openPanel();
    fireEvent.change(within(dialog).getByLabelText("Teléfono"), { target: { value: "1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));

    const documentType = within(dialog).getByLabelText("Tipo de documento");
    await waitFor(() => expect(documentType).toHaveAccessibleDescription(message));
    expect(documentType).toHaveAttribute("aria-invalid", "true");
  });

  it("shows a name conflict under Nombre", async () => {
    const message = "Ya existe otro cliente con el nombre 'PTO.V'.";
    mockApi({ patch: () => json(409, { error: { code: "customer_name_exists", message } }) });
    const { dialog } = await openPanel();
    const name = within(dialog).getByLabelText("Nombre");
    fireEvent.change(name, { target: { value: "PTO.V" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(name).toHaveAccessibleDescription(message));
  });

  it("shows any other save error in one banner and keeps the typed values", async () => {
    mockApi({ patch: () => json(403, { error: { code: "forbidden", message: "No tienes permiso para hacer esto." } }) });
    const { dialog } = await openPanel();
    const phone = within(dialog).getByLabelText("Teléfono");
    fireEvent.change(phone, { target: { value: "3109998877" } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
    });

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("No tienes permiso para hacer esto.");
    expect(phone).toHaveValue("3109998877");
  });
});
