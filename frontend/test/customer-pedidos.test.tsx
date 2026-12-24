import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { CustomerPedidosScreen } from "@/features/customer-pedidos";
import type { CustomerPedido, CustomerPedidoLine } from "@/features/customer-pedidos/schemas";
import { SessionProvider } from "@/lib/auth";

const REVIEW = ["customer_pedidos.review"];
const COUNTS = { to_attend: 2, returned: 1, attended: 5 };
const OTHER_ORDER = { id: 41, order_number: "4127", order_date: "2026-12-02", customer: "FLOTA ANDINA", production_status: "pending" };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function line(id: number, extra: Partial<CustomerPedidoLine> = {}): CustomerPedidoLine {
  return {
    id, line_type: "placa", plate_type: "CARRO PARTICULAR", plate_number: `HMF92${id}`, plate_to: null, quantity: 2,
    city: "CALI", unit_price: 60000, estimated_value: 120000, other_orders: [], format_warnings: [], photos: { front: null, back: null }, ...extra,
  };
}

function pedido(id: number, extra: Partial<CustomerPedido> = {}): CustomerPedido {
  return {
    id, number: `P-000${id}`, state: "to_attend",
    customer: { id: 12, name: `CLIENTE ${id}`, document_type: "NIT", document_number: "900123456" },
    payment_method: "EFECTIVO", line_count: 1, submitted_at: "2026-12-22T15:31:00", returned_at: null, return_note: null,
    attended_at: null, order: null, lines: [line(id)], estimated_total: 120000, missing_tariff: false,
    audit: { submitted: { at: "2026-12-22T15:31:00", by: "cliente.ana" }, returned: null, attended: null }, ...extra,
  };
}

const RETURNED = pedido(3, {
  state: "returned", return_note: "Falta la ciudad.", returned_at: "2026-12-22T17:00:00",
  audit: { submitted: { at: "2026-12-22T15:31:00", by: "cliente.ana" }, returned: { at: "2026-12-22T17:00:00", by: "ana" }, attended: null },
});
const ATTENDED = pedido(4, { state: "attended", order: { id: 61, order_number: "4201" } });

let store: Map<number, CustomerPedido>;
let requests: string[];
let patches: unknown[];
let refuse: (() => Response) | null;
let hold: Promise<void> | null;
let urls: UrlUpdateEvent[];

function mockApi(permissions: string[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const url = new URL(request.url);
      if (url.pathname === "/api/auth/me") return json(200, { user: { id: 1, username: "ana" }, permissions });
      requests.push(`${request.method} ${url.pathname}${url.search}`);
      if (url.pathname === "/api/customer-pedidos") {
        await hold;
        return json(200, { items: [...store.values()].filter((p) => p.state === url.searchParams.get("status")), counts: COUNTS });
      }
      const id = Number(url.pathname.split("/").at(-1));
      const current = store.get(id);
      if (!current) return json(404, { error: { code: "not_found", message: "No encontrado." } });
      if (request.method !== "PATCH") return json(200, current);
      const body = (await request.json()) as { return_note: string };
      patches.push(body);
      if (refuse) return refuse();
      const next = { ...current, state: "returned", return_note: body.return_note };
      store.set(id, next);
      return json(200, next);
    }),
  );
}

