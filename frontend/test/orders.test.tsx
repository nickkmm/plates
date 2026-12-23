import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrdersScreen } from "@/features/orders";
import { FULL_ORDER, NO_CUSTOMER_ORDER, summaryOrder } from "@/features/orders/components/story-fixtures";
import { SessionProvider } from "@/lib/auth";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let listQueries: Record<string, string>[];

// /api/auth/me signs in a user with the permissions; /api/orders answers the items, /api/orders/{id} the order.
function mockApi({ permissions = ["records.view"], items = [summaryOrder(42, { order_number: "4127" })], order = FULL_ORDER as unknown } = {}) {
  listQueries = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const url = new URL(request.url);
      if (url.pathname === "/api/auth/me") return json(200, { user: { id: 1, username: "ana", roles: ["admin"] }, permissions });
      if (url.pathname === "/api/orders") {
        listQueries.push(Object.fromEntries(url.searchParams));
        return json(200, { items });
      }
      if (url.pathname === "/api/orders/companies") return json(200, { items: [{ id: 30, name: "FLOTA ANDINA SAS" }] });
      if (/^\/api\/orders\/\d+$/.test(url.pathname)) {
        return order ? json(200, order) : json(404, { error: { code: "not_found", message: "No encontramos el pedido." } });
      }
      throw new Error(`unexpected request to ${url.pathname}`);
    }),
  );
}

function renderScreen(search = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory>
          <OrdersScreen />
        </NuqsTestingAdapter>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("orders screen", () => {
  it("says Sin permiso without records.view and loads no orders", async () => {
    mockApi({ permissions: ["inventory.manage"] });
    renderScreen();
    expect(await screen.findByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeInTheDocument();
    expect(listQueries).toEqual([]);
  });

  it("sends the URL's filters to the API, status as production_status", async () => {
    mockApi();
    renderScreen("?q=ABC&from=2026-12-01&to=2026-12-07&customer=tra&payment_method=EFECTIVO&status=ready");
    expect(await screen.findByRole("table", { name: "Pedidos" })).toBeInTheDocument();
    expect(listQueries.at(-1)).toEqual({
      q: "ABC",
      from: "2026-12-01",
      to: "2026-12-07",
      customer: "tra",
      payment_method: "EFECTIVO",
      production_status: "ready",
    });
    // A filter in the URL opens the Filtros fields.
    expect(screen.getByRole("button", { name: "Filtros" })).toHaveAttribute("aria-expanded", "true");
    const link = screen.getByRole("link", { name: "Exportar a Excel" });
    expect(link.getAttribute("href")).toBe(
      "/api/orders/export.xlsx?from=2026-12-01&to=2026-12-07&customer=tra&payment_method=EFECTIVO&production_status=ready&q=ABC",
    );
    expect(link).toHaveAttribute("download", "pedidos.xlsx");
  });

  it("filters by a whole company and shows each person with it", async () => {
    mockApi({ items: [summaryOrder(42, { customer: "FLOTA ANDINA ANA", company: "FLOTA ANDINA SAS" })] });
    renderScreen("?company=30");
    expect(await screen.findByText("FLOTA ANDINA ANA · FLOTA ANDINA SAS")).toBeInTheDocument();
    expect(await screen.findByRole("combobox", { name: "Empresa" })).toHaveTextContent("FLOTA ANDINA SAS");
    expect(listQueries.at(-1)).toEqual({ company_id: "30" });
  });

  it("says who the order is billed to", async () => {
    const billing = { name: "FLOTA ANDINA SAS", document_type: "NIT", document_number: "900123456" };
    mockApi({ order: { ...FULL_ORDER, customer: { ...FULL_ORDER.customer!, company: { id: 30, name: billing.name }, billing } } });
    renderScreen("?order=42");
    expect(await screen.findByText("FLOTA ANDINA SAS, NIT 900123456")).toBeInTheDocument();
  });

  it("says there are no orders yet, or offers to clear the filters", async () => {
    mockApi({ items: [] });
    renderScreen();
    expect(await screen.findByText("Todavía no hay pedidos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpiar filtros" })).not.toBeInTheDocument();
  });

  it("offers to clear the filters when they match nothing", async () => {
    mockApi({ items: [] });
    renderScreen("?q=zzz");
    expect(await screen.findByText("Ningún pedido coincide con los filtros")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Limpiar filtros" })).toHaveLength(2);
  });

  it("opens the read-only panel from a row, with no actions for records.view alone", async () => {
    mockApi();
    renderScreen();
    fireEvent.click(await screen.findByRole("cell", { name: "4127" }));
    const dialog = await screen.findByRole("dialog", { name: "Pedido 4127" });
    for (const heading of ["Cliente", "Placas", "Totales", "Producción", "Entrega", "Declaración"]) {
      expect(within(dialog).getByRole("heading", { name: heading })).toBeInTheDocument();
    }
    expect(within(dialog).getByText("8 placas")).toBeInTheDocument();
    expect(within(dialog).getByText("Posible duplicado")).toBeInTheDocument();
    expect(within(dialog).getByText("Sin tarifa", { exact: false })).toBeInTheDocument();
    expect(within(dialog).getByText("Pasó de Por realizar a En realización")).toBeInTheDocument();
    expect(within(dialog).getByRole("img", { name: "Firma de PEDRO PEREZ" })).toHaveAttribute(
      "src",
      "/api/production-orders/42/delivery/signature",
    );
    expect(within(dialog).getByText("Aprobada")).toBeInTheDocument();
    // Without declarations.review or production.view, no links to those Flask pages.
    expect(within(dialog).queryByRole("link", { name: "Declaración 12" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("link", { name: "Ver en Producción" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    for (const name of ["Editar", "Entregar", "Eliminar pedido"]) {
      expect(within(dialog).queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(within(dialog).queryByRole("link", { name: /Editar/ })).not.toBeInTheDocument();
  });

  it("links the declaration and production with their permissions", async () => {
    mockApi({ permissions: ["records.view", "production.view", "declarations.review"] });
    renderScreen("?order=42");
    const dialog = await screen.findByRole("dialog", { name: "Pedido 4127" });
    expect(within(dialog).getByRole("link", { name: "Declaración 12" })).toHaveAttribute("href", "/declarations?declaration=12");
    expect(within(dialog).getByRole("link", { name: "Ver en Producción" })).toHaveAttribute("href", "/production?order=42");
  });

  it("says when the order has no customer", async () => {
    mockApi({ order: NO_CUSTOMER_ORDER });
    renderScreen("?order=42");
    const dialog = await screen.findByRole("dialog", { name: "Pedido 4127" });
    expect(within(dialog).getByText("Este pedido no tiene un cliente asociado.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("heading", { name: "Entrega" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("heading", { name: "Declaración" })).not.toBeInTheDocument();
  });

  it("says No encontramos este pedido for an unknown order", async () => {
    mockApi({ order: null });
    renderScreen("?order=999");
    const dialog = await screen.findByRole("dialog", { name: "Pedido" });
    expect(await within(dialog).findByText("No encontramos este pedido")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
  });
});
