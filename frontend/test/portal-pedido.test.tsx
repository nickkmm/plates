import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PortalShell } from "@/features/portal";
import { PedidoEditor } from "@/features/portal/components/pedido-editor";
import { PedidoImport } from "@/features/portal/components/pedido-import";
import { ReturnedBanners } from "@/features/portal/components/returned-banners";
import { SubmitDialog } from "@/features/portal/components/submit-dialog";
import {
  initialPortalPedidoState,
  type PortalPedidoState,
  PortalPedidoProvider,
  portalPedidoReducer,
  usePortalPedidoDispatch,
  usePortalPedidoState,
} from "@/features/portal/context/portal-pedido-context";
import {
  bodyOf,
  changeField,
  clientErrors,
  draftOf,
  emptyDraft,
  importedMessage,
  importErrorLines,
  MESSAGES,
  type PedidoLine,
  plateCount,
  sendConfirmation,
} from "@/features/portal/schemas";
import { countRange } from "@/features/portal/plate-range";
import { SessionProvider } from "@/lib/auth";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({
  usePathname: () => "/portal",
  useRouter: () => router,
}));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function line(changes: Partial<PedidoLine> = {}): PedidoLine {
  return {
    id: 1,
    added_at: "2026-12-19T15:00:00Z",
    line_type: "placa",
    plate_type: "CARRO PARTICULAR",
    plate_number: "ABC123",
    plate_to: null,
    quantity: 1,
    city: "CALI",
    warnings: [],
    photos: { front: null, back: null },
    ...changes,
  };
}

type Recorded = { method: string; path: string; body: unknown; contentType: string | null };
type Handler = (request: Request, body: unknown) => Response | undefined | Promise<Response | undefined>;

let lines: PedidoLine[];
let requests: Recorded[];
let customer: { id: number; name: string } | null;
let override: Handler | null;

function mockApi() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      const contentType = request.headers.get("Content-Type");
      const body =
        request.method === "GET" || request.method === "DELETE" || !contentType?.includes("json")
          ? null
          : await request.clone().json();
      requests.push({ method: request.method, path, body, contentType });
      const answer = await override?.(request, body);
      if (answer) return answer;
      if (path === "/api/auth/me") {
        return json(200, { user: { id: 7, username: "ana.portal" }, permissions: [], must_change_password: false, customer });
      }
      if (path === "/api/portal/cities") return json(200, { items: ["BOGOTÁ", "CALI", "COLOMBIA", "PALMIRA"] });
      if (path === "/api/portal/pedidos/open") return json(200, { id: 3, lines, updated_at: null });
      if (path === "/api/portal/pedidos") {
        return json(200, {
          items: [
            {
              id: 9, number: "P-0231", payment_method: "EFECTIVO", return_note: "Revisa la ciudad",
              returned_at: "2026-12-18T10:00:00Z", state: "returned", submitted_at: "2026-12-17T10:00:00Z",
            },
          ],
        });
      }
      if (path === "/api/portal/pedidos/open/lines" && request.method === "POST") {
        const added = line({ ...(body as object), id: lines.length + 10, warnings: [] });
        lines = [...lines, added];
        return json(201, added);
      }
      const match = path.match(/^\/api\/portal\/pedidos\/open\/lines\/(\d+)$/);
      if (match && request.method === "PATCH") {
        lines = lines.map((stored) => (stored.id === Number(match[1]) ? { ...stored, ...(body as object) } : stored));
        return json(200, lines.find((stored) => stored.id === Number(match[1])));
      }
      if (match && request.method === "DELETE") {
        lines = lines.filter((stored) => stored.id !== Number(match[1]));
        return new Response(null, { status: 204 });
      }
      if (path === "/api/portal/pedidos/open/submit") {
        const sent = { id: 3, lines, number: "P-0001", payment_method: "TRANSFERENCIA", status: "sent", submitted_at: "x" };
        lines = [];
        return json(201, sent);
      }
      throw new Error(`unexpected request to ${request.method} ${path}`);
    }),
  );
}

