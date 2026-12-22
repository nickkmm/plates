import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrderNewScreen } from "@/features/orders";
import { createDraft, type OrderDraft } from "@/features/orders/draft-schema";
import { loadDraft, saveDraft } from "@/features/orders/draft-storage";
import type { ProductionOrder, ProductionOrderSummary } from "@/features/production";
import { SessionProvider } from "@/lib/auth";

const MARIA = {
  id: 12, name: "MARIA LOPEZ", type: "EMPRESA", document_type: "NIT", document_number: "900",
  document_relation: null, phone: null, email: null, address: null, neighborhood: null, municipality: null,
  parent: null, members: [], billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
};
const ALL = ["orders.capture", "production.view", "production.deliver"];
const READY: ProductionOrderSummary = {
  id: 7, order_number: "4127", customer: "MARIA LOPEZ",
  plates: [{ plate_number: "KWD91G", plate_type: "MOTO PARTICULAR" }],
  delivery_date: null, has_declaration: false, status: "ready", status_changed_at: "2026-09-04T10:00:00Z",
};
const DETAIL: ProductionOrder = {
  id: 7, order_number: "4127", order_date: "2026-09-03", customer: "MARIA LOPEZ", delivery_date: null,
  client_order_number: null, tracking_number: null, notes: null, received_by: null, status: "ready",
  status_changed_at: "2026-09-04T10:00:00Z", plates: [], events: [], declaration_ids: [], declarations: [], delivery: null,
};

let permissions: string[];
let readyItems: ProductionOrderSummary[];
let listFails: boolean;
// Every request to /api/production-orders (its query string) and every POST.
let listQueries: URLSearchParams[];
let posts: string[];

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function answer(request: Request): Response {
  const url = new URL(request.url);
  if (request.method === "POST") posts.push(url.pathname);
  if (url.pathname === "/api/auth/me") return json(200, { user: { id: 1, username: "ana", roles: [] }, permissions });
  if (url.pathname === "/api/customers/12") return json(200, MARIA);
  if (url.pathname === "/api/production-orders") {
    listQueries.push(url.searchParams);
    if (listFails) return json(500, { error: { code: "internal", message: "Algo salió mal." } });
    return json(200, { items: readyItems });
  }
  if (url.pathname === "/api/production-orders/7") return json(200, DETAIL);
  return json(200, { items: [] });
}

function withCustomer(customer: OrderDraft["customer"] | null): OrderDraft {
  const draft = createDraft();
  return {
    ...draft,
    header: { ...draft.header, order_number: "598" },
    customer: customer ?? draft.customer,
  };
}

const STORED = { kind: "existing" as const, id: 12, name: "MARIA LOPEZ", fields: createDraft().customer.fields };

beforeEach(() => {
  permissions = ALL;
  readyItems = [READY];
  listFails = false;
  listQueries = [];
  posts = [];
  window.localStorage.clear();
  Element.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => answer(input instanceof Request ? input : new Request(String(input)))),
  );
});

afterEach(() => vi.unstubAllGlobals());

async function renderScreen(draft: OrderDraft) {
  saveDraft(1, draft);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter hasMemory>
          <OrderNewScreen />
        </NuqsTestingAdapter>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Nuevo pedido" });
}

const heading = () => screen.queryByRole("heading", { name: "Listos para entregar" });

describe("Listos para entregar", () => {
  it("lists the stored customer's ready orders with status=ready and customer_id", async () => {
    await renderScreen(withCustomer(STORED));
    const deliver = await screen.findByRole("button", { name: "Entregar pedido 4127" });
    expect(deliver).toHaveAttribute("type", "button");
    expect(screen.getByText("Pedido 4127")).toBeInTheDocument();
    expect(heading()).toBeInTheDocument();
    expect(listQueries).toHaveLength(1);
    expect(listQueries[0].get("status")).toBe("ready");
    expect(listQueries[0].get("customer_id")).toBe("12");
  });

  it("renders nothing and asks nothing without a stored customer", async () => {
    await renderScreen(withCustomer(null));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(heading()).not.toBeInTheDocument();
    expect(listQueries).toHaveLength(0);
  });

  it("renders nothing for a new customer", async () => {
    await renderScreen(withCustomer({ kind: "new", name: "LUIS", parent: null, fields: createDraft().customer.fields }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(heading()).not.toBeInTheDocument();
    expect(listQueries).toHaveLength(0);
  });

  it("renders nothing when the customer has no ready orders", async () => {
    readyItems = [];
    await renderScreen(withCustomer(STORED));
    await waitFor(() => expect(listQueries).toHaveLength(1));
    await waitFor(() => expect(heading()).not.toBeInTheDocument());
  });

  it("renders nothing without production.deliver", async () => {
    permissions = ["orders.capture", "production.view"];
    await renderScreen(withCustomer(STORED));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(heading()).not.toBeInTheDocument();
    expect(listQueries).toHaveLength(0);
  });

  it("says the load failed and refetches with Reintentar", async () => {
    listFails = true;
    await renderScreen(withCustomer(STORED));
    expect(await screen.findByText("No pudimos cargar los pedidos listos para entregar.")).toBeInTheDocument();
    listFails = false;
    const before = listQueries.length;
    const section = heading()!.closest("section")!;
    fireEvent.click(within(section).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("button", { name: "Entregar pedido 4127" })).toBeInTheDocument();
    expect(listQueries).toHaveLength(before + 1);
  });

  it("opens the delivery panel with Entregar and leaves the draft as typed", async () => {
    await renderScreen(withCustomer(STORED));
    fireEvent.click(await screen.findByRole("button", { name: "Entregar pedido 4127" }));
    const dialog = await screen.findByRole("dialog", { name: "Entregar pedido 4127" });
    expect(within(dialog).getByLabelText("Nombre de quien recibe")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText(/N.º de pedido/)).toHaveValue("598");
    expect(loadDraft(1)?.customer).toMatchObject({ kind: "existing", id: 12 });
    expect(loadDraft(1)?.header.order_number).toBe("598");
    expect(posts).toEqual([]);
  });
});
