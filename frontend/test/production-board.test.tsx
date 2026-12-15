import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { type ProductionOrderSummary, ProductionScreen } from "@/features/production";
import { OrderCard } from "@/features/production/components/order-card";
import { SessionProvider } from "@/lib/auth";
import { todayInBogota } from "@/lib/dates";

type Handler = (request: Request) => Response | Promise<Response>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const MANAGE = ["production.view", "production.manage"];

function order(id: number, status: string, extra: Partial<ProductionOrderSummary> = {}): ProductionOrderSummary {
  return {
    id,
    order_number: String(8000 + id),
    customer: "TRANSITOS SAS",
    plates: [{ plate_number: `ABC${id}00`, plate_type: "CARRO PARTICULAR" }],
    delivery_date: null,
    has_declaration: false,
    status,
    status_changed_at: null,
    ...extra,
  };
}

const ORDERS = [order(1, "pending"), order(2, "pending"), order(3, "ready"), order(4, "delivered")];

let lists: number;
let events: unknown[];

// /api/auth/me signs in a user with `permissions`; the list answers ORDERS;
// /events answers `events` (200 by default); a detail answers its order.
function mockApi({ permissions = MANAGE, onEvent }: { permissions?: string[]; onEvent?: Handler } = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return json(200, { user: { id: 1, username: "ana" }, permissions });
      if (path === "/api/production-orders") {
        lists += 1;
        return json(200, { items: ORDERS });
      }
      const event = path.match(/^\/api\/production-orders\/(\d+)\/events$/);
      if (event) {
        events.push(await request.clone().json());
        return onEvent ? onEvent(request) : json(200, {});
      }
      const detail = path.match(/^\/api\/production-orders\/(\d+)$/);
      if (detail) {
        const summary = ORDERS.find((row) => row.id === Number(detail[1]))!;
        return json(200, {
          ...summary,
          order_date: "2026-12-01",
          client_order_number: null,
          tracking_number: null,
          notes: null,
          received_by: null,
          plates: [],
          events: [],
          declaration_ids: [],
          declarations: [],
          delivery: null,
        });
      }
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
          <ProductionScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
  return client;
}

function column(name: string) {
  return screen.getByRole("region", { name });
}

function card(number: string) {
  return screen.getByRole("article", { name: `Pedido ${number}` });
}

