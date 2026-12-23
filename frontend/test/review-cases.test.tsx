import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import {
  type CaseCustomer,
  type CaseOrder,
  caseProblem,
  casesText,
  DuplicatesScreen,
  mergeDescription,
  nextCaseKey,
  type ReviewCase,
  toChanges,
} from "@/features/duplicates";
import { SessionProvider } from "@/lib/auth";

function order(id: number, extra: Partial<CaseOrder> = {}): CaseOrder {
  return {
    id, order_number: "4000", order_date: "2026-01-10", customer: `CLIENTE ${id}`,
    plates: [{ id: id * 10, plate_type: "CARRO PARTICULAR", plate_number: "ABC123", plate_to: null, quantity: 1, city: "PALMX", is_voided: false }],
    ...extra,
  };
}

function customer(id: number, extra: Partial<CaseCustomer> = {}): CaseCustomer {
  return {
    id, name: `PERSONA ${id}`, type: "CLIENTE", document_type: "CÉDULA", document_number: "1000000001", phone: null, email: null,
    municipality: null, company: null, order_count: id, last_order_date: "2026-01-10", ...extra,
  };
}

function reviewCase(extra: Partial<ReviewCase> & Pick<ReviewCase, "key" | "kind" | "value">): ReviewCase {
  return { fingerprint: `print-${extra.key}`, hint: null, is_postponed: false, plate_id: null, orders: [], customers: [], ...extra };
}

const INVALID = reviewCase({ key: "invalid_order_number:1", kind: "invalid_order_number", value: "//", hint: "Parece el 4001.", orders: [order(1, { order_number: "//" })] });
const REPEATED = reviewCase({ key: "repeated_order_number:4000", kind: "repeated_order_number", value: "4000", orders: [order(2), order(3)] });
const CITY = reviewCase({ key: "unknown_city:40", kind: "unknown_city", value: "PALMX", plate_id: 40, orders: [order(4)] });
const QUANTITY = reviewCase({ key: "plate_quantity:50", kind: "plate_quantity", value: "1", plate_id: 50, orders: [order(5)] });
const DOCUMENT = reviewCase({
  key: "shared_document:1", kind: "shared_document", value: "1000000001",
  customers: [customer(1, { phone: "3000000001" }), customer(2, { phone: "3000000002" })],
});
const PHONE = reviewCase({ key: "invalid_phone:3", kind: "invalid_phone", value: "30012", customers: [customer(3, { phone: "30012" })] });

describe("the texts", () => {
  it("counts with real plurals", () => {
    expect([casesText(1), casesText(2)]).toEqual(["1 caso por revisar", "2 casos por revisar"]);
  });

  it("says what is wrong in each kind", () => {
    expect([INVALID, REPEATED, CITY, QUANTITY, DOCUMENT, PHONE].map(caseProblem)).toEqual([
      "El pedido quedó con el número «//», que no es válido.",
      "2 pedidos tienen el número 4000.",
      "La placa dice «PALMX» y esa ciudad no está en la lista.",
      "La placa tiene cantidad 1 y puede estar mal.",
      "2 clientes tienen el documento 1000000001.",
      "El teléfono «30012» no tiene 10 números.",
    ]);
  });

  it("names what a merge loses, only when the kept customer has another value", () => {
    const [first, second] = DOCUMENT.customers;
    expect(mergeDescription(first, second)).toBe(
      "1 pedido de PERSONA 1 pasa a PERSONA 2. PERSONA 1 se elimina, y su nombre seguirá llevando a PERSONA 2. Se pierde de PERSONA 1: teléfono 3000000001. No se puede deshacer.",
    );
    expect(mergeDescription(first, { ...second, phone: null })).not.toContain("Se pierde");
    expect(mergeDescription({ ...first, order_count: 0 }, second)).not.toContain("0 pedidos");
  });
});

