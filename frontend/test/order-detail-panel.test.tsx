import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { type ProductionOrder, ProductionScreen } from "@/features/production";
import { SessionProvider } from "@/lib/auth";

type Handler = () => Response;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const MANAGE = ["production.view", "production.manage", "production.deliver"];

const plate = (id: number, extra: Partial<ProductionOrder["plates"][number]> = {}): ProductionOrder["plates"][number] => ({
  id,
  plate_type: "CARRO PARTICULAR",
  plate_number: "ABC123",
  plate_to: null,
  quantity: 1,
  city: "CALI",
  reason: "DETERIORO",
  vehicle_brand: "MAZDA",
  is_voided: false,
  is_plate_annulled: false,
  is_batch_replacement: false,
  material: "CARRO PARTICULAR",
  ...extra,
});

const card = (id: number, extra: Partial<ProductionOrder["declarations"][number]["cards"][number]> = {}) => ({
  id,
  plate_number: "ABC123",
  vehicle_type: "CARRO PARTICULAR",
  reason: "DETERIORO",
  is_loss: false,
  plate_quantity: 1,
  transit_license: "LIC-001",
  engine_number: "ENG1",
  chassis_number: "CHA1",
  registered_in: "MEDELLÍN",
  vehicle_brand: "MAZDA",
  has_front: true,
  has_back: true,
  has_used_plates: true,
  ...extra,
});

const declaration = (id: number, extra: Partial<ProductionOrder["declarations"][number]> = {}) => ({
  id,
  status: "approved",
  declarant_name: "MARIA LOPEZ",
  declarant_document_type: "CÉDULA",
  declarant_document_number: "1020304050",
  declarant_phone: "3001112233",
  has_id_front: true,
  has_id_back: true,
  cards: [card(31)],
  ...extra,
});

function detail(extra: Partial<ProductionOrder> = {}): ProductionOrder {
  return {
    id: 7,
    order_number: "8001",
    order_date: "2026-09-03",
    customer: "TRANSITOS SAS",
    delivery_date: null,
    client_order_number: "P-77",
    tracking_number: null,
    notes: null,
    received_by: null,
    status: "in_progress",
    status_changed_at: null,
    plates: [plate(1)],
    events: [],
    declaration_ids: [],
    declarations: [],
    delivery: null,
    ...extra,
  };
}

let order: ProductionOrder;
let events: unknown[];