function renderScreen(search = "", permissions = REVIEW) {
  mockApi(permissions);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory onUrlUpdate={(event) => urls.push(event)}>
          <CustomerPedidosScreen noPermission={<p>Sin permiso para esta pantalla</p>} />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

const heading = (id: number) => screen.findByRole("heading", { name: `Pedido de cliente P-000${id}` });

async function openDialog(id = 1) {
  await heading(id);
  fireEvent.click(screen.getByRole("button", { name: "Devolver para corregir" }));
  return screen.findByRole("dialog", { name: `Devolver el pedido P-000${id}` });
}

async function sendNote(note: string) {
  const dialog = await openDialog();
  fireEvent.change(within(dialog).getByLabelText("Qué debe corregir"), { target: { value: note } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Devolver pedido" }));
  return dialog;
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  store = new Map([pedido(1), pedido(2), RETURNED, ATTENDED].map((p) => [p.id, p]));
  requests = [];
  patches = [];
  refuse = null;
  hold = null;
  urls = [];
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => vi.unstubAllGlobals());

describe("the list", () => {
  it("shows the tabs with their counts and puts the chosen one in the URL", async () => {
    renderScreen();
    const tabs = await screen.findByRole("navigation", { name: "Estados" });
    await within(tabs).findByText("2");
    expect(within(tabs).getAllByRole("link").map((link) => link.textContent)).toEqual(["Por atender2", "Devueltos1", "Atendidos5"]);
    fireEvent.click(within(tabs).getByRole("link", { name: /^Atendidos/ }));

    const row = await screen.findByRole("button", { name: /P-0004/ });
    expect(row).toHaveTextContent("CLIENTE 4");
    expect(row).toHaveTextContent("1 línea");
    expect(row).toHaveTextContent("Pedido 4201");
    expect(urls.at(-1)?.queryString).toBe("?tab=attended");
  });

  it("shows a skeleton, never the other tab's rows or an empty message, while a tab loads", async () => {
    renderScreen();
    await screen.findByRole("button", { name: /P-0001/ });
    let release = () => {};
    hold = new Promise((resolve) => (release = resolve));
    fireEvent.click(screen.getByRole("link", { name: /^Atendidos/ }));

    expect(await screen.findByText("Cargando pedidos de clientes")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /P-0001/ })).not.toBeInTheDocument();
    expect(screen.queryByText("No hay pedidos atendidos")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Atendidos/ })).toHaveTextContent("5");
    release();
    expect(await screen.findByRole("button", { name: /P-0004/ })).toBeInTheDocument();
  });

  it("shows when each pedido was sent, in Colombia time", async () => {
    renderScreen();
    expect(await screen.findByRole("button", { name: /P-0001/ })).toHaveTextContent("22/12/2026 10:31");
  });

  it("falls back to Por atender for an unknown tab", async () => {
    renderScreen("?tab=otra");
    expect(await screen.findByRole("button", { name: /P-0001/ })).toBeInTheDocument();
    expect(requests).toEqual(["GET /api/customer-pedidos?status=to_attend"]);
  });

  it("moves the selection with the arrows and goes to the detail with Enter", async () => {
    renderScreen("?pedido=1");
    const first = await screen.findByRole("button", { name: /P-0001/ });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    const second = screen.getByRole("button", { name: /P-0002/ });
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute("aria-current", "true");
    fireEvent.keyDown(second, { key: "Enter" });
    expect(screen.getByRole("region", { name: "Pedido abierto" })).toHaveFocus();
    expect(await heading(2)).toBeInTheDocument();
  });

  it.each([
    ["to_attend", "No hay pedidos por atender"],
    ["returned", "No hay pedidos devueltos"],
    ["attended", "No hay pedidos atendidos"],
  ])("has its own message for an empty %s tab", async (tab, message) => {
    store.clear();
    renderScreen(`?tab=${tab}`);
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("asks nothing without the permission", async () => {
    renderScreen("", ["orders.capture"]);
    expect(await screen.findByText("Sin permiso para esta pantalla")).toBeInTheDocument();
    expect(requests).toEqual([]);
  });
});

describe("the open pedido", () => {
  const checked = pedido(1, {
    lines: [
      line(1, { other_orders: [OTHER_ORDER], format_warnings: ["La placa no tiene el formato."] }),
      line(2, { line_type: "rango", plate_number: "KWD10G", plate_to: "KWD19G", quantity: 10, unit_price: null, estimated_value: null }),
    ],
    missing_tariff: true,
  });

  it("shows the checks of each line, linking the other order with records.view", async () => {
    store.set(1, checked);
    renderScreen("?pedido=1", [...REVIEW, "records.view", "customers.manage"]);
    await heading(1);
    expect(screen.getByText("La placa no tiene el formato.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "4127" })).toHaveAttribute("href", "/orders?order=41");
    expect(screen.getByRole("link", { name: "CLIENTE 1" })).toHaveAttribute("href", "/customers?customer=12");
    expect(screen.getByText("No incluye las líneas sin tarifa.")).toBeInTheDocument();
    expect(screen.getByText("Sin tarifa")).toBeInTheDocument();
    expect(screen.getByText("10 placas")).toBeInTheDocument();
  });

  it("names the other order and the customer as text without those permissions", async () => {
    store.set(1, checked);
    renderScreen("?pedido=1");
    await heading(1);
    expect(screen.getByText(/Ya está en el pedido/)).toHaveTextContent("Ya está en el pedido 4127 de FLOTA ANDINA");
    expect(screen.queryByRole("link", { name: "4127" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "CLIENTE 1" })).not.toBeInTheDocument();
  });

  it("says nothing about tariffs when every line has one", async () => {
    renderScreen("?pedido=1");
    await heading(1);
    expect(screen.getByText("Valor estimado").parentElement).toHaveTextContent(/120\.000/);
    expect(screen.queryByText("No incluye las líneas sin tarifa.")).not.toBeInTheDocument();
  });

  it("offers Crear pedido only with orders.capture", async () => {
    renderScreen("?pedido=1", [...REVIEW, "orders.capture"]);
    await heading(1);
    expect(screen.getByRole("link", { name: "Crear pedido" })).toHaveAttribute("href", "/orders/new?customer_pedido_id=1");
  });

  it("offers only the return without orders.capture", async () => {
    renderScreen("?pedido=1");
    await heading(1);
    expect(screen.queryByRole("link", { name: "Crear pedido" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Devolver para corregir" })).toBeInTheDocument();
  });

  it.each([3, 4])("offers no action on the returned or attended pedido %i", async (id) => {
    renderScreen(`?pedido=${id}`, [...REVIEW, "orders.capture", "records.view"]);
    await heading(id);
    expect(screen.queryByRole("link", { name: "Crear pedido" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Devolver para corregir" })).not.toBeInTheDocument();
  });

  it("shows the note, who returned it and when", async () => {
    renderScreen("?pedido=3");
    await heading(3);
    expect(screen.getByText("Falta la ciudad.")).toBeInTheDocument();
    expect(screen.getByText("22/12/2026 12:00, por ana")).toBeInTheDocument();
  });

  it("links the order that attended one", async () => {
    renderScreen("?pedido=4", [...REVIEW, "records.view"]);
    await heading(4);
    expect(screen.getByRole("link", { name: "4201" })).toHaveAttribute("href", "/orders?order=61");
  });

  it("says it can't find an unknown pedido", async () => {
    renderScreen("?pedido=99");
    expect(await screen.findByText("No encontramos este pedido de cliente")).toBeInTheDocument();
  });
});

describe("returning a pedido", () => {
  it("sends nothing without a note", async () => {
    renderScreen("?pedido=1");
    await sendNote("   ");
    expect(await screen.findByText("Escribe qué debe corregir el cliente antes de devolver el pedido.")).toBeInTheDocument();
    expect(patches).toEqual([]);
  });

  it("forgets the missing note message when the dialog is opened again", async () => {
    renderScreen("?pedido=1");
    const dialog = await sendNote("   ");
    await screen.findByText(/^Escribe qué debe corregir/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await openDialog();
    expect(screen.queryByText(/^Escribe qué debe corregir/)).not.toBeInTheDocument();
  });

  it("sends the trimmed note, keeps the pedido open and moves the focus to its heading", async () => {
    renderScreen("?pedido=1");
    await sendNote("  Falta la ciudad.  ");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(patches).toEqual([{ status: "returned", return_note: "Falta la ciudad." }]);
    expect(await heading(1)).toHaveFocus();
    expect(screen.getByText("Lo que el cliente debe corregir")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Devolver para corregir" })).not.toBeInTheDocument();
  });

  it("shows the API's message under the note", async () => {
    refuse = () => json(400, { error: { code: "invalid_fields", message: "Revisa los campos.", fields: { return_note: "La nota no sirve." } } });
    renderScreen("?pedido=1");
    const dialog = await sendNote("Falta la ciudad.");
    expect(await within(dialog).findByText("La nota no sirve.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Qué debe corregir"), { target: { value: "Otra" } });
    await waitFor(() => expect(within(dialog).queryByText("La nota no sirve.")).not.toBeInTheDocument());
  });

  it("closes the dialog on a conflict, says why and reloads the pedido and the list", async () => {
    refuse = () => {
      store.set(1, { ...ATTENDED, id: 1, number: "P-0001" });
      return json(409, { error: { code: "pedido_not_returnable", message: "Este pedido ya fue atendido." } });
    };
    renderScreen("?pedido=1");
    await sendNote("Falta la ciudad.");
    expect(await screen.findByText("Este pedido ya fue atendido.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Atendido con el pedido/)).toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(requests.filter((request) => request === "GET /api/customer-pedidos/1")).toHaveLength(2);
    expect(requests.filter((request) => request.startsWith("GET /api/customer-pedidos?"))).toHaveLength(2);
  });

  it("keeps the note when the server fails", async () => {
    refuse = () => json(500, { error: { code: "internal", message: "Algo salió mal." } });
    renderScreen("?pedido=1");
    const dialog = await sendNote("Falta la ciudad.");
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Qué debe corregir")).toHaveValue("Falta la ciudad.");
  });
});
