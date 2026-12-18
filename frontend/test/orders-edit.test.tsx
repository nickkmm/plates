import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { OrdersScreen, type Order } from "@/features/orders";
import { FULL_ORDER, orderPlate, summaryOrder } from "@/features/orders/components/story-fixtures";
import { SessionProvider } from "@/lib/auth";

type Handler = (request: Request) => Response | Promise<Response>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const ALL = ["records.view", "orders.capture", "records.delete", "production.deliver"];

/** A ready order with a saved plate and a reposición batch of 3. */
const READY: Order = {
  ...FULL_ORDER,
  production_status: "ready",
  payment_method: "TRANSFERENCIA",
  plates: [orderPlate(1), orderPlate(2, { plate_number: null, quantity: 3, is_batch_replacement: true })],
  plate_count: 4,
  delivery: null,
  events: [],
};

let puts: unknown[];
let deletes: number;

function mockApi({
  permissions = ALL,
  order = READY,
  put,
  remove,
}: { permissions?: string[]; order?: Order; put?: Handler; remove?: Handler } = {}) {
  puts = [];
  deletes = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const { pathname } = new URL(request.url);
      if (pathname === "/api/auth/me") return json(200, { user: { id: 1, username: "ana", roles: ["admin"] }, permissions });
      if (pathname === "/api/orders") return json(200, { items: [summaryOrder(42, { order_number: "4127" })] });
      if (pathname === "/api/orders/cities") return json(200, { items: ["PALMIRA", "BOGOTA"] });
      if (pathname === "/api/plate-type-prices") {
        return json(200, { items: [{ plate_type: "MOTO PARTICULAR", unit_price: 50000 }] });
      }
      if (pathname === "/api/customers") return json(200, { items: [] });
      if (pathname === "/api/orders/42" && request.method === "PUT") {
        const body = await request.clone().json();
        puts.push(body);
        return put ? put(request) : json(200, { ...order, ...body, plates: order.plates });
      }
      if (pathname === "/api/orders/42" && request.method === "DELETE") {
        deletes += 1;
        return remove ? remove(request) : new Response(null, { status: 204 });
      }
      if (pathname === "/api/orders/42") return json(200, order);
      throw new Error(`unexpected request to ${request.method} ${pathname}`);
    }),
  );
}

async function openPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams="?order=42" hasMemory>
          <OrdersScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
  const dialog = await screen.findByRole("dialog", { name: "Pedido 4127" });
  await within(dialog).findByRole("heading", { name: "Placas" });
  return dialog;
}

async function startEditing() {
  const dialog = await openPanel();
  fireEvent.click(await within(dialog).findByRole("button", { name: "Editar" }));
  const form = await within(dialog).findByRole("form", { name: "Editar el pedido 4127" });
  return { dialog, form };
}

