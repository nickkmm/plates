import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { DeliveryPanel, type ProductionOrder } from "@/features/production";

type Handler = (request: Request) => Response | Promise<Response>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const ORDER: ProductionOrder = {
  id: 7,
  order_number: "8001",
  order_date: "2026-09-03",
  customer: "TRANSITOS SAS",
  delivery_date: null,
  client_order_number: null,
  tracking_number: null,
  notes: null,
  received_by: null,
  status: "ready",
  status_changed_at: "2026-09-04T10:00:00Z",
  plates: [
    { id: 1, plate_type: "CARRO PARTICULAR", plate_number: "ABC123", plate_to: null, quantity: 1, city: null, reason: null, vehicle_brand: null, is_voided: false, is_plate_annulled: false, is_batch_replacement: false, material: null },
    { id: 2, plate_type: "MOTO PÚBLICO", plate_number: "XYZ99", plate_to: null, quantity: 1, city: null, reason: null, vehicle_brand: null, is_voided: true, is_plate_annulled: false, is_batch_replacement: false, material: null },
  ],
  events: [],
  declaration_ids: [],
  declarations: [],
  delivery: null,
};
const DELIVERED: ProductionOrder = { ...ORDER, status: "delivered" };

let detailGets: number;
// The Content-Type of each delivery request, and what was appended to its
// FormData: jsdom's Blob doesn't survive Node's multipart serializer.
let deliveries: string[];
let appended: [string, unknown, string | undefined][];
let undos: unknown[];

// Each /api/production-orders path answers its handler.
function mockApi(routes: { detail?: Handler; delivery?: Handler; events?: Handler } = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/production-orders/7") {
        detailGets += 1;
        return routes.detail ? routes.detail(request) : json(200, ORDER);
      }
      if (path === "/api/production-orders/7/delivery") {
        deliveries.push(request.headers.get("Content-Type") ?? "");
        return routes.delivery ? routes.delivery(request) : json(201, DELIVERED);
      }
      if (path === "/api/production-orders/7/events") {
        undos.push(await request.clone().json());
        return routes.events ? routes.events(request) : json(200, ORDER);
      }
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderPanel(onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DeliveryPanel orderId={7} open onClose={onClose} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { client, onClose };
}

async function openPanel() {
  const rendered = renderPanel();
  const dialog = await screen.findByRole("dialog", { name: "Entregar pedido 8001" });
  return {
    ...rendered,
    dialog,
    name: within(dialog).getByLabelText("Nombre de quien recibe"),
    confirm: within(dialog).getByRole("button", { name: "Confirmar entrega" }),
  };
}

function sign(dialog: HTMLElement) {
  const pad = within(dialog).getByRole("img", { name: "Firma de quien recibe" });
  const pointer = { isPrimary: true, pointerId: 1 };
  fireEvent.pointerDown(pad, { ...pointer, clientX: 10, clientY: 20 });
  fireEvent.pointerMove(pad, { ...pointer, clientX: 30, clientY: 40 });
  fireEvent.pointerUp(pad, { ...pointer, clientX: 30, clientY: 40 });
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
});

// jsdom has no 2D canvas and no ResizeObserver: a no-op context, and toBlob
// hands back a PNG blob so toPng() resolves.
beforeEach(() => {
  detailGets = 0;
  deliveries = [];
  appended = [];
  const append = FormData.prototype.append;
  vi.spyOn(FormData.prototype, "append").mockImplementation(function (this: FormData, name: string, value: string | Blob, filename?: string) {
    appended.push([name, value, filename]);
    Reflect.apply(append, this, filename === undefined ? [name, value] : [name, value, filename]);
  });
  undos = [];
  const context = new Proxy({}, { get: (target: Record<string, unknown>, key: string) => target[key] ?? vi.fn(), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as unknown as CanvasRenderingContext2D);
  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) {
    callback(new Blob(["png"], { type: "image/png" }));
  };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("delivery panel", () => {
  it("enables Confirmar entrega only with a non-blank name and a signature", async () => {
    mockApi();
    const { dialog, name, confirm } = await openPanel();
    expect(confirm).toBeDisabled();

    fireEvent.change(name, { target: { value: "JUAN PEREZ" } });
    expect(confirm).toBeDisabled();

    sign(dialog);
    fireEvent.change(name, { target: { value: "   " } });
    expect(confirm).toBeDisabled();

    fireEvent.change(name, { target: { value: "JUAN PEREZ" } });
    expect(confirm).toBeEnabled();
  });

  it("prefills the name from received_by and shows the plates that are not voided", async () => {
    mockApi({ detail: () => json(200, { ...ORDER, received_by: "MARIA LOPEZ" }) });
    const { dialog, name } = await openPanel();
    expect(name).toHaveValue("MARIA LOPEZ");
    expect(within(dialog).getByText("Pedido 8001")).toBeInTheDocument();
    expect(within(dialog).getByRole("list", { name: "Placas" })).toHaveTextContent("ABC123");
    expect(within(dialog).queryByText("XYZ", { exact: false })).not.toBeInTheDocument();
  });

  it("shows the status banner on a 409 and fetches the order again", async () => {
    let calls = 0;
    mockApi({
      detail: () => json(200, (calls += 1) === 1 ? ORDER : DELIVERED),
      delivery: () =>
        json(409, { error: { code: "status_changed", message: "El pedido cambió de estado.", current_status: "delivered" } }),
    });
    const { dialog, name, confirm } = await openPanel();
    fireEvent.change(name, { target: { value: "JUAN PEREZ" } });
    sign(dialog);
    fireEvent.click(confirm);

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Este pedido ya no está listo para entregar. Estado actual: Entregada.",
    );
    await waitFor(() => expect(detailGets).toBe(2));
    expect(within(dialog).getByRole("button", { name: "Confirmar entrega" })).toBeDisabled();
    expect(screen.queryByText("Pedido 8001 entregado")).not.toBeInTheDocument();
  });

  it("sends the multipart delivery, closes, and undoes it from the toast", async () => {
    mockApi();
    const onClose = vi.fn();
    renderPanel(onClose);
    const dialog = await screen.findByRole("dialog", { name: "Entregar pedido 8001" });
    fireEvent.change(within(dialog).getByLabelText("Nombre de quien recibe"), { target: { value: "  JUAN PEREZ " } });
    sign(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar entrega" }));

    expect(await screen.findByText("Pedido 8001 entregado")).toBeInTheDocument();
    expect(onClose).toHaveBeenCalled();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatch(/^multipart\/form-data; boundary=/);
    expect(appended).toEqual([
      ["received_by_name", "JUAN PEREZ", undefined],
      ["received_by_document", "", undefined],
      ["signature", expect.any(Blob), "firma.png"],
      ["expected_status", "ready", undefined],
    ]);
    expect((appended[2][1] as Blob).type).toBe("image/png");

    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(undos).toEqual([{ type: "undo", expected_status: "delivered" }]));
  });

  it("shows an invalid name under Nombre de quien recibe", async () => {
    const message = "El nombre de quien recibe puede tener hasta 120 caracteres.";
    mockApi({
      delivery: () =>
        json(400, {
          error: { code: "invalid_fields", message: "Revisa los campos marcados e intenta de nuevo.", fields: { received_by_name: message } },
        }),
    });
    const { dialog, name, confirm } = await openPanel();
    fireEvent.change(name, { target: { value: "JUAN PEREZ" } });
    sign(dialog);
    fireEvent.click(confirm);

    await waitFor(() => expect(name).toHaveAccessibleDescription(message));
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
  });
});
