import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { OrderNewScreen } from "@/features/orders";
import { draftFromApi } from "@/features/orders/draft-from-api";
import { draftReducer, initialState } from "@/features/orders/draft-reducer";
import { createDraft, createLine, isBlankDraft } from "@/features/orders/draft-schema";
import { saveDraft } from "@/features/orders/draft-storage";
import { toOrderBody } from "@/features/orders/order-body";
import type { ApiOrderDraft } from "@/features/orders/schemas";
import { validateDraft } from "@/features/orders/validate-draft";
import { SessionProvider } from "@/lib/auth";

const NO_CUSTOMER = {
  type: null, document_type: null, document_number: null, document_relation: null,
  phone: null, email: null, address: null, neighborhood: null, municipality: null,
};
const NO_HEADER = {
  order_date: null, order_number: null, requested_by: null, receipt_type: null, receipt_number: null,
  payment_method: null, tracking_number: null, client_order_number: null, delivery_date: null,
  payment_date: null, dispatched_by: null, received_by: null, notes: null,
};
const LINE = {
  line_type: "placa" as const, plate_type: "MOTO PARTICULAR", plate_number: "kwd 91g", plate_to: null,
  quantity: 1, city: null, reason: null, vehicle_brand: null, unit_price: 99000,
};

function apiDraft(changes: Partial<ApiOrderDraft> = {}): ApiOrderDraft {
  return {
    header: NO_HEADER, customer_id: null, customer: NO_CUSTOMER, lines: [LINE], notices: [],
    existing_orders: [], declaration_id: null, exempt_plates: [], customer_pedido_id: null, ...changes,
  };
}

describe("draftFromApi", () => {
  it("selects the matched customer, creates a named one, and leaves none without a name", () => {
    const header = { ...NO_HEADER, requested_by: "MARIA LOPEZ" };
    const customer = { ...NO_CUSTOMER, phone: "300", document_type: "PASAPORTE RARO" };
    expect(draftFromApi(apiDraft({ header, customer, customer_id: 12 }), { kind: "file" }).draft.customer).toMatchObject({
      kind: "existing", id: 12, name: "MARIA LOPEZ", fields: { phone: "300", document_type: "" },
    });
    expect(draftFromApi(apiDraft({ header }), { kind: "file" }).draft.customer).toMatchObject({ kind: "new", name: "MARIA LOPEZ" });
    expect(draftFromApi(apiDraft(), { kind: "file" }).draft.customer.kind).toBe("none");
  });

  it("leaves a file's unread date blank and dates a declaration's order today", () => {
    expect(draftFromApi(apiDraft(), { kind: "file" }).draft.header.order_date).toBe("");
    const dated = apiDraft({ header: { ...NO_HEADER, order_date: "2026-07-01" } });
    expect(draftFromApi(dated, { kind: "file" }).draft.header.order_date).toBe("2026-07-01");
    const source = { kind: "declaration" as const, id: 3, exempt_plates: [] };
    expect(draftFromApi(dated, source).draft.header.order_date).toBeNull();
  });

  it("types the plates, follows the city rule and keeps the tariff as the price", () => {
    const lines = [
      LINE,
      { ...LINE, plate_type: "CARRO PARTICULAR", plate_number: "abc123" },
      { ...LINE, plate_type: null, plate_number: "abc123", city: "CALI" },
    ];
    const { draft } = draftFromApi(apiDraft({ lines }), { kind: "file" });
    expect(draft.lines.map((line) => [line.id, line.plate_type, line.plate_number, line.city, line.price_edited])).toEqual([
      [1, "MOTO PARTICULAR", "KWD91G", "COLOMBIA", false],
      [2, "CARRO PARTICULAR", "ABC123", "", false],
      [3, "", "ABC123", "CALI", false],
    ]);
    expect(draft.next_line_id).toBe(4);
  });

  it("puts each notice under its field, and the rest in the banner", () => {
    const notices = [
      { field: "order_number", message: "Escribe el N.º de pedido." },
      { field: "lines.1.plate_type", message: "Elige el tipo." },
      { field: "lines.0.reason", message: "Sin campo." },
      { field: null, message: "General." },
    ];
    const loaded = draftFromApi(apiDraft({ lines: [LINE, LINE], notices }), { kind: "file" });
    expect(loaded.notices).toEqual({ order_number: "Escribe el N.º de pedido.", "lines.2.plate_type": "Elige el tipo." });
    expect(loaded.unplaced).toEqual(["Sin campo.", "General."]);
  });
});