// Radix Select reads pointer capture and scrolls items into view, which jsdom lacks.
async function choose(scope: HTMLElement, label: string | RegExp, option: string) {
  fireEvent.pointerDown(within(scope).getByLabelText(label), { button: 0, ctrlKey: false, pointerType: "mouse" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

function row(form: HTMLElement, number: number) {
  return within(form).getByRole("listitem", { name: new RegExp(`^Placa ${number}`) });
}

function orderNumber(form: HTMLElement) {
  return within(form).getByLabelText(/^N\.º de pedido/);
}

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  // The switch and the checkboxes measure themselves.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the order panel's actions", () => {
  it.each([
    ["records.view only", ["records.view"], READY, []],
    ["orders.capture", ["records.view", "orders.capture"], READY, ["Editar"]],
    ["records.delete", ["records.view", "records.delete"], READY, ["Eliminar pedido"]],
    ["production.deliver on a ready order", ["records.view", "production.deliver"], READY, ["Entregar"]],
    ["production.deliver on a delivered order", ["records.view", "production.deliver"], FULL_ORDER, []],
    ["every permission", ALL, READY, ["Eliminar pedido", "Editar", "Entregar"]],
  ])("with %s shows %j", async (_, permissions, order, actions) => {
    mockApi({ permissions, order });
    const dialog = await openPanel();
    await waitFor(() => {
      for (const name of actions) expect(within(dialog).getByRole("button", { name })).toBeInTheDocument();
    });
    for (const name of ["Editar", "Entregar", "Eliminar pedido"].filter((action) => !actions.includes(action))) {
      expect(within(dialog).queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(within(dialog).queryByRole("link", { name: /Editar/ })).not.toBeInTheDocument();
  });
});

describe("editing an order", () => {
  it("saves the whole order with one PUT, then shows it read-only with a toast", async () => {
    mockApi();
    const { dialog, form } = await startEditing();
    fireEvent.change(orderNumber(form), { target: { value: "4130" } });
    await choose(form, "Forma de pago", "EFECTIVO");
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findByText("Pedido 4130 guardado")).toBeInTheDocument();
    expect(puts).toHaveLength(1);
    expect(puts[0]).toMatchObject({
      order_number: "4130",
      payment_method: "EFECTIVO",
      requested_by: "TRANSITOS SAS",
      is_voided: false,
      lines: [
        { id: 1, plate_number: "ABC123", unit_price: null },
        { id: 2, quantity: 3, unit_price: null },
      ],
    });
    const saved = await screen.findByRole("dialog", { name: "Pedido 4130" });
    expect(within(saved).queryByRole("form")).not.toBeInTheDocument();
    expect(within(saved).getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(within(saved).getByText("EFECTIVO")).toBeInTheDocument();
  });

  it("shows a field error from the API under its field and keeps the edits", async () => {
    const message = "La placa 'ABC123' no tiene el formato de CARRO PARTICULAR.";
    mockApi({
      put: () =>
        json(400, { error: { code: "invalid_fields", message: "Revisa los campos.", fields: { "lines.0.plate_number": message } } }),
    });
    const { dialog, form } = await startEditing();
    fireEvent.change(orderNumber(form), { target: { value: "4130" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));

    const plate = within(row(form, 1)).getByLabelText("Placa");
    await waitFor(() => expect(plate).toHaveAttribute("aria-invalid", "true"));
    expect(within(row(form, 1)).getByText(message)).toBeInTheDocument();
    expect(plate).toHaveFocus();
    expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
    expect(orderNumber(form)).toHaveValue("4130");
  });

  it.each([
    ["a 404", () => json(404, { error: { code: "not_found", message: "No encontramos el pedido." } }), "No encontramos el pedido."],
    ["a 409", () => json(409, { error: { code: "conflict", message: "El pedido cambió." } }), "El pedido cambió."],
    [
      "a network failure",
      () => {
        throw new TypeError("Failed to fetch");
      },
      "No pudimos conectar con el servidor",
    ],
  ])("shows %s in one banner at the top and keeps the edits", async (_, put, message) => {
    mockApi({ put });
    const { dialog, form } = await startEditing();
    fireEvent.change(orderNumber(form), { target: { value: "4130" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(message);
    expect(orderNumber(form)).toHaveValue("4130");
  });

  it("Cancelar drops the edits and goes back to read mode without saving", async () => {
    mockApi();
    const { dialog, form } = await startEditing();
    fireEvent.change(orderNumber(form), { target: { value: "4130" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(within(dialog).queryByRole("form")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(puts).toEqual([]);
  });

  it("asks before removing a saved plate, not a new one", async () => {
    mockApi();
    const { form } = await startEditing();
    fireEvent.click(within(row(form, 1)).getByRole("button", { name: "Quitar placa 1" }));
    const confirm = await screen.findByRole("alertdialog", { name: "¿Quitar la placa ABC123?" });
    expect(confirm).toHaveTextContent("Se eliminará del pedido al guardar los cambios.");
    fireEvent.click(within(confirm).getByRole("button", { name: "Quitar placa" }));
    await waitFor(() => expect(within(form).getAllByRole("listitem")).toHaveLength(1));

    fireEvent.click(within(form).getByRole("button", { name: "Agregar placa" }));
    expect(within(form).getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(within(row(form, 2)).getByRole("button", { name: "Quitar placa 2" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(within(form).getAllByRole("listitem")).toHaveLength(1);
    await waitFor(() => expect(within(form).getByRole("button", { name: "Agregar placa" })).toHaveFocus());
  });

  it("prefills a new plate's Valor from its tariff and keeps it editable; a saved one has no Valor field", async () => {
    mockApi();
    const { form } = await startEditing();
    expect(within(row(form, 1)).queryByLabelText("Valor")).not.toBeInTheDocument();
    expect(row(form, 1)).toHaveTextContent(/Valor\s*\$\s*65\.000/);
    fireEvent.click(within(form).getByRole("button", { name: "Agregar placa" }));
    const added = row(form, 3);
    await choose(added, /^Tipo/, "MOTO PARTICULAR");
    const price = within(added).getByLabelText("Valor");
    await waitFor(() => expect(price).toHaveValue("50.000"));
    fireEvent.change(price, { target: { value: "45.000" } });
    expect(price).toHaveValue("45.000");
  });

  it("splits a saved reposición batch into rows of one", async () => {
    mockApi();
    const { dialog, form } = await startEditing();
    fireEvent.click(within(row(form, 2)).getByRole("button", { name: "Separar en 3 placas" }));
    expect(within(form).getAllByRole("listitem")).toHaveLength(4);
    await waitFor(() => expect(within(row(form, 2)).getByLabelText("Placa")).toHaveFocus());
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect((puts[0] as { lines: unknown[] }).lines).toMatchObject([
      { id: 1 },
      { id: 2, quantity: 1, unit_price: null },
      { id: null, quantity: 1, unit_price: 65000 },
      { id: null, quantity: 1, unit_price: 65000 },
    ]);
  });

  it("asks before closing a form with changes, and closes one without", async () => {
    mockApi();
    const { dialog } = await startEditing();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Pedido 4127" })).not.toBeInTheDocument());
  });

  it("asks before throwing away changes when the panel closes", async () => {
    mockApi();
    const { dialog, form } = await startEditing();
    fireEvent.change(orderNumber(form), { target: { value: "4130" } });
    fireEvent.keyDown(dialog, { key: "Escape" });
    const confirm = await screen.findByRole("alertdialog", { name: "¿Descartar los cambios?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Descartar cambios" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Pedido 4127" })).not.toBeInTheDocument());
    expect(puts).toEqual([]);
  });
});

describe("deleting an order", () => {
  it("confirms with the plate count, sends DELETE, closes the panel and says so", async () => {
    mockApi();
    const dialog = await openPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar pedido" }));
    const confirm = await screen.findByRole("alertdialog", { name: "¿Eliminar el pedido 4127?" });
    expect(confirm).toHaveTextContent("Se eliminará el pedido 4127 con sus 4 placas.");
    fireEvent.click(within(confirm).getByRole("button", { name: "Eliminar pedido" }));
    expect(await screen.findByText("Pedido 4127 eliminado")).toBeInTheDocument();
    expect(deletes).toBe(1);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Pedido 4127" })).not.toBeInTheDocument());
  });

  it("shows a refused delete in the panel and removes nothing", async () => {
    const message = "Este pedido ya se entregó con firma; no se puede eliminar.";
    mockApi({ order: FULL_ORDER, remove: () => json(409, { error: { code: "order_delivered", message } }) });
    const dialog = await openPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar pedido" }));
    const confirm = await screen.findByRole("alertdialog", { name: "¿Eliminar el pedido 4127?" });
    expect(confirm).toHaveTextContent("Se eliminará el pedido 4127 con sus 8 placas.");
    fireEvent.click(within(confirm).getByRole("button", { name: "Eliminar pedido" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(message);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Pedido 4127" })).toBeInTheDocument();
  });
});
