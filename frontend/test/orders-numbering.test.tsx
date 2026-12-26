import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrderNewScreen } from "@/features/orders";
import { orderKeys } from "@/features/orders/api/order-keys";
import { createDraft, type OrderDraft } from "@/features/orders/draft-schema";
import { saveDraft } from "@/features/orders/draft-storage";
import { SessionProvider } from "@/lib/auth";

const MARIA = {
  id: 12, name: "MARIA LOPEZ", type: "CLIENTE", document_type: "CÉDULA", document_number: "1020304050",
  document_relation: null, phone: null, email: null, address: null, neighborhood: null, municipality: null,
  parent: null, members: [], billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
};
const SETTINGS = "/api/orders/settings";
const ASSIGNED = "Se asigna al guardar";

let assigns: boolean;
let settingsFail: boolean;
let saveAnswer: () => Response;
let posts: Record<string, unknown>[];
let lookups: string[];
let client: QueryClient;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function answer(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/api/auth/me") {
    return json(200, { user: { id: 1, username: "ana", roles: [] }, permissions: ["orders.capture"] });
  }
  if (pathname === SETTINGS) {
    return settingsFail
      ? json(500, { error: { code: "internal", message: "Algo salió mal." } })
      : json(200, { assigns_order_number: assigns });
  }
  if (pathname === "/api/customers/12") return json(200, MARIA);
  if (pathname === "/api/orders" && request.method === "POST") {
    posts.push((await request.json()) as Record<string, unknown>);
    return saveAnswer();
  }
  if (searchParams.has("order_number")) lookups.push(searchParams.get("order_number") ?? "");
  return json(200, { items: [] });
}

function readyDraft(changes: Partial<OrderDraft> = {}): OrderDraft {
  const draft = createDraft();
  return {
    ...draft,
    header: { ...draft.header, payment_method: "EFECTIVO" },
    customer: { kind: "existing", id: 12, name: "MARIA LOPEZ", fields: draft.customer.fields },
    lines: [{ ...draft.lines[0], plate_number: "ABC12D" }],
    ...changes,
  };
}

function withNumber(order_number: string, changes: Partial<OrderDraft> = {}): OrderDraft {
  const draft = readyDraft(changes);
  return { ...draft, header: { ...draft.header, order_number } };
}

beforeEach(() => {
  assigns = true;
  settingsFail = false;
  saveAnswer = () => json(201, { id: 61, order_number: "4001" });
  posts = [];
  lookups = [];
  window.localStorage.clear();
  Element.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => answer(input instanceof Request ? input : new Request(String(input)))),
  );
});

afterEach(() => vi.unstubAllGlobals());

function renderScreen(draft: OrderDraft = readyDraft()) {
  saveDraft(1, draft);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter hasMemory>
          <OrderNewScreen />
        </NuqsTestingAdapter>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

const numberField = () => screen.findByLabelText(/N.º de pedido/);
const saveOrder = () => fireEvent.click(screen.getAllByRole("button", { name: "Guardar pedido" })[0]);

describe("with the number assigned on save", () => {
  it("shows a read-only field that is not required and looks nothing up", async () => {
    renderScreen(withNumber("598"));
    const field = await numberField();
    expect(field).toHaveValue(ASSIGNED);
    expect(field).toHaveAttribute("readonly");
    expect(field).not.toHaveAttribute("aria-required");
    expect(screen.queryByText(/Número en el documento/)).not.toBeInTheDocument();
    expect(lookups).toEqual([]);
  });

  it("shows the number of the loaded file for reference", async () => {
    renderScreen(withNumber("4130", { source: { kind: "file" } }));
    expect(await numberField()).toHaveAccessibleDescription("Número en el documento: 4130");
  });

  it("sends no number, names the assigned one and starts again at the date", async () => {
    renderScreen(withNumber("598"));
    await numberField();
    saveOrder();
    await waitFor(() => expect(document.getElementById("order-order-date")).toHaveFocus());
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ order_number: null, replace: false });
    expect(await numberField()).toHaveValue(ASSIGNED);
  });

  it("never offers to replace an order", async () => {
    const order = { id: 41, order_number: "4127", order_date: "2026-05-04", customer: "PTO.V" };
    saveAnswer = () =>
      json(409, { error: { code: "order_number_exists", message: "Ya existe.", orders: [order] } });
    renderScreen();
    await numberField();
    saveOrder();
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reemplazar" })).not.toBeInTheDocument();
  });

  it("asks for the number again when the API stopped assigning it", async () => {
    const message = "Escribe el número del pedido.";
    saveAnswer = () => json(400, { error: { code: "invalid_fields", message, fields: { order_number: message } } });
    renderScreen();
    await numberField();
    assigns = false;
    saveOrder();
    await waitFor(async () => expect(await numberField()).not.toHaveAttribute("readonly"));
    expect(await numberField()).toHaveAccessibleDescription(expect.stringContaining(message));
  });
});

describe("the numbering settings", () => {
  it("shows the skeleton, then the error, and opens the form after a retry", async () => {
    settingsFail = true;
    renderScreen();
    expect(await screen.findByText("Cargando nuevo pedido")).toBeInTheDocument();
    const retry = await screen.findByRole("button", { name: "Reintentar" }, { timeout: 8000 });
    expect(screen.queryByRole("form")).not.toBeInTheDocument();

    settingsFail = false;
    fireEvent.click(retry);
    expect(await numberField()).toHaveValue(ASSIGNED);
  }, 20_000);

  it("keeps the open form when a later read fails", async () => {
    renderScreen();
    await numberField();
    settingsFail = true;
    await act(() => client.invalidateQueries({ queryKey: orderKeys.settings() }));
    await waitFor(() => expect(client.getQueryState(orderKeys.settings())?.status).toBe("error"), { timeout: 8000 });
    expect(await numberField()).toHaveValue(ASSIGNED);
  }, 20_000);

  it("leaves the number to be typed while the API doesn't assign it", async () => {
    assigns = false;
    renderScreen(withNumber("598"));
    const field = await numberField();
    expect(field).toHaveValue("598");
    expect(field).not.toHaveAttribute("readonly");
    await waitFor(() => expect(lookups).toContain("598"));
  });
});