describe("a loaded draft", () => {
  const source = { kind: "declaration" as const, id: 3, exempt_plates: ["KWD91G"] };
  const { draft, notices } = draftFromApi(apiDraft({ notices: [{ field: "lines.0.city", message: "Completa la ciudad." }] }), source);

  it("keeps its notices until the field changes", () => {
    const loaded = draftReducer(initialState(null), { type: "load", draft, notices });
    expect(loaded.notices).toEqual({ "lines.1.city": "Completa la ciudad." });
    expect(draftReducer(loaded, { type: "setCity", id: 1, city: "CALI" }).notices).toEqual({});
  });

  it("sends its declaration until it is unlinked, and is never blank", () => {
    const context = { today: "2026-07-21", stored: null, tariffs: new Map() };
    expect(toOrderBody(draft, context).declaration_id).toBe(3);
    const unlinked = draftReducer(initialState(draft), { type: "unlinkSource" }).draft;
    expect(toOrderBody(unlinked, context).declaration_id).toBeNull();
    expect(isBlankDraft({ ...createDraft(), source })).toBe(false);
  });

  it("asks for a missing plate type, with no format error", () => {
    const line = { ...createLine(1), plate_type: "" as const, plate_number: "CUALQUIERA" };
    const errors = validateDraft({ ...draft, lines: [line] }, { today: "2026-07-21", stored: null });
    expect(errors["lines.1.plate_type"]).toBe("Elige el tipo de placa.");
    expect(errors["lines.1.plate_number"]).toBeUndefined();
  });
});