describe("toChanges", () => {
  it("requires an order number and a city, and clears an empty phone or document", () => {
    expect(toChanges(["order_number"], { order_number: " " })).toEqual({ errors: { order_number: "Escribe el número del pedido." } });
    expect(toChanges(["city"], {})).toEqual({ errors: { city: "Elige la ciudad de la lista." } });
    expect(toChanges(["phone"], { phone: "" })).toEqual({ changes: { phone: null } });
    expect(toChanges(["document_number"], { document_number: "" })).toEqual({ changes: { document_number: null } });
  });

  it("sends the quantity as a number and leaves an empty city out", () => {
    expect(toChanges(["quantity", "city"], { quantity: " 2 ", city: "" })).toEqual({ changes: { quantity: 2 } });
    expect(toChanges(["quantity", "city"], { quantity: "2", city: "CALI" })).toEqual({ changes: { quantity: 2, city: "CALI" } });
  });

  it.each(["", "0", "1.5", "100001", "dos"])("refuses the quantity %s", (quantity) => {
    expect(toChanges(["quantity"], { quantity })).toEqual({ errors: { quantity: "Escribe un número entero de 1 a 100.000." } });
  });
});

it("nextCaseKey is the one after, else the first left, else null", () => {
  expect(nextCaseKey(["a", "b", "c"], "a", ["b", "c"])).toBe("b");
  expect(nextCaseKey(["a", "b", "c"], "c", ["a", "b"])).toBe("a");
  expect(nextCaseKey(["a"], "a", ["a"])).toBeNull();
});