function Wrapper({ children, state }: { children: ReactNode; state?: PortalPedidoState }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <SessionProvider>
        <TooltipProvider>
          <PortalPedidoProvider initialState={state}>{children}</PortalPedidoProvider>
        </TooltipProvider>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function withNewLine(changes: Partial<ReturnType<typeof emptyDraft>>): PortalPedidoState {
  return { ...initialPortalPedidoState, newLine: { ...initialPortalPedidoState.newLine, draft: { ...emptyDraft(), ...changes } } };
}

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  lines = [];
  requests = [];
  customer = { id: 12, name: "TRANSPORTES DEL VALLE S.A.S." };
  override = null;
  router.replace.mockReset();
  mockApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("portal pedido rules", () => {
  it("counts plates by quantity and words the confirmation with a real singular", () => {
    expect(plateCount([line(), line({ quantity: 9 })])).toBe(10);
    expect(sendConfirmation(3)).toBe("Vas a enviar 3 placas. Después de enviarlo ya no puedes cambiarlo.");
    expect(sendConfirmation(1)).toBe("Vas a enviar 1 placa. Después de enviarlo ya no puedes cambiarlo.");
    expect(importedMessage(1)).toBe("Agregamos 1 placa");
    expect(importedMessage(4)).toBe("Agregamos 4 placas");
  });

  it("checks required fields and both ends of a range", () => {
    expect(Object.keys(clientErrors(emptyDraft())).sort()).toEqual(["city", "plate_number", "plate_type"]);
    const range = { ...emptyDraft(), line_type: "rango" as const, plate_type: "REMOLQUE", plate_number: "R1", city: "CALI" };
    expect(Object.keys(clientErrors(range))).toEqual(["plate_to"]);
    expect(clientErrors({ ...range, plate_to: "R9" })).toEqual({});
    expect(clientErrors({ ...range, line_type: "placa", quantity: "0" }).quantity).toBeDefined();
  });

  it.each([
    ["CARRO PARTICULAR", "AAA000", "AAA099", 100],
    ["CARRO PÚBLICO", "AAA990", "AAB009", 20],
    ["MOTO CARRO PARTICULAR", "109AIA", "156AIA", 48],
    ["MOTO PARTICULAR", "OVP01I", "OVY99I", 990],
    ["MOTO PARTICULAR", "TKU01I", "TLB99I", 792],
    ["REMOLQUE", "R12345", "R12353", 9],
  ])("counts a %s range from %s to %s as %i", (type, first, last, count) => {
    expect(countRange(type, first, last)).toEqual({ count });
  });

  it("fills a range's quantity from its ends and the plates per car", () => {
    let draft = changeField({ ...emptyDraft(), plate_type: "CARRO PARTICULAR", quantity: "7" }, "line_type", "rango");
    expect(draft.quantity).toBe("");
    draft = changeField(draft, "plate_number", "LZP111");
    draft = changeField(draft, "plate_to", "LZP120");
    expect(draft.quantity).toBe("20");
    draft = changeField(draft, "plates_per_number", "1");
    expect(draft.quantity).toBe("10");
    expect(changeField(draft, "plate_to", "LZP130").quantity).toBe("20");
    expect(changeField({ ...draft, plates_per_number: "2" }, "plate_type", "ORNAMENTAL").quantity).toBe("10");
    expect(changeField(draft, "line_type", "placa").quantity).toBe("1");
  });

  it("explains a range it cannot count under Hasta", () => {
    const range = { ...emptyDraft(), line_type: "rango" as const, plate_type: "CARRO PARTICULAR", city: "CALI" };
    expect(clientErrors({ ...range, plate_number: "AAA099", plate_to: "AAA000" }).plate_to).toMatch(/después de la primera/);
    expect(clientErrors({ ...range, plate_number: "AAA000", plate_to: "AAA999" }).plate_to).toMatch(/máximo por línea es 999/);
    const moto = { ...range, plate_type: "MOTO PARTICULAR", plate_number: "AAA01A", plate_to: "AAA99B" };
    expect(clientErrors(moto).plate_to).toMatch(/mismas letras/);
  });

  it("reads the plates per car of a stored range from its quantity", () => {
    const stored = { line_type: "rango", plate_number: "LZP111", plate_to: "LZP120" };
    expect(draftOf(line({ ...stored, quantity: 10 })).plates_per_number).toBe("1");
    expect(draftOf(line({ ...stored, quantity: 20 })).plates_per_number).toBe("2");
  });

  it("sends every key of a line, with no plate_to for a single plate", () => {
    const draft = { ...emptyDraft(), plate_type: "CARRO PARTICULAR", plate_number: " ABC123 ", plate_to: "X", city: "CALI" };
    expect(bodyOf(draft)).toEqual({
      line_type: "placa", plate_type: "CARRO PARTICULAR", plate_number: "ABC123", plate_to: null, quantity: 1, city: "CALI",
    });
  });

  it("lists the first import errors by 1-based row", () => {
    const fields = { "lines.2.city": "Escribe la ciudad.", "lines.0.plate_number": "Escribe la placa.", file: "x" };
    expect(importErrorLines(fields)).toEqual(["Fila 1: Escribe la placa.", "Fila 3: Escribe la ciudad."]);
  });
});

describe("PortalPedidoProvider", () => {
  it("throws outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => usePortalPedidoState())).toThrow();
    expect(() => renderHook(() => usePortalPedidoDispatch())).toThrow();
  });

  it("keeps the type and city for the next line and clears a field's server error on change", () => {
    let state = portalPedidoReducer(initialPortalPedidoState, { type: "new/change", field: "plate_type", value: "MOTO PARTICULAR" });
    state = portalPedidoReducer(state, { type: "new/change", field: "city", value: "CALI" });
    state = portalPedidoReducer(state, { type: "new/serverErrors", errors: { plate_number: "Repetida" } });
    state = portalPedidoReducer(state, { type: "new/change", field: "plate_number", value: "ABC12D" });
    expect(state.newLine.serverErrors).toEqual({});
    state = portalPedidoReducer(state, { type: "new/added" });
    expect(state.newLine.draft).toMatchObject({ plate_type: "MOTO PARTICULAR", city: "CALI", plate_number: "" });
    state = portalPedidoReducer(state, { type: "edit/start", lineId: 4, draft: emptyDraft() });
    expect(state.editing?.lineId).toBe(4);
    expect(portalPedidoReducer(state, { type: "edit/stop", lineId: 4 }).editing).toBeNull();
  });
});