describe("the point of sale with ?declaration_id=", () => {
  let drafts: unknown[];
  let answer: Response;
  let urls: string[];

  function json(status: number, body: unknown) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }

  beforeEach(() => {
    window.localStorage.clear();
    drafts = [];
    urls = [];
    answer = json(200, apiDraft({ declaration_id: 3, header: { ...NO_HEADER, requested_by: "ANA" } }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const request = input instanceof Request ? input : new Request(String(input));
        const path = new URL(request.url).pathname;
        if (path === "/api/auth/me") {
          return json(200, { user: { id: 1, username: "ana", roles: [] }, permissions: ["orders.capture"] });
        }
        if (path === "/api/order-drafts") {
          drafts.push(await request.json());
          return answer.clone();
        }
        return json(200, { items: [] });
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  function renderScreen(search: string) {
    const onUrlUpdate: OnUrlUpdateFunction = (event) => void urls.push(event.queryString);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SessionProvider>
          <NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate}>
            <OrderNewScreen />
          </NuqsTestingAdapter>
        </SessionProvider>
      </QueryClientProvider>,
    );
  }

  it("loads the declaration, names it in the banner and leaves the URL", async () => {
    renderScreen("?declaration_id=3");
    expect(await screen.findByText(/Datos cargados de la declaración/)).toHaveTextContent(
      "Datos cargados de la declaración #3. Revísalos antes de guardar.",
    );
    expect(drafts).toEqual([{ declaration_id: 3, customer_pedido_id: null }]);
    await waitFor(() => expect(urls.at(-1)).toBe(""));
  });

  it.each(["abc", "0", "-1"])("says it can't find declaration %s, asking nothing", async (id) => {
    renderScreen(`?declaration_id=${id}`);
    expect(
      await screen.findByText("No encontramos esa declaración. Búscala en la lista de declaraciones e intenta de nuevo."),
    ).toBeInTheDocument();
    expect(drafts).toEqual([]);
  });

  it("keeps a stored draft already linked to it, with no request", async () => {
    const draft = createDraft();
    saveDraft(1, { ...draft, source: { kind: "declaration", id: 3, exempt_plates: [] }, header: { ...draft.header, order_number: "77" } });
    renderScreen("?declaration_id=3");
    await waitFor(() => expect(urls.at(-1)).toBe(""));
    expect(screen.getByLabelText(/N.º de pedido/)).toHaveValue("77");
    expect(drafts).toEqual([]);
  });

  it("shows an attended declaration's reason and the order that attended it", async () => {
    answer = json(409, {
      error: {
        code: "declaration_unusable",
        message: "La declaración #3 ya fue atendida por el pedido 6500. Abre ese pedido para revisarla.",
        attended_order: { id: 41, order_number: "6500" },
      },
    });
    renderScreen("?declaration_id=3");
    const banner = await screen.findByRole("alert");
    await waitFor(() => expect(banner).toHaveTextContent("ya fue atendida por el pedido 6500"));
    // Without records.view the number is plain text.
    expect(screen.queryByRole("link", { name: /6500/ })).not.toBeInTheDocument();
  });
});

describe("the point of sale with ?customer_pedido_id=", () => {
  const SOURCE = { kind: "customer_pedido" as const, id: 7, number: "P-0007" };
  const FILLED = apiDraft({
    customer_pedido_id: 7,
    customer_id: 12,
    header: { ...NO_HEADER, requested_by: "MARIA LOPEZ", payment_method: "TRANSFERENCIA", client_order_number: "P-0007" },
    notices: [{ field: "order_number", message: "Escribe el N.º de pedido." }],
  });
  const STORED = {
    id: 12, name: "MARIA LOPEZ", type: "CLIENTE", document_type: "CÉDULA", document_number: "1020304050",
    document_relation: null, phone: "3001112233", email: null, address: null, neighborhood: null, municipality: null,
    parent: null, members: [], billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
  };
  const UNUSABLE = {
    error: {
      code: "customer_pedido_unusable",
      message: "El pedido P-0007 ya fue atendido con el pedido 6500.",
      attended_order: { id: 41, order_number: "6500" },
    },
  };
  let drafts: unknown[];
  let saves: Record<string, unknown>[];
  let draftAnswer: () => Response;
  let saveAnswer: () => Response;
  let urls: string[];

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  beforeEach(() => {
    window.localStorage.clear();
    drafts = [];
    saves = [];
    urls = [];
    draftAnswer = () => json(200, FILLED);
    saveAnswer = () => json(409, UNUSABLE);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const request = input instanceof Request ? input : new Request(String(input));
        const path = new URL(request.url).pathname;
        if (path === "/api/auth/me") {
          return json(200, {
            user: { id: 1, username: "ana", roles: [] },
            permissions: ["orders.capture", "records.view", "customer_pedidos.review"],
          });
        }
        if (path === "/api/order-drafts") {
          drafts.push(await request.json());
          return draftAnswer();
        }
        if (path === "/api/orders" && request.method === "POST") {
          saves.push((await request.json()) as Record<string, unknown>);
          return saveAnswer();
        }
        if (path === "/api/customers/12") return json(200, STORED);
        return json(200, { items: [] });
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  function renderScreen(search: string) {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SessionProvider>
          <NuqsTestingAdapter searchParams={search} hasMemory onUrlUpdate={(event) => void urls.push(event.queryString)}>
            <OrderNewScreen />
          </NuqsTestingAdapter>
          <Toaster />
        </SessionProvider>
      </QueryClientProvider>,
    );
  }

  async function save(number: string) {
    fireEvent.change(await screen.findByLabelText(/N.º de pedido/), { target: { value: number } });
    fireEvent.click(screen.getAllByRole("button", { name: "Guardar pedido" })[0]);
  }

  it("fills the form, names the pedido in the banner and leaves the URL", async () => {
    renderScreen("?customer_pedido_id=7");
    expect(await screen.findByText(/Datos cargados del pedido de cliente/)).toHaveTextContent("P-0007");
    expect(screen.getByRole("link", { name: /P-0007/ })).toHaveAttribute("href", "/customer-pedidos?pedido=7");
    expect(drafts).toEqual([{ declaration_id: null, customer_pedido_id: 7 }]);
    expect(screen.getByDisplayValue("KWD91G")).toBeInTheDocument();
    await waitFor(() => expect(urls.at(-1)).toBe(""));
  });

  it("asks nothing for a malformed id", async () => {
    renderScreen("?customer_pedido_id=abc");
    expect(await screen.findByText(/No encontramos ese pedido de cliente/)).toBeInTheDocument();
    expect(drafts).toEqual([]);
  });

  it("keeps a stored draft already linked to it, with no request", async () => {
    const draft = createDraft();
    saveDraft(1, { ...draft, source: SOURCE, header: { ...draft.header, order_number: "77" } });
    renderScreen("?customer_pedido_id=7");
    await waitFor(() => expect(urls.at(-1)).toBe(""));
    expect(screen.getByLabelText(/N.º de pedido/)).toHaveValue("77");
    expect(drafts).toEqual([]);
  });

  it("says on opening which order attended it", async () => {
    draftAnswer = () => json(409, UNUSABLE);
    renderScreen("?customer_pedido_id=7");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/ya fue atendido con el pedido 6500/));
    expect(screen.getByRole("link", { name: /6500/ })).toHaveAttribute("href", "/orders?order=41");
  });

  it("sends the pedido on save; once refused as attended, says so and the next save goes without it", async () => {
    renderScreen("?customer_pedido_id=7");
    await screen.findByText(/Datos cargados del pedido de cliente/);
    await waitFor(() => expect(screen.getByLabelText(/N.º de documento/)).toHaveValue("1020304050"));
    await save("7001");
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({ customer_pedido_id: 7, declaration_id: null });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/ya fue atendido con el pedido 6500/));
    expect(screen.getByRole("link", { name: /6500/ })).toHaveAttribute("href", "/orders?order=41");
    expect(screen.getByDisplayValue("KWD91G")).toBeInTheDocument();
    await save("7001");
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1]).toMatchObject({ customer_pedido_id: null, declaration_id: null });
  });

  it("says the pedido was attended once the order is saved", async () => {
    saveAnswer = () => json(201, { id: 90, order_number: "7001", order_date: "2026-12-22", customer: "MARIA LOPEZ" });
    renderScreen("?customer_pedido_id=7");
    await screen.findByText(/Datos cargados del pedido de cliente/);
    await waitFor(() => expect(screen.getByLabelText(/N.º de documento/)).toHaveValue("1020304050"));
    await save("7001");
    expect(await screen.findByText(/El pedido de cliente P-0007 quedó atendido\./)).toBeInTheDocument();
  });

  it("doesn't offer Reemplazar for a repeated order number", async () => {
    saveAnswer = () =>
      json(409, {
        error: {
          code: "order_number_exists",
          message: "Ya existe el pedido 7001.",
          orders: [{ id: 41, order_number: "7001", order_date: "2026-12-02", customer: "OTRO" }],
        },
      });
    renderScreen("?customer_pedido_id=7");
    await screen.findByText(/Datos cargados del pedido de cliente/);
    await waitFor(() => expect(screen.getByLabelText(/N.º de documento/)).toHaveValue("1020304050"));
    await save("7001");
    const dialog = await screen.findByRole("alertdialog").catch(() => screen.getByRole("dialog"));
    expect(within(dialog).queryByRole("button", { name: /Reemplazar/ })).not.toBeInTheDocument();
    expect(within(dialog).getAllByRole("button").length).toBeGreaterThan(1);
  });
});
