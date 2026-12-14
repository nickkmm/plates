import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { type PlateTypePrice, PricesScreen, priceKeys } from "@/features/pricing";
import { SessionProvider } from "@/lib/auth";

type Handler = (request: Request) => Response | Promise<Response>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

// formatCurrency's text; the matcher reads its no-break space as a space.
function money(digits: string): string {
  return `$ ${digits}`;
}

const ME = { user: { id: 1, username: "ana", roles: ["admin"] }, permissions: ["pricing.manage"] };
const EMPTY = { unit_price: null, updated_at: null, updated_by: null };

function seed(): PlateTypePrice[] {
  return [
    { plate_type: "MOTO PARTICULAR", unit_price: 65000, updated_at: "2026-12-10T15:42:00Z", updated_by: "admin" },
    { plate_type: "CARRO PARTICULAR", unit_price: 95000, updated_at: "2026-12-10T15:42:00Z", updated_by: "admin" },
    { plate_type: "MOTO CARRO PARTICULAR", ...EMPTY },
    { plate_type: "MOTO CARRO PÚBLICO", ...EMPTY },
    { plate_type: "CARRO PÚBLICO", ...EMPTY },
    { plate_type: "REMOLQUE", ...EMPTY },
    { plate_type: "ORNAMENTAL", ...EMPTY },
  ];
}

let puts: { plateType: string; body: unknown }[];
let gets: number;