describe("PedidoEditor", () => {
  it("offers one way to add a plate and nothing to send while the pedido is empty", async () => {
    render(<PedidoEditor />, { wrapper: Wrapper });
    expect(await screen.findByText("Aún no tienes placas en tu pedido.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Agregar/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Enviar a INGSE" })).not.toBeInTheDocument();
  });

  it("shows a failed add inside the form", async () => {
    override = refuse("POST", 429, { code: "too_many_lines", message: "Espera un rato." });
    render(
      <Wrapper state={withNewLine({ plate_type: "CARRO PARTICULAR", city: "CALI", plate_number: "ABC123" })}>
        <PedidoEditor />
      </Wrapper>,
    );
    const form = await screen.findByRole("form", { name: "Agrega las placas" });
    fireEvent.click(within(form).getByRole("button", { name: "Agregar placa" }));
    expect(await within(form).findByText("Espera un rato.")).toBeInTheDocument();
  });

  it("shows a car range's total as text, with no quantity to type, and posts it", async () => {
    render(
      <Wrapper state={withNewLine({ line_type: "rango", plate_type: "CARRO PARTICULAR", city: "CALI", quantity: "" })}>
        <PedidoEditor />
      </Wrapper>,
    );
    const form = await screen.findByRole("form", { name: "Agrega las placas" });
    fireEvent.change(within(form).getByRole("textbox", { name: /^Desde/ }), { target: { value: "lzp111" } });
    fireEvent.change(within(form).getByRole("textbox", { name: /^Hasta/ }), { target: { value: "lzp120" } });
    const total = within(form).getByRole("status", { name: "Total del rango" });
    expect(total).toHaveTextContent("20 placas");
    expect(within(form).queryByRole("textbox", { name: /^Cantidad/ })).not.toBeInTheDocument();
    fireEvent.click(within(form).getByRole("radio", { name: "1 placa" }));
    expect(total).toHaveTextContent("10 placas");
    fireEvent.click(within(form).getByRole("button", { name: "Agregar rango" }));
    await screen.findByText("Guardado");
    const post = requests.find((request) => request.method === "POST" && request.path.endsWith("/open/lines"));
    expect(post?.body).toMatchObject({ plate_number: "LZP111", plate_to: "LZP120", quantity: 10 });
    expect(post?.body).not.toHaveProperty("plates_per_number");
  });

  it("adds a line with every key and says it saved", async () => {
    render(
      <Wrapper state={withNewLine({ plate_type: "CARRO PARTICULAR", city: "CALI" })}>
        <PedidoEditor />
      </Wrapper>,
    );
    const form = await screen.findByRole("form", { name: "Agrega las placas" });
    fireEvent.change(within(form).getByRole("textbox", { name: /^Placa/ }), { target: { value: "abc123" } });
    fireEvent.click(within(form).getByRole("button", { name: "Agregar placa" }));
    await screen.findByText("Guardado");
    const post = requests.find((request) => request.method === "POST" && request.path.endsWith("/open/lines"));
    expect(Object.keys(post?.body as object).sort()).toEqual(["city", "line_type", "plate_number", "plate_to", "plate_type", "quantity"]);
    expect(await screen.findByRole("list", { name: "Placas de tu pedido" })).toBeInTheDocument();
  });

  it("shows API field errors under their fields", async () => {
    override = (request) =>
      request.method === "POST" && new URL(request.url).pathname.endsWith("/open/lines")
        ? json(400, { error: { code: "invalid_fields", message: "Revisa", fields: { city: "Ciudad desconocida." } } })
        : undefined;
    render(
      <Wrapper state={withNewLine({ plate_type: "CARRO PARTICULAR", city: "XX", plate_number: "ABC123" })}>
        <PedidoEditor />
      </Wrapper>,
    );
    const form = await screen.findByRole("form", { name: "Agrega las placas" });
    fireEvent.click(within(form).getByRole("button", { name: "Agregar placa" }));
    expect(await screen.findByText("Ciudad desconocida.")).toBeInTheDocument();
  });

  it("shows a line's warnings", async () => {
    lines = [line({ warnings: ["Ya la enviaste en el P-0231"] })];
    render(<PedidoEditor />, { wrapper: Wrapper });
    expect(await screen.findByText("Ya la enviaste en el P-0231")).toBeInTheDocument();
  });
});

