import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/(app)/page";
import { Providers } from "@/app/providers";
import { TooltipProvider } from "@/components/ui/tooltip";
import { axisTicks } from "@/features/dashboard/chart-scale";
import { AttentionList } from "@/features/dashboard/components/attention-list";
import { BlankStockList } from "@/features/dashboard/components/blank-stock-list";
import { KpiTiles } from "@/features/dashboard/components/kpi-tiles";
import { PlatesByDay } from "@/features/dashboard/components/plates-by-day";
import { DASHBOARD } from "@/features/dashboard/story-fixtures";
import { greeting, initials, ordersDifferenceText, platesDayText } from "@/features/dashboard/texts";
import { formatCurrency } from "@/lib/format";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));
// The router's link, marked, so a plain <a> can be told apart from it.
vi.mock("next/link", () => ({ default: (props: React.ComponentProps<"a">) => <a data-router {...props} /> }));

const ADMIN = [
  "orders.capture", "records.view", "duplicates.review", "customers.manage", "production.view", "inventory.manage",
  "declarations.review", "pricing.manage", "cash_summary.view", "users.manage",
];
const FAILED_TEXT = "No pudimos cargar esta información.";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

// /api/auth/me signs in ana with `permissions`; /api/dashboard answers
// `dashboard()`. Returns the dashboard requests made so far.
function mockApi(permissions: string[], dashboard: () => Response = () => json(200, DASHBOARD)) {
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(input instanceof Request ? input.url : String(input)).pathname;
      if (path === "/api/auth/me") return json(200, { user: { id: 1, username: "ana" }, permissions });
      if (path !== "/api/dashboard") throw new Error(`unexpected request to ${path}`);
      requests.push(path);
      return dashboard();
    }),
  );
  return requests;
}

function renderHome() {
  return render(
    <Providers>
      <TooltipProvider>
        <HomePage />
      </TooltipProvider>
    </Providers>,
  );
}