// /api/auth/me signs in a pricing.manage user; the list and the PUT work on an in-memory store.
function mockApi(routes: { put?: Handler; me?: unknown } = {}) {
  const store = seed();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return json(200, routes.me ?? ME);
      if (path === "/api/plate-type-prices") {
        gets++;
        return json(200, { items: store });
      }
      const match = path.match(/^\/api\/plate-type-prices\/(.+)$/);
      if (match && request.method === "PUT") {
        const plateType = decodeURIComponent(match[1]);
        const body = (await request.clone().json()) as { unit_price: number };
        puts.push({ plateType, body });
        if (routes.put) return routes.put(request);
        const row = store.find((item) => item.plate_type === plateType)!;
        Object.assign(row, { unit_price: body.unit_price, updated_at: "2026-12-13T20:00:00Z", updated_by: "ana" });
        return json(200, row);
      }
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderScreen(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <PricesScreen />
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
  return client;
}

async function openEditor(plateType: string) {
  const table = await screen.findByRole("table", { name: "Precios" });
  fireEvent.click(await within(table).findByRole("button", { name: `Editar precio de ${plateType}` }));
  const input = within(table).getByRole("textbox", { name: `Precio de ${plateType}` });
  return { table, input };
}

// Radix measures the open tooltip, which jsdom can't.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  puts = [];
  gets = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("prices list", () => {
  it("shows every plate type with its price, or Sin tarifa", async () => {
    // A desktop width: every column shows.
    const narrow = window.matchMedia("");
    vi.spyOn(window, "matchMedia").mockReturnValue({ ...narrow, matches: true });
    mockApi();
    renderScreen();
    const table = await screen.findByRole("table", { name: "Precios" });
    expect(await within(table).findByText("CARRO PARTICULAR")).toHaveAttribute("title", "CARRO PARTICULAR");
    expect(within(table).getByText(money("95.000"))).toBeInTheDocument();
    expect(within(table).getAllByText("Sin tarifa")).toHaveLength(5);
    expect(within(table).getAllByText("10/12/2026 10:42")).toHaveLength(2);
    expect(within(table).getAllByRole("row")).toHaveLength(8);
  });

  it("keeps only the type and the price on a phone", async () => {
    mockApi();
    renderScreen();
    const table = await screen.findByRole("table", { name: "Precios" });
    expect(await within(table).findByText("CARRO PARTICULAR")).toBeInTheDocument();
    expect(within(table).getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Tipo de placa",
      "Precio",
    ]);
  });

  it("tells a user without pricing.manage they have no permission", async () => {
    mockApi({ me: { ...ME, permissions: ["orders.capture"] } });
    renderScreen();
    expect(await screen.findByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

describe("inline edit", () => {
  it("saves with Enter, writes the row into the cache and offers Undo", async () => {
    mockApi();
    const client = renderScreen();
    const { table, input } = await openEditor("CARRO PARTICULAR");
    expect(input).toHaveValue("95.000");
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: "98.000" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(await screen.findByText("Precio de CARRO PARTICULAR guardado")).toBeInTheDocument();
    expect(puts).toEqual([{ plateType: "CARRO PARTICULAR", body: { unit_price: 98000 } }]);
    expect(await within(table).findByText(money("98.000"))).toBeInTheDocument();
    const cached = client.getQueryData<PlateTypePrice[]>(priceKeys.list());
    expect(cached?.find((row) => row.plate_type === "CARRO PARTICULAR")?.unit_price).toBe(98000);
    expect(gets).toBe(1);
    await waitFor(() =>
      expect(within(table).getByRole("button", { name: "Editar precio de CARRO PARTICULAR" })).toHaveFocus(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(await screen.findByText("Precio de CARRO PARTICULAR restaurado")).toBeInTheDocument();
    expect(puts[1]).toEqual({ plateType: "CARRO PARTICULAR", body: { unit_price: 95000 } });
    expect(await within(table).findByText(money("95.000"))).toBeInTheDocument();
  });

  it("offers no Undo when the type had no price", async () => {
    mockApi();
    renderScreen();
    const { input } = await openEditor("REMOLQUE");
    expect(input).toHaveValue("");
    fireEvent.change(input, { target: { value: "120000" } });
    fireEvent.keyDown(input, { key: "Enter" });

    const toast = (await screen.findByText("Precio de REMOLQUE guardado")).closest("li");
    expect(toast).not.toBeNull();
    expect(within(toast!).queryByRole("button", { name: "Deshacer" })).not.toBeInTheDocument();
  });

  it("cancels with Esc, restores the price, sends nothing and returns focus", async () => {
    mockApi();
    renderScreen();
    const { table, input } = await openEditor("CARRO PARTICULAR");
    fireEvent.change(input, { target: { value: "1" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(within(table).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(table).getByText(money("95.000"))).toBeInTheDocument();
    await waitFor(() =>
      expect(within(table).getByRole("button", { name: "Editar precio de CARRO PARTICULAR" })).toHaveFocus(),
    );
    expect(puts).toEqual([]);
  });

  it("closes an unchanged price without a request", async () => {
    mockApi();
    renderScreen();
    const { table, input } = await openEditor("CARRO PARTICULAR");
    fireEvent.keyDown(input, { key: "Enter" });

    expect(within(table).queryByRole("textbox")).not.toBeInTheDocument();
    expect(puts).toEqual([]);
  });

  it("keeps one row in edit mode at a time", async () => {
    mockApi();
    renderScreen();
    const { table } = await openEditor("CARRO PARTICULAR");
    fireEvent.click(within(table).getByRole("button", { name: "Editar precio de MOTO PARTICULAR" }));
    expect(within(table).getAllByRole("textbox")).toHaveLength(1);
    expect(within(table).getByRole("textbox", { name: "Precio de MOTO PARTICULAR" })).toBeInTheDocument();
  });

  it("checks 0 and an empty price before sending", async () => {
    mockApi();
    renderScreen();
    const { input } = await openEditor("CARRO PARTICULAR");
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).toHaveAccessibleDescription("El precio tiene que ser mayor que cero.");
    expect(input).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(input, { target: { value: "" } });
    expect(input).not.toHaveAttribute("aria-invalid");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).toHaveAccessibleDescription("El precio no puede estar vacío.");
    expect(puts).toEqual([]);
  });

  it("checks the price when focus leaves the editor, not while typing", async () => {
    mockApi();
    renderScreen();
    const { input } = await openEditor("CARRO PARTICULAR");
    fireEvent.change(input, { target: { value: "" } });
    expect(input).not.toHaveAttribute("aria-invalid");
    fireEvent.blur(input, { relatedTarget: document.body });
    expect(input).toHaveAccessibleDescription("El precio no puede estar vacío.");
    fireEvent.change(input, { target: { value: "5" } });
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("shows the API's field error under the field and keeps the typed value", async () => {
    const message = "El precio es demasiado alto.";
    mockApi({
      put: () =>
        json(400, {
          error: { code: "invalid_fields", message: "Revisa los campos marcados e intenta de nuevo.", fields: { unit_price: message } },
        }),
    });
    renderScreen();
    const { input } = await openEditor("CARRO PARTICULAR");
    fireEvent.change(input, { target: { value: "5000000" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(input).toHaveAccessibleDescription(message));
    expect(input).toHaveValue("5.000.000");
  });

  it("shows any other save error in a toast and keeps the editor open", async () => {
    mockApi({ put: () => json(403, { error: { code: "forbidden", message: "No tienes permiso para hacer esto." } }) });
    renderScreen();
    const { input } = await openEditor("CARRO PARTICULAR");
    fireEvent.change(input, { target: { value: "98000" } });
    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });

    expect(await screen.findByText("No tienes permiso para hacer esto.")).toBeInTheDocument();
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue("98.000");
    await waitFor(() => expect(input).toBeEnabled());
  });
});