function mockApi({ permissions = MANAGE, onDetail }: { permissions?: string[]; onDetail?: Handler } = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return json(200, { user: { id: 1, username: "ana" }, permissions });
      if (path === "/api/production-orders") return json(200, { items: [] });
      if (path === "/api/production-orders/7/events") {
        const body = (await request.clone().json()) as { type: string };
        events.push(body);
        order = { ...order, status: body.type === "advance" ? "ready" : "pending" };
        return json(200, order);
      }
      if (path === "/api/production-orders/7") return onDetail ? onDetail() : json(200, order);
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderScreen(search = "?order=7", onUrlUpdate?: (event: UrlUpdateEvent) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory onUrlUpdate={onUrlUpdate}>
          <ProductionScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

async function openPanel(search?: string) {
  renderScreen(search);
  return screen.findByRole("dialog", { name: "Pedido 8001" });
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  order = detail();
  events = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("order panel", () => {
  it("shows the skeleton while the order loads", async () => {
    mockApi({ onDetail: () => new Promise<Response>(() => {}) as unknown as Response });
    renderScreen();
    expect(await screen.findByRole("status")).toHaveTextContent("Cargando pedido");
  });

  it("says when the order does not exist, and Cerrar removes it from the URL", async () => {
    mockApi({ onDetail: () => json(404, { error: { code: "not_found", message: "No existe." } }) });
    const updates: string[] = [];
    renderScreen("?order=7", (event) => updates.push(event.queryString));
    const dialog = await screen.findByRole("dialog", { name: "Pedido" });
    expect(await within(dialog).findByText("No encontramos este pedido")).toBeInTheDocument();
    const close = within(dialog).getAllByRole("button", { name: "Cerrar" }).find((button) => button.textContent === "Cerrar")!;
    fireEvent.click(close);
    await waitFor(() => expect(updates.at(-1)).toBe(""));
  });

  it("shows another error with Reintentar, which asks again", async () => {
    let calls = 0;
    mockApi({
      onDetail: () =>
        (calls += 1) === 1 ? json(403, { error: { code: "forbidden", message: "No tienes permiso para esto." } }) : json(200, order),
    });
    renderScreen();
    const dialog = await screen.findByRole("dialog", { name: "Pedido" });
    expect(await within(dialog).findByText("No tienes permiso para esto.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("dialog", { name: "Pedido 8001" })).toBeInTheDocument();
  });

  it("shows the data, Sin dato for what is missing, and a voided order", async () => {
    order = detail({ plates: [plate(1), plate(2, { is_voided: true, plate_number: "XYZ99" })] });
    mockApi();
    const dialog = await openPanel();
    expect(within(dialog).getByText("TRANSITOS SAS", { selector: "p" })).toBeInTheDocument();
    expect(within(dialog).getByText("En realización")).toBeInTheDocument();
    expect(within(dialog).getByText("Pedido anulado")).toBeInTheDocument();
    expect(within(dialog).getByText("03/09/2026")).toBeInTheDocument();
    expect(within(dialog).getByText("P-77")).toBeInTheDocument();
    expect(within(dialog).getAllByText("Sin dato").length).toBeGreaterThan(0);
    expect(within(dialog).getByText("Anulada")).toBeInTheDocument();
  });

  it("shows a plate range and an annulled plate", async () => {
    order = detail({ plates: [plate(1, { plate_number: "TAX100", plate_to: "TAX120", quantity: 21, is_plate_annulled: true })] });
    mockApi();
    const dialog = await openPanel();
    const table = within(dialog).getByRole("table", { name: "Placas del pedido" });
    expect(table).toHaveTextContent("TAX100");
    expect(table).toHaveTextContent("TAX120");
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent(/Sí$/);
  });

  it("says when there are no plates and no history", async () => {
    order = detail({ plates: [] });
    mockApi();
    const dialog = await openPanel();
    expect(within(dialog).getByText("Este pedido no tiene placas")).toBeInTheDocument();
    expect(within(dialog).getByText("Sin cambios todavía")).toBeInTheDocument();
  });

  it("marks an undo in the history as Devolución", async () => {
    order = detail({
      events: [
        { type: "advance", from_status: "pending", to_status: "in_progress", username: "ana", created_at: "2026-09-03T15:00:00Z" },
        { type: "undo", from_status: "in_progress", to_status: "pending", username: null, created_at: "2026-09-03T16:30:00Z" },
      ],
    });
    mockApi();
    const dialog = await openPanel();
    const items = within(dialog).getAllByRole("listitem").filter((item) => item.textContent?.includes("→"));
    expect(items[0]).toHaveTextContent("Por realizar → En realización");
    expect(items[0]).toHaveTextContent("03/09/2026 10:00");
    expect(items[0]).not.toHaveTextContent("Devolución");
    expect(items[1]).toHaveTextContent("Devolución: En realización → Por realizar");
    expect(items[1]).toHaveTextContent("Sin usuario");
  });

  it("shows a declaration with its photos, the loss badge, and no PDF without declarations.review", async () => {
    order = detail({ declarations: [declaration(12, { cards: [card(31), card(32, { reason: "PÉRDIDA", is_loss: true, has_back: false, has_used_plates: false })] })] });
    mockApi();
    const dialog = await openPanel();
    expect(within(dialog).getByRole("heading", { name: "Declaración #12" })).toBeInTheDocument();
    expect(within(dialog).getByText("CÉDULA 1020304050")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cédula, frente" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Tarjeta de propiedad 1, placas usadas" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Tarjeta de propiedad 2, atrás" })).not.toBeInTheDocument();
    expect(within(dialog).getByText("PÉRDIDA").closest("[data-tone]")).toHaveAttribute("data-tone", "danger");
    expect(within(dialog).getByText("DETERIORO", { selector: "[data-tone] span" }).closest("[data-tone]")).toHaveAttribute("data-tone", "neutral");
    expect(within(dialog).queryByRole("link", { name: "Descargar PDF" })).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Cédula, frente" }));
    const zoom = await screen.findByRole("dialog", { name: "Cédula, frente" });
    expect(within(zoom).getByRole("img", { name: "Cédula, frente" })).toHaveAttribute("src", "/api/declarations/12/files/id_front");
    expect(within(zoom).getByRole("link", { name: "Abrir en una pestaña nueva" })).toHaveAttribute("target", "_blank");
  });

  it("shows no photos for a declaration without them", async () => {
    order = detail({ declarations: [declaration(12, { has_id_front: false, has_id_back: false, cards: [card(31, { has_front: false, has_back: false, has_used_plates: false })] })] });
    mockApi();
    const dialog = await openPanel();
    expect(within(dialog).queryByText("Cédula del declarante")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /^Tarjeta de propiedad/ })).not.toBeInTheDocument();
  });

  it("offers the PDF only with declarations.review on an approved declaration", async () => {
    order = detail({ declarations: [declaration(12), declaration(13, { status: "pending_review" })] });
    mockApi({ permissions: [...MANAGE, "declarations.review"] });
    const dialog = await openPanel();
    const links = await within(dialog).findAllByRole("link", { name: "Descargar PDF" });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/api/declarations/12/pdf");
  });

  it("shows a signed delivery with the signature, and a legacy one with its line", async () => {
    order = detail({
      status: "delivered",
      delivery: { legacy: false, received_by_name: "JUAN PEREZ", received_by_document: "1012", delivered_at: "2026-09-04T20:15:00Z", delivered_by: "ana", has_signature: true },
    });
    mockApi();
    const dialog = await openPanel();
    expect(within(dialog).getByText("JUAN PEREZ")).toBeInTheDocument();
    expect(within(dialog).getByText("04/09/2026 15:15")).toBeInTheDocument();
    expect(within(dialog).getByRole("img", { name: "Firma de quien recibió" })).toHaveAttribute("src", "/api/production-orders/7/delivery/signature");
  });

  it("shows the legacy line for a delivery without a signature", async () => {
    order = detail({
      status: "delivered",
      delivery: { legacy: true, received_by_name: null, received_by_document: null, delivered_at: null, delivered_by: null, has_signature: false },
    });
    mockApi();
    const dialog = await openPanel();
    expect(within(dialog).getByText("Entregado sin firma (antes de la firma digital)")).toBeInTheDocument();
    expect(within(dialog).queryByRole("img", { name: "Firma de quien recibió" })).not.toBeInTheDocument();
  });

  it("shows no step buttons to production.view only", async () => {
    mockApi({ permissions: ["production.view"] });
    const dialog = await openPanel();
    expect(within(dialog).queryByRole("button", { name: "Marcar lista para entregar" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /^Devolver a/ })).not.toBeInTheDocument();
  });

  it("advances the order and shows the new status", async () => {
    mockApi();
    const dialog = await openPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Marcar lista para entregar" }));
    await waitFor(() => expect(events).toEqual([{ type: "advance", expected_status: "in_progress" }]));
    expect(await within(dialog).findByText("Lista para entregar", { selector: "[data-status] span" })).toBeInTheDocument();
  });

  it("Entregar on a ready order closes the panel and opens the delivery panel", async () => {
    order = detail({ status: "ready" });
    mockApi();
    const dialog = await openPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Entregar" }));
    expect(await screen.findByRole("dialog", { name: "Entregar pedido 8001" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Pedido 8001" })).not.toBeInTheDocument());
    expect(events).toEqual([]);
  });

  it("undoing a delivered order asks first", async () => {
    order = detail({ status: "delivered", delivery: { legacy: true, received_by_name: null, received_by_document: null, delivered_at: null, delivered_by: null, has_signature: false } });
    mockApi();
    const dialog = await openPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Devolver a Lista para entregar" }));
    const confirm = await screen.findByRole("alertdialog", { name: "¿Anular la entrega del pedido 8001?" });
    expect(events).toEqual([]);
    fireEvent.click(within(confirm).getByRole("button", { name: "Anular entrega" }));
    await waitFor(() => expect(events).toEqual([{ type: "undo", expected_status: "delivered" }]));
  });

  it("is not shown in the wall display", async () => {
    mockApi();
    renderScreen("?display=wall&order=7");
    await screen.findByRole("dialog", { name: "Producción" });
    expect(screen.queryByRole("dialog", { name: "Pedido 8001" })).not.toBeInTheDocument();
  });
});