const ALL = ["duplicates.review", "customers.manage", "records.delete"];
let cases: ReviewCase[];
let writes: { method: string; path: string; body: unknown }[];
let answer: ((path: string) => Response | undefined) | undefined;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderScreen(search = "", permissions = ALL) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const { pathname } = new URL(request.url);
      if (pathname === "/api/auth/me") return json(200, { user: { id: 1, username: "ana" }, permissions });
      if (request.method === "GET") {
        const lists: Record<string, unknown[]> = { "/api/review-cases": cases, "/api/review-cases/cities": ["CALI", "PALMIRA"], "/api/plates": [] };
        return json(200, { items: lists[pathname] ?? [] });
      }
      const text = await request.clone().text();
      writes.push({ method: request.method, path: pathname, body: text ? JSON.parse(text) : null });
      return answer?.(pathname) ?? new Response(null, { status: 204 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory>
          <DuplicatesScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

const row = (key: string) => document.querySelector<HTMLElement>(`[data-case-key="${key}"]`);
const button = (name: string) => screen.findByRole("button", { name });
const leave = (key: string) => () => {
  cases = cases.filter((item) => item.key !== key);
  return undefined;
};

beforeEach(() => {
  cases = [INVALID, REPEATED, CITY];
  writes = [];
  answer = undefined;
  Element.prototype.scrollIntoView ??= () => {};
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the cases on the screen", () => {
  it("lists them with their label and opens one with its hint", async () => {
    renderScreen();
    expect(await screen.findByText("3 casos por revisar")).toBeInTheDocument();
    expect(within(row(REPEATED.key)!).getByText("N.º de pedido repetido")).toBeInTheDocument();
    fireEvent.click(row(INVALID.key)!);
    expect(await screen.findByText("Parece el 4001.")).toBeInTheDocument();
  });

  it("filters by the type in the URL", async () => {
    renderScreen("?type=unknown_city");
    expect(await screen.findByText("1 caso por revisar")).toBeInTheDocument();
    expect(row(INVALID.key)).toBeNull();
  });

  it("accepts a case, opens the next one and Deshacer brings it back", async () => {
    answer = leave(INVALID.key);
    renderScreen(`?case=${INVALID.key}`);
    fireEvent.click(await button("Está bien así"));
    await waitFor(() => expect(row(REPEATED.key)).toHaveFocus());
    expect(writes).toEqual([
      { method: "PUT", path: "/api/review-cases/decision", body: { key: INVALID.key, fingerprint: INVALID.fingerprint, decision: "accepted" } },
    ]);
    answer = () => {
      cases = [INVALID, ...cases];
      return undefined;
    };
    fireEvent.click(await button("Deshacer"));
    await waitFor(() => expect(row(INVALID.key)).toHaveAttribute("aria-current", "true"));
    expect(writes.at(-1)?.body).toMatchObject({ decision: null });
  });

  it("moves on after leaving a case for later, though it stays in the list", async () => {
    answer = () => {
      cases = [REPEATED, CITY, { ...INVALID, is_postponed: true }];
      return undefined;
    };
    renderScreen(`?case=${INVALID.key}`);
    fireEvent.click(await button("Dejar para después"));
    await waitFor(() => expect(row(REPEATED.key)).toHaveFocus());
    expect(within(row(INVALID.key)!).getByText("Para después")).toBeInTheDocument();
  });

  it("corrects one order of a repeated number", async () => {
    answer = leave(REPEATED.key);
    renderScreen(`?case=${REPEATED.key}`);
    const second = await screen.findByRole("region", { name: "Pedido 4000 de CLIENTE 3" });
    fireEvent.click(within(second).getByRole("button", { name: "Corregir número" }));
    fireEvent.change(screen.getByLabelText("N.º de pedido correcto"), { target: { value: "4001" } });
    fireEvent.click(await button("Guardar corrección"));
    await waitFor(() => expect(row(CITY.key)).toHaveFocus());
    expect(writes[0].body).toEqual({ key: REPEATED.key, fingerprint: REPEATED.fingerprint, target_id: 3, order_number: "4001" });
  });

  it("keeps the typed value with the API's field error, which leaves on typing", async () => {
    answer = () => json(400, { error: { code: "invalid_fields", message: "Revisa los campos.", fields: { order_number: "El N.º 4001 ya es de otro pedido." } } });
    renderScreen(`?case=${INVALID.key}`);
    fireEvent.click(await button("Corregir número"));
    const input = screen.getByLabelText("N.º de pedido correcto");
    fireEvent.change(input, { target: { value: "4001" } });
    fireEvent.click(await button("Guardar corrección"));
    expect(await screen.findByText("El N.º 4001 ya es de otro pedido.")).toBeInTheDocument();
    expect(input).toHaveValue("4001");
    fireEvent.change(input, { target: { value: "4002" } });
    expect(screen.queryByText("El N.º 4001 ya es de otro pedido.")).toBeNull();
  });

  it("asks before deleting an order and shows why it was refused", async () => {
    answer = () => json(409, { error: { code: "order_delivered", message: "Este pedido se entregó con firma." } });
    renderScreen(`?case=${INVALID.key}`);
    fireEvent.click(await button("Eliminar pedido"));
    const dialog = await screen.findByRole("alertdialog", { name: "¿Eliminar el pedido //?" });
    expect(writes).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar pedido" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Este pedido se entregó con firma.");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(writes).toEqual([{ method: "DELETE", path: "/api/orders/1", body: null }]);
  });

  it("merges one customer into the other after confirming", async () => {
    cases = [DOCUMENT];
    answer = leave(DOCUMENT.key);
    renderScreen(`?case=${DOCUMENT.key}`);
    fireEvent.click(await button("Unir a PERSONA 2"));
    fireEvent.click(await button("Unir clientes"));
    expect(await screen.findByText("No hay nada por revisar")).toBeInTheDocument();
    expect(writes).toEqual([{ method: "POST", path: "/api/customers/2/merge", body: { merged_customer_id: 1 } }]);
  });

  it("hides what the permissions don't allow", async () => {
    cases = [DOCUMENT, INVALID];
    renderScreen(`?case=${DOCUMENT.key}`, ["duplicates.review"]);
    expect(await screen.findByText("Para corregirlo necesitas el permiso Gestionar clientes.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Unir a|Corregir/ })).toBeNull();
    fireEvent.click(row(INVALID.key)!);
    expect(await button("Corregir número")).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Eliminar pedido" })).toBeNull();
  });

  it("moves on when the case is already gone", async () => {
    answer = () => {
      cases = [REPEATED, CITY];
      return json(404, { error: { code: "not_found", message: "Ya no está." } });
    };
    renderScreen(`?case=${INVALID.key}`);
    fireEvent.click(await button("Está bien así"));
    expect(await screen.findByText("Este caso ya no existe. Actualizamos la lista.")).toBeInTheDocument();
    await waitFor(() => expect(row(REPEATED.key)).toHaveAttribute("aria-current", "true"));
  });
});
