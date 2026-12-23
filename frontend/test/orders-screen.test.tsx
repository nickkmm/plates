import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OrderNewScreen } from "@/features/orders";
import { createDraft } from "@/features/orders/draft-schema";
import { saveDraft } from "@/features/orders/draft-storage";
import { SessionProvider } from "@/lib/auth";

const MARIA = {
  id: 12, name: "MARIA LOPEZ", type: "EMPRESA", document_type: "NIT", document_number: "900",
  document_relation: null, phone: null, email: null, address: null, neighborhood: null, municipality: null,
  parent: null, members: [], billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
};

// The paths that answer a 500.
let failing: Set<string>;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function answer(path: string): Response {
  if (failing.has(path)) return json(500, { error: { code: "internal", message: "Algo salió mal." } });
  if (path === "/api/auth/me") {
    return json(200, { user: { id: 1, username: "ana", roles: [] }, permissions: ["orders.capture"] });
  }
  if (path === "/api/customers/12") return json(200, MARIA);
  if (path === "/api/plate-type-prices") {
    return json(200, { items: [{ plate_type: "MOTO PARTICULAR", unit_price: 35000, updated_at: null }] });
  }
  return json(200, { items: [] });
}

beforeEach(() => {
  failing = new Set();
  window.localStorage.clear();
  Element.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) =>
      answer(new URL(input instanceof Request ? input.url : String(input)).pathname),
    ),
  );
});

afterEach(() => vi.unstubAllGlobals());

async function renderScreen(search = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory>
          <OrderNewScreen />
        </NuqsTestingAdapter>
      </SessionProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Nuevo pedido" });
}

it("says a customer search failed and doesn't offer to create one", async () => {
  failing.add("/api/customers");
  await renderScreen();
  fireEvent.click(screen.getByRole("combobox", { name: "Cliente" }));
  fireEvent.change(screen.getByPlaceholderText("Nombre o documento"), { target: { value: "Luis" } });

  expect(await screen.findByText("No pudimos buscar clientes. Revisa tu conexión e inténtalo de nuevo.")).toBeInTheDocument();
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
});

it("doesn't save until the chosen customer loads, and lets it be retried", async () => {
  failing.add("/api/customers/12");
  const draft = createDraft();
  saveDraft(1, { ...draft, customer: { kind: "existing", id: 12, name: "MARIA LOPEZ", fields: draft.customer.fields } });
  await renderScreen();
  const failed = () => screen.findByText(/No pudimos cargar los datos del cliente/, undefined, { timeout: 8000 });
  await failed();
  fireEvent.click(screen.getAllByRole("button", { name: "Guardar pedido" })[0]);
  await waitFor(() => expect(document.getElementById("order-customer-load-error")).toHaveFocus(), { timeout: 8000 });
  expect(document.activeElement).toContainElement(await failed());

  failing.clear();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByLabelText(/N.º de documento/)).toHaveValue("900");
  expect(screen.getByLabelText(/N.º de documento/)).toHaveAttribute("readonly");
}, 20_000);

it("says the prices failed, and fills them in after a retry", async () => {
  failing.add("/api/plate-type-prices");
  await renderScreen();
  expect(
    await screen.findByText("No pudimos cargar las tarifas. Escribe el valor o reintenta.", undefined, { timeout: 8000 }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Valor")).toHaveValue("");

  failing.clear();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  await waitFor(() => expect(screen.getByLabelText("Valor")).toHaveValue("35.000"));
}, 20_000);