// jsdom lays nothing out: each column is 280 px wide, 300 px apart, and what
// is inside a column sits inside its frame, so dnd-kit can measure a drop.
// The drag overlay, outside the columns, starts where the dragged card is.
function layOutColumns(dragged: string) {
  const statuses = ["pending", "in_progress", "ready", "delivered"];
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const section = this.closest("[data-status]");
    const index = section ? statuses.indexOf(section.getAttribute("data-status") ?? "") : -1;
    if (index < 0) return new DOMRect(statuses.indexOf(dragged) * 300 + 10, 60, 260, 120);
    const left = index * 300;
    return this === section ? new DOMRect(left, 0, 280, 800) : new DOMRect(left + 10, 60, 260, 120);
  });
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  lists = 0;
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
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("production board", () => {
  it("asks for the orders again every 30 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockApi();
    renderScreen();
    await screen.findByRole("article", { name: "Pedido 8001" });
    expect(lists).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    await waitFor(() => expect(lists).toBe(2));
  });

  it("counts the cards of each column", async () => {
    mockApi();
    renderScreen();
    await screen.findByRole("article", { name: "Pedido 8001" });

    expect(within(column("Por realizar")).getAllByRole("article")).toHaveLength(2);
    expect(within(column("Por realizar")).getByText("2 pedidos")).toBeInTheDocument();
    expect(within(column("Lista para entregar")).getByText("1 pedido")).toBeInTheDocument();
    expect(within(column("En realización")).getByText("0 pedidos")).toBeInTheDocument();
    expect(within(column("En realización")).getByText("Sin pedidos en realización")).toBeInTheDocument();
  });

  it("shows the steps to production.manage and none to production.view only", async () => {
    mockApi();
    renderScreen();
    await screen.findByRole("article", { name: "Pedido 8001" });
    expect(within(card("8001")).getByRole("button", { name: "Empezar realización" })).toBeInTheDocument();
    expect(within(card("8001")).getByRole("button", { name: "Mover pedido 8001" })).toBeInTheDocument();
    expect(within(card("8003")).getByRole("button", { name: "Entregar" })).toBeInTheDocument();
    expect(within(card("8004")).getByRole("button", { name: "Ver acciones del pedido 8004" })).toBeInTheDocument();
  });

  it("is read-only for production.view", async () => {
    mockApi({ permissions: ["production.view"] });
    renderScreen();
    await screen.findByRole("article", { name: "Pedido 8001" });
    for (const number of ["8001", "8002", "8003", "8004"]) {
      expect(within(card(number)).queryByRole("button")).not.toBeInTheDocument();
    }
  });

  it("moves the card at once and puts it back with the API's message on a 409", async () => {
    let answer!: (response: Response) => void;
    mockApi({ onEvent: () => new Promise((resolve) => (answer = resolve)) });
    renderScreen();
    await screen.findByRole("article", { name: "Pedido 8001" });

    fireEvent.click(within(card("8001")).getByRole("button", { name: "Empezar realización" }));
    await waitFor(() => expect(within(column("En realización")).getByRole("article", { name: "Pedido 8001" })).toBeInTheDocument());
    expect(events).toEqual([{ type: "advance", expected_status: "pending" }]);

    const message = "El estado de la orden cambió mientras tanto. Revisa el estado actual e inténtalo de nuevo.";
    answer(json(409, { error: { code: "status_changed", message, current_status: "in_progress" } }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    await waitFor(() => expect(within(column("Por realizar")).getByRole("article", { name: "Pedido 8001" })).toBeInTheDocument());
  });

  it("opens the delivery panel from Entregar and posts no event", async () => {
    mockApi();
    renderScreen();
    await screen.findByRole("article", { name: "Pedido 8001" });

    fireEvent.click(within(card("8003")).getByRole("button", { name: "Entregar" }));
    expect(await screen.findByRole("dialog", { name: "Entregar pedido 8003" })).toBeInTheDocument();
    expect(events).toEqual([]);
  });

  it("opens the delivery panel when a ready card is dragged to Entregada, and posts no event", async () => {
    mockApi();
    renderScreen();
    await screen.findByRole("article", { name: "Pedido 8001" });
    layOutColumns("ready");

    const handle = within(card("8003")).getByRole("button", { name: "Mover pedido 8003" });
    // The keyboard sensor listens for the next keys after a tick.
    const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    handle.focus();
    fireEvent.keyDown(handle, { code: "Space", key: " " });
    await tick();
    fireEvent.keyDown(handle, { code: "ArrowRight", key: "ArrowRight" });
    await tick();
    fireEvent.keyDown(handle, { code: "Space", key: " " });

    expect(await screen.findByRole("dialog", { name: "Entregar pedido 8003" })).toBeInTheDocument();
    expect(events).toEqual([]);
  });
});

describe("order panel from the list", () => {
  it("opens with a click on a row, with no page load", async () => {
    mockApi();
    renderScreen("?view=list");
    const table = await screen.findByRole("table", { name: "Pedidos en producción" });
    fireEvent.click(await within(table).findByText("8001"));
    expect(await screen.findByRole("dialog", { name: "Pedido 8001" })).toBeInTheDocument();
  });
});

describe("order card", () => {
  // The number links through the URL state.
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <NuqsTestingAdapter searchParams="?view=list&q=abc">{children}</NuqsTestingAdapter>
  );

  it("colors the delivery badge by the date", () => {
    const today = todayInBogota();
    const shift = (days: number) => {
      const date = new Date(`${today}T12:00:00Z`);
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    };
    const { rerender } = render(<OrderCard order={order(1, "pending", { delivery_date: shift(-1) })} today={today} />, { wrapper });
    expect(screen.getByText(/^Vencida, /).closest("[data-tone]")).toHaveAttribute("data-tone", "danger");
    rerender(<OrderCard order={order(1, "pending", { delivery_date: today })} today={today} />);
    expect(screen.getByText(/^Hoy, /).closest("[data-tone]")).toHaveAttribute("data-tone", "warning");
    rerender(<OrderCard order={order(1, "pending", { delivery_date: shift(2) })} today={today} />);
    expect(screen.getByText(/^\d{2}\/\d{2}\/\d{4}$/).closest("[data-tone]")).toHaveAttribute("data-tone", "neutral");
    rerender(<OrderCard order={order(1, "pending")} today={today} />);
    expect(document.querySelector("[data-tone]")).toBeNull();
  });

  it("shows three plates, then how many more, and the type of a plate with no number", () => {
    const plates = [
      { plate_number: null, plate_type: "MOTO PARTICULAR" },
      ...[1, 2, 3, 4].map((n) => ({ plate_number: `XYZ${n}0`, plate_type: "CARRO PARTICULAR" })),
    ];
    render(<OrderCard order={order(1, "pending", { plates, has_declaration: true })} today="2026-12-14" />, { wrapper });
    const list = screen.getByRole("list", { name: "Placas" });
    expect(list).toHaveTextContent("MOTO PARTICULAR");
    expect(list).toHaveTextContent("y 2 placas más");
    expect(screen.getByText("Con declaración")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "N.º de pedido 8001" })).toHaveAttribute("href", "/production?view=list&q=abc&order=1");
  });
});