function refuse(method: string, status: number, error: object): Handler {
  return (request) => (request.method === method ? json(status, { error }) : undefined);
}

function editField(field: string, value: string) {
  const input = document.getElementById(`line-1-${field}`) as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

function typeCity(value: string) {
  fireEvent.change(document.getElementById("line-1-city")!, { target: { value } });
}

function patches(): Recorded[] {
  return requests.filter((request) => request.method === "PATCH");
}

const UNKNOWN_CITY = { code: "invalid_fields", message: "Revisa", fields: { city: "Ciudad desconocida." } };
const UNSAVED = /Primero guarda o cancela los cambios de la placa ABC\s?123\./;

describe("editing a stored line", () => {
  async function openLine() {
    lines = [line(), line({ id: 2, plate_number: "DEF456" })];
    render(<PedidoEditor />, { wrapper: Wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "Editar la placa ABC123" }));
  }

  const save = () => fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
  const isClosed = () =>
    waitFor(() => expect(screen.queryByRole("button", { name: "Guardar cambios" })).not.toBeInTheDocument());

  it("saves only with Guardar cambios, then closes and returns the focus to Editar", async () => {
    await openLine();
    editField("city", "BOGOTA");
    editField("quantity", "5");
    expect(patches()).toHaveLength(0);
    save();
    await isClosed();
    expect(patches().map((request) => request.body)).toEqual([expect.objectContaining({ city: "BOGOTA", quantity: 5 })]);
    expect(screen.getByText("Guardado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar la placa ABC123" })).toHaveFocus();
  });

  it("offers the accepted cities while typing", async () => {
    await openLine();
    typeCity("bogo");
    fireEvent.click(await screen.findByRole("option", { name: "BOGOTÁ" }));
    expect(document.getElementById("line-1-city")).toHaveValue("BOGOTÁ");
    save();
    await isClosed();
    expect(patches().map((request) => request.body)).toEqual([expect.objectContaining({ city: "BOGOTÁ" })]);
  });

  it("closes only the city list with Esc, then the form", async () => {
    await openLine();
    typeCity("pal");
    await screen.findByRole("option", { name: "PALMIRA" });
    const city = document.getElementById("line-1-city")!;
    fireEvent.keyDown(city, { key: "Escape" });
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeInTheDocument();
    fireEvent.keyDown(city, { key: "Escape" });
    await isClosed();
  });

  it("drops the changes with Cancelar", async () => {
    await openLine();
    editField("city", "BOGOTA");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await isClosed();
    expect(patches()).toHaveLength(0);
    expect(lines[0].city).toBe("CALI");
    fireEvent.click(screen.getByRole("button", { name: "Editar la placa ABC123" }));
    expect(document.getElementById("line-1-city")).toHaveValue("CALI");
  });

  it("closes without a request when nothing changed", async () => {
    await openLine();
    save();
    await isClosed();
    expect(patches()).toHaveLength(0);
  });

  it("stays open with the message when the change is refused, and saves the correction", async () => {
    override = refuse("PATCH", 400, UNKNOWN_CITY);
    await openLine();
    editField("city", "XX");
    save();
    expect(await screen.findByText("Ciudad desconocida.")).toBeInTheDocument();
    expect(document.getElementById("line-1-city")).toHaveFocus();
    override = null;
    editField("city", "BOGOTA");
    expect(screen.queryByText("Ciudad desconocida.")).not.toBeInTheDocument();
    save();
    await isClosed();
    expect(lines[0].city).toBe("BOGOTA");
  });

  it("shows any other failure inside the edit form and keeps what was typed", async () => {
    override = refuse("PATCH", 500, { code: "server_error", message: "Algo falló." });
    await openLine();
    editField("city", "BOGOTA");
    save();
    const form = screen.getByRole("form", { name: "Editar la placa ABC123" });
    expect(await within(form).findByText("Algo falló.")).toBeInTheDocument();
    expect(document.getElementById("line-1-city")).toHaveValue("BOGOTA");
  });

  it("shows why it cannot save and focuses the first bad field", async () => {
    await openLine();
    editField("quantity", "1000");
    save();
    expect(screen.getByText(MESSAGES.quantity)).toBeInTheDocument();
    expect(document.getElementById("line-1-quantity")).toHaveFocus();
    expect(patches()).toHaveLength(0);
  });

  it.each(["Enviar a INGSE", "Editar la placa DEF456"])("asks to save or cancel before %s", async (action) => {
    await openLine();
    editField("city", "BOGOTA");
    fireEvent.click(screen.getByRole("button", { name: action }));
    expect(await screen.findByText(UNSAVED)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toHaveFocus();
    expect(document.getElementById("line-1-city")).toHaveValue("BOGOTA");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lets an unchanged open line go when sending or opening another", async () => {
    await openLine();
    fireEvent.click(screen.getByRole("button", { name: "Editar la placa DEF456" }));
    expect(document.getElementById("line-2-city")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enviar a INGSE" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("closes only the open Tipo de placa list on Escape, then cancels the edit", async () => {
    await openLine();
    editField("quantity", "8");
    fireEvent.keyDown(document.getElementById("line-1-plate_type") as HTMLElement, { key: "ArrowDown" });
    fireEvent.keyDown(await screen.findByRole("listbox"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(document.getElementById("line-1-quantity")).toHaveValue("8");
    fireEvent.keyDown(document.getElementById("line-1-quantity") as HTMLElement, { key: "Escape" });
    await isClosed();
    expect(patches()).toHaveLength(0);
  });

  it("names Editar and Eliminar in a tooltip on keyboard focus", async () => {
    lines = [line()];
    render(<PedidoEditor />, { wrapper: Wrapper });
    for (const action of ["Editar", "Eliminar"]) {
      const button = await screen.findByRole("button", { name: `${action} la placa ABC123` });
      expect(button).not.toHaveAttribute("title");
      fireEvent.focus(button);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(action);
      fireEvent.blur(button);
    }
  });

  it("deletes a line, and Deshacer adds it again or says why it could not", async () => {
    lines = [line()];
    render(<PedidoEditor />, { wrapper: Wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar la placa ABC123" }));
    const undo = await screen.findByRole("button", { name: "Deshacer" });
    override = refuse("POST", 429, { code: "too_many_lines", message: "Espera un rato." });
    fireEvent.click(undo);
    expect(await screen.findByText(/No pudimos recuperar la placa .*Espera un rato\./)).toBeInTheDocument();
  });
});

describe("NewLineForm", () => {
  it("does not ask for a plate when the empty field is left, so the layout holds still under a click", async () => {
    render(<PedidoEditor />, { wrapper: Wrapper });
    await screen.findByRole("form", { name: "Agrega las placas" });
    fireEvent.blur(document.getElementById("new-line-plate_number") as HTMLElement);
    expect(screen.queryByText(MESSAGES.plate)).not.toBeInTheDocument();
  });

  it("focuses the first field with an error", async () => {
    render(
      <Wrapper state={withNewLine({ plate_type: "CARRO PARTICULAR" })}>
        <PedidoEditor />
      </Wrapper>,
    );
    const form = await screen.findByRole("form", { name: "Agrega las placas" });
    fireEvent.click(within(form).getByRole("button", { name: "Agregar placa" }));
    expect(document.getElementById("new-line-plate_number")).toHaveFocus();
  });
});

describe("SubmitDialog", () => {
  it("announces a missing payment method and focuses the first option", () => {
    render(
      <Wrapper>
        <SubmitDialog open onOpenChange={() => {}} count={3} />
      </Wrapper>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
    expect(requests.some((request) => request.path.endsWith("/submit"))).toBe(false);
    expect(screen.getByRole("alert")).toHaveTextContent("Elige la forma de pago.");
    expect(screen.getAllByRole("radio")[0]).toHaveFocus();
    expect(screen.getAllByRole("radio")[0]).not.toBeChecked();
    expect(screen.getByRole("radiogroup", { name: "Forma de pago" })).toHaveAccessibleDescription("Elige la forma de pago.");
  });

  it("confirms the count, sends the payment method and keeps the dialog open on an error", async () => {
    override = (request) =>
      new URL(request.url).pathname.endsWith("/submit")
        ? json(409, { error: { code: "empty_pedido", message: "Tu pedido no tiene placas." } })
        : undefined;
    render(
      <Wrapper>
        <SubmitDialog open onOpenChange={() => {}} count={3} />
      </Wrapper>,
    );
    fireEvent.click(screen.getByRole("radio", { name: "TRANSFERENCIA" }));
    expect(screen.getByText("Vas a enviar 3 placas. Después de enviarlo ya no puedes cambiarlo.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Tu pedido no tiene placas.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(requests.find((request) => request.path.endsWith("/submit"))?.body).toEqual({ payment_method: "TRANSFERENCIA" });
  });
});

describe("closing the send dialog while it sends", () => {
  it.each([
    [201, { id: 3, lines: [], number: "P-0009", payment_method: "EFECTIVO", status: "sent", submitted_at: "x" }, "Enviamos tu pedido P-0009"],
    [500, { error: { code: "server_error", message: "Algo falló. Intenta de nuevo." } }, "Algo falló. Intenta de nuevo."],
  ])("waits for the answer (%i) and shows it", async (status, body, message) => {
    let answer: (response: Response) => void = () => {};
    const held = new Promise<Response>((resolve) => {
      answer = resolve;
    });
    lines = [line()];
    override = (request) => (request.url.endsWith("/submit") ? held : undefined);
    render(<PedidoEditor />, { wrapper: Wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "Enviar a INGSE" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Cerrar" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("radio", { name: "EFECTIVO" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Enviar pedido" }));
    await waitFor(() => expect(requests.some((request) => request.path.endsWith("/submit"))).toBe(true));
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cerrar" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    answer(json(status, body));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});

describe("ReturnedBanners", () => {
  it("shows one line per returned pedido", async () => {
    render(<ReturnedBanners />, { wrapper: Wrapper });
    expect(await screen.findByText("El pedido P-0231 fue devuelto para corregir.")).toBeInTheDocument();
    expect(requests.find((request) => request.path === "/api/portal/pedidos")).toBeDefined();
  });
});

describe("PedidoImport", () => {
  function upload() {
    const input = document.querySelector<HTMLInputElement>("input[type=file]");
    const file = new File(["x"], "pedido.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    fireEvent.change(input as HTMLInputElement, { target: { files: [file] } });
  }

  it("posts the file as multipart and toasts the plates added", async () => {
    override = (request) =>
      new URL(request.url).pathname.endsWith("/import") ? json(200, { id: 3, lines: [line(), line({ id: 2, line_type: "rango", quantity: 20 })], updated_at: null }) : undefined;
    render(<PedidoImport storedPlates={0} />, { wrapper: Wrapper });
    upload();
    expect(await screen.findByText("Agregamos 21 placas")).toBeInTheDocument();
    expect(requests.find((request) => request.path.endsWith("/import"))?.contentType).toContain("multipart/form-data");
  });

  it("shows invalid_file in the zone", async () => {
    override = (request) =>
      new URL(request.url).pathname.endsWith("/import")
        ? json(400, { error: { code: "invalid_file", message: "No pudimos leer el archivo." } })
        : undefined;
    render(<PedidoImport storedPlates={0} />, { wrapper: Wrapper });
    upload();
    expect(await screen.findByText(/No pudimos leer el archivo\./)).toBeInTheDocument();
  });
});

describe("PortalShell", () => {
  it("shows Mi pedido, the customer's name and the theme toggle, with no staff sidebar", async () => {
    render(
      <Wrapper>
        <PortalShell>
          <p>contenido</p>
        </PortalShell>
      </Wrapper>,
    );
    expect(await screen.findByText("contenido")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mi pedido" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: /TRANSPORTES DEL VALLE/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /tema/i })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: /principal/i })).not.toBeInTheDocument();
  });

  it("keeps a staff user out behind the skeleton and sends them home", async () => {
    customer = null;
    render(
      <Wrapper>
        <PortalShell>
          <p>contenido</p>
        </PortalShell>
      </Wrapper>,
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(screen.queryByText("contenido")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Mi pedido" })).not.toBeInTheDocument();
  });
});
