import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { type CashSummary, CashSummaryScreen } from "@/features/cash-summary";
import { todayInBogota, yesterdayRange } from "@/lib/dates";
import { SessionProvider } from "@/lib/auth";

type Handler = (request: Request) => Response | Promise<Response>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const ME = { user: { id: 1, username: "ana", roles: ["point_of_sale"] }, permissions: ["cash_summary.view"] };

function summary(overrides: Partial<CashSummary> = {}): CashSummary {
  return {
    from: "2026-12-01",
    to: "2026-12-01",
    total: 180000,
    totals_by_payment_method: [
      { payment_method: "EFECTIVO", total: 130000 },
      { payment_method: "TRANSFERENCIA", total: 50000 },
    ],
    days: [
      {
        order_date: "2026-12-01",
        subtotal: 180000,
        rows: [
          { payment_method: "EFECTIVO", plate_count: 2, quantity: 2, total: 130000 },
          { payment_method: "TRANSFERENCIA", plate_count: 1, quantity: 1, total: 50000 },
        ],
      },
    ],
    missing_price: { plate_count: 0, orders: [] },
    ...overrides,
  };
}

let requests: URL[];

// /api/auth/me signs in a cash_summary.view user; the cash summary paths answer their handlers.
function mockApi(routes: { summary?: Handler; pdf?: Handler; me?: unknown }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const url = new URL(request.url);
      if (url.pathname === "/api/auth/me") return json(200, routes.me ?? ME);
      requests.push(url);
      if (url.pathname === "/api/cash-summary") return routes.summary ? routes.summary(request) : json(200, summary());
      if (url.pathname === "/api/cash-summary/pdf") {
        return routes.pdf
          ? routes.pdf(request)
          : new Response(new Blob(["%PDF-1.4"], { type: "application/pdf" }), { status: 200, headers: { "Content-Type": "application/pdf" } });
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
          <CashSummaryScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

function summaryRequests() {
  return requests.filter((url) => url.pathname === "/api/cash-summary");
}

beforeEach(() => {
  requests = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cash summary", () => {
  it("shows the Total card and one card per payment method in COP", async () => {
    mockApi({});
    renderScreen();
    const totals = await screen.findByRole("region", { name: "Totales" });
    const cards = within(totals).getAllByRole("article");
    expect(cards.map((card) => card.textContent)).toEqual(["Total$\u{a0}180.000", "EFECTIVO$\u{a0}130.000", "TRANSFERENCIA$\u{a0}50.000"]);
    expect(within(totals).getByRole("button", { name: "No incluye placas anuladas" })).toBeInTheDocument();
  });

  it("asks for today with no params and shows Hoy pressed", async () => {
    mockApi({});
    renderScreen();
    await screen.findByRole("region", { name: "Totales" });
    const today = todayInBogota();
    expect(summaryRequests()[0].search).toBe(`?from=${today}&to=${today}`);
    expect(screen.getByRole("button", { name: "Hoy" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Ayer" })).toHaveAttribute("aria-pressed", "false");
  });

  it("asks for yesterday's range when Ayer is chosen", async () => {
    mockApi({});
    renderScreen();
    await screen.findByRole("region", { name: "Totales" });
    fireEvent.click(screen.getByRole("button", { name: "Ayer" }));
    const { from, to } = yesterdayRange(todayInBogota());
    await waitFor(() => expect(summaryRequests().at(-1)?.search).toBe(`?from=${from}&to=${to}`));
    expect(screen.getByRole("button", { name: "Ayer" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the day table with its subtotal", async () => {
    mockApi({});
    renderScreen();
    const table = await screen.findByRole("table", { name: "01/12/2026" });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Forma de pago", "Placas", "Cantidad", "Total"]);
    expect(within(table).getByRole("row", { name: /Subtotal/ })).toHaveTextContent(/\$\s180\.000$/);
  });

  it("says one plate without price in the singular", async () => {
    mockApi({ summary: () => json(200, summary({ missing_price: { plate_count: 1, orders: [{ id: 7, order_number: "4127" }] } })) });
    renderScreen();
    expect(await screen.findByText("1 placa sin precio no está en el total.")).toBeInTheDocument();
  });

  it("says several plates without price in the plural and links their orders", async () => {
    const orders = [{ id: 7, order_number: "4127" }, { id: 9, order_number: "4130" }];
    mockApi({ summary: () => json(200, summary({ missing_price: { plate_count: 2, orders } })) });
    renderScreen();
    expect(await screen.findByText("2 placas sin precio no están en el total.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver pedidos" }));
    const list = await screen.findByRole("dialog", { name: "Pedidos con placas sin precio" });
    expect(within(list).getByRole("link", { name: "Pedido 4127" })).toHaveAttribute("href", "/orders?order=7");
    expect(within(list).getByRole("link", { name: "Pedido 4130" })).toHaveAttribute("href", "/orders?order=9");
  });

  it("shows no notice when every plate has a price", async () => {
    mockApi({});
    renderScreen();
    await screen.findByRole("region", { name: "Totales" });
    expect(screen.queryByText(/sin precio/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver pedidos" })).not.toBeInTheDocument();
  });

  it("shows a 400's message in one banner and no report", async () => {
    const message = "La fecha inicial no puede ser posterior a la final.";
    mockApi({ summary: () => json(400, { error: { code: "invalid_filter", message } }) });
    renderScreen("?from=2026-12-10&to=2026-12-01");
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Totales" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Descargar PDF" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hoy" })).toBeEnabled();
  });

  it("shows one line for an empty range and moves the focus to the range", async () => {
    mockApi({ summary: () => json(200, summary({ total: 0, totals_by_payment_method: [], days: [] })) });
    renderScreen();
    expect(await screen.findByText("Sin pedidos en estas fechas")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Totales" })).getAllByRole("article")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Cambiar fechas" }));
    expect(screen.getByRole("button", { name: "Hoy" })).toHaveFocus();
  });

  it("tells a user without cash_summary.view they have no permission", async () => {
    mockApi({ me: { ...ME, permissions: ["orders.capture"] } });
    renderScreen();
    expect(await screen.findByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeInTheDocument();
  });

  it("downloads the PDF of the same range", async () => {
    const createObjectURL = vi.fn(() => "blob:cuadre");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    mockApi({});
    renderScreen("?from=2026-11-01&to=2026-11-30");
    fireEvent.click(await screen.findByRole("button", { name: "Descargar PDF" }));
    await waitFor(() => expect(downloads).toEqual(["cuadre_2026-11-01_2026-11-30.pdf"]));
    const pdf = requests.find((url) => url.pathname === "/api/cash-summary/pdf");
    expect(pdf?.search).toBe("?from=2026-11-01&to=2026-11-30");
    expect(createObjectURL).toHaveBeenCalledOnce();
  });

  it("shows the PDF error in a toast", async () => {
    const message = "No tienes permiso para hacer esto.";
    mockApi({ pdf: () => json(403, { error: { code: "forbidden", message } }) });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Descargar PDF" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});