const refused = () => json(400, { error: { code: "bad_request", message: "x" } });
const head = () => screen.findByRole("heading", { level: 1, name: /, ana$/ });
const block = (name: string) => screen.getByRole("region", { name });

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Inicio", () => {
  it("shows an admin the head and every block, from one request", async () => {
    const requests = mockApi(ADMIN);
    renderHome();

    await head();
    expect(screen.getByRole("link", { name: "Cuadre de hoy" })).toHaveAttribute("href", "/cash-summary");
    expect(await screen.findByText("Pedidos hoy")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent)).toEqual([
      "Producción", "Requiere atención", "Actividad reciente", "Placas registradas", "Láminas",
    ]);
    expect(requests).toHaveLength(1);
  });

  it("shows only the blocks of the user's permissions", async () => {
    mockApi(["cash_summary.view"], () => json(200, { kpis: { cash_today: { total: 130000, orders: 1 } } }));
    renderHome();

    expect(await screen.findByText("1 pedido")).toBeInTheDocument();
    expect(document.body).toHaveTextContent(formatCurrency(130000).replace(/\s/, " "));
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("hides a block the API left out", async () => {
    mockApi(["production.view", "inventory.manage"], () => json(200, { production: DASHBOARD.production }));
    renderHome();

    expect(await screen.findByRole("link", { name: /Lista para entregar/ })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Láminas" })).not.toBeInTheDocument();
  });

  it("shows the error with Reintentar in each block and keeps the head when the first load fails", async () => {
    let answer = refused;
    mockApi(ADMIN, () => answer());
    renderHome();

    await waitFor(() => expect(screen.getAllByText(FAILED_TEXT)).toHaveLength(6));
    await head();
    answer = () => json(200, DASHBOARD);
    fireEvent.click(within(block("Láminas")).getByRole("button", { name: "Reintentar" }));
    expect(await within(block("Láminas")).findByText("CARRO PARTICULAR")).toBeInTheDocument();
    expect(screen.queryByText(FAILED_TEXT)).not.toBeInTheDocument();
  });

  it("keeps the data when a refresh fails", async () => {
    let answer = () => json(200, DASHBOARD);
    const requests = mockApi(ADMIN, () => answer());
    renderHome();
    expect(await screen.findByText("CARRO PARTICULAR")).toBeInTheDocument();

    answer = refused;
    fireEvent(window, new Event("visibilitychange"));
    await waitFor(() => expect(requests).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByText("CARRO PARTICULAR")).toBeInTheDocument();
    expect(screen.queryByText(FAILED_TEXT)).not.toBeInTheDocument();
  });

  it("keeps the other blocks when one throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockApi(ADMIN, () => json(200, { ...DASHBOARD, blanks: null }));
    renderHome();

    expect(await screen.findByText(FAILED_TEXT)).toBeInTheDocument();
    expect(within(block("Láminas")).getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(within(block("Requiere atención")).getByText("Posibles duplicados")).toBeInTheDocument();
    expect(within(block("Producción")).getByText("En realización")).toBeInTheDocument();
  });

  it("says Sin permisos without any, and asks for nothing", async () => {
    const requests = mockApi([]);
    renderHome();

    expect(await screen.findByRole("heading", { name: "Sin permisos" })).toBeInTheDocument();
    expect(requests).toEqual([]);
  });

  it("links a user with no block to their first screen, and asks for nothing", async () => {
    const requests = mockApi(["orders.capture"]);
    renderHome();

    await head();
    const link = screen.getByRole("link", { name: "Ir a Punto de venta" });
    expect(link).toHaveAttribute("href", "/orders/new");
    expect(link).toHaveAttribute("data-router");
    expect(requests).toEqual([]);
  });

  it("opens Flask pages with a plain link and Next screens through the router", async () => {
    mockApi(ADMIN);
    renderHome();

    const duplicates = await screen.findByRole("link", { name: /Posibles duplicados/ });
    expect(duplicates).toHaveAttribute("href", "/orders/duplicates");
    expect(duplicates).toHaveAttribute("data-router");
    expect(screen.getByRole("link", { name: /guardó el pedido 4127/ })).toHaveAttribute("data-router");
    expect(screen.getByRole("link", { name: /Lámina PÚBLICO baja: 18/ })).toHaveAttribute("data-router");
    expect(screen.getByRole("link", { name: "Ver vencidas" })).toHaveAttribute("href", "/production?overdue=true");
    const ready = within(block("Producción")).getByRole("link", { name: /Lista para entregar/ });
    expect(ready).toHaveAttribute("href", "/production?status=ready");
  });
});

describe("texts", () => {
  it.each([
    ["09:59", "Buenas noches"], ["10:00", "Buenos días"], ["16:59", "Buenos días"], ["17:00", "Buenas tardes"],
    ["23:59", "Buenas tardes"], ["00:00", "Buenas noches"],
  ])("greets at %s UTC (Bogota is 5 h behind) with %s", (time, text) => {
    expect(greeting(new Date(`2026-11-26T${time}:00Z`))).toBe(text);
  });

  it("compares the orders with yesterday", () => {
    expect([3, -2, 0].map(ordersDifferenceText)).toEqual(["3 más que ayer", "2 menos que ayer", "Igual que ayer"]);
  });

  it("names a bar with its plates and day", () => {
    expect(platesDayText(23, "2026-11-26")).toBe("23 placas · 26/11");
    expect(platesDayText(1, "2026-11-26")).toBe("1 placa · 26/11");
    expect(platesDayText(0, "2026-11-26")).toBe("0 placas · 26/11");
  });

  it("takes up to two initials", () => {
    expect(["ana", "jose.ramirez", "maria_del_mar"].map(initials)).toEqual(["A", "JR", "MD"]);
  });
});

describe("KPI tiles", () => {
  it("uses the singular for one", () => {
    render(<KpiTiles kpis={{ plates_to_deliver: { plates: 1, orders: 1 }, cash_today: { total: 0, orders: 1 } }} />);
    expect(screen.getByText("En 1 pedido")).toBeInTheDocument();
    expect(screen.getByText("1 pedido")).toBeInTheDocument();
  });

  it("uses the plural for zero and has no link without overdue deliveries", () => {
    render(
      <KpiTiles
        kpis={{ plates_to_deliver: { plates: 0, orders: 0 }, overdue_deliveries: { count: 0 }, cash_today: { total: 0, orders: 0 } }}
      />,
    );
    expect(screen.getByText("En 0 pedidos")).toBeInTheDocument();
    expect(screen.getByText("0 pedidos")).toBeInTheDocument();
    expect(screen.getByText("Sin entregas vencidas")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("attention list", () => {
  it("skips an unknown kind", () => {
    render(
      <AttentionList
        items={[
          { kind: "siigo_transfers", count: 3, href: "/siigo", category: null, available: null },
          { kind: "declarations_to_review", count: 1, href: "/declarations", category: null, available: null },
        ]}
      />,
    );
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(["Declaración por revisar1"]);
  });

  it.each([
    [1, "Pedido de cliente por atender1"],
    [4, "Pedidos de clientes por atender4"],
  ])("names %i customer pedidos to attend and links to them", (count, text) => {
    render(
      <AttentionList
        items={[{ kind: "customer_pedidos_to_attend", count, href: "/customer-pedidos", category: null, available: null }]}
      />,
    );
    const link = screen.getByRole("link");
    expect(link).toHaveTextContent(text);
    expect(link).toHaveAttribute("href", "/customer-pedidos");
  });

  it("says Todo al día when empty", () => {
    render(<AttentionList items={[]} />);
    expect(screen.getByText("Todo al día")).toBeInTheDocument();
  });
});

describe("blank stock", () => {
  it("clamps the bar and says Stock bajo only under the threshold", () => {
    render(<BlankStockList blanks={DASHBOARD.blanks} />);
    const bars = screen.getAllByRole("progressbar");
    expect(bars.map((bar) => bar.getAttribute("value"))).toEqual(["50", "50", "18", "0"]);
    expect(screen.getAllByText(/Stock bajo/).map((text) => text.textContent)).toEqual([
      "Stock bajo: 18 / 50",
      "Stock bajo: -4 / 50",
    ]);
  });
});

describe("plates chart", () => {
  function renderChart(days = DASHBOARD.plates_by_day) {
    render(
      <TooltipProvider>
        <PlatesByDay days={days} />
      </TooltipProvider>,
    );
  }

  it("is one tab stop whose bars answer the arrows, Home and End", () => {
    renderChart();
    const bars = screen.getAllByRole("img");
    expect(bars).toHaveLength(14);
    expect(bars.filter((bar) => bar.getAttribute("tabindex") === "0")).toEqual([bars[13]]);

    act(() => bars[13].focus());
    expect(screen.getByRole("tooltip")).toHaveTextContent("19 placas · 26/11");
    fireEvent.keyDown(bars[13], { key: "ArrowLeft" });
    expect(bars[12]).toHaveFocus();
    expect(screen.getByRole("tooltip")).toHaveTextContent("28 placas · 25/11");
    fireEvent.keyDown(bars[12], { key: "Home" });
    expect(bars[0]).toHaveFocus();
    fireEvent.keyDown(bars[0], { key: "ArrowLeft" });
    expect(bars[0]).toHaveFocus();
    fireEvent.keyDown(bars[0], { key: "End" });
    expect(bars[13]).toHaveFocus();
    expect(bars.filter((bar) => bar.getAttribute("tabindex") === "0")).toEqual([bars[13]]);
    fireEvent.keyDown(bars[13], { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("switches to a table of the same days and back", () => {
    renderChart();
    fireEvent.click(screen.getByRole("button", { name: "Ver como tabla" }));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(15);
    expect(screen.getByRole("row", { name: "26/11/2026 19" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver gráfico" }));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("draws an empty axis for 14 zeros", () => {
    renderChart(DASHBOARD.plates_by_day.map(({ date }) => ({ date, count: 0 })));
    expect(document.body.innerHTML).not.toMatch(/NaN|Infinity/);
    expect(screen.getAllByRole("img")).toHaveLength(14);
  });

  it("picks round ticks that fit the highest day", () => {
    expect(axisTicks(0)).toEqual([0]);
    expect(axisTicks(1)).toEqual([0, 1]);
    expect(axisTicks(4)).toEqual([0, 1, 2, 3, 4]);
    expect(axisTicks(41)).toEqual([0, 20, 40, 60]);
    expect(axisTicks(1234)).toEqual([0, 500, 1000, 1500]);
  });
});
