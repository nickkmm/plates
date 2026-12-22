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

  it("saves an edited line on blur with no save button, and shows warnings", async () => {
    lines = [line({ warnings: ["Ya la enviaste en el P-0231"] })];
    render(<PedidoEditor />, { wrapper: Wrapper });
    expect(await screen.findByText("Ya la enviaste en el P-0231")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar la placa ABC123" }));
    const editCity = document.getElementById("line-1-city") as HTMLInputElement;
    fireEvent.change(editCity, { target: { value: "BOGOTA" } });
    fireEvent.blur(editCity);
    await waitFor(() => expect(requests.some((request) => request.method === "PATCH")).toBe(true));
    expect(requests.find((request) => request.method === "PATCH")?.body).toMatchObject({ city: "BOGOTA" });
    expect(screen.queryByRole("button", { name: /Guardar/ })).not.toBeInTheDocument();
  });
});

function refuse(method: string, status: number, error: object): Handler {
  return (request) => (request.method === method ? json(status, { error }) : undefined);
}

const MOTO_FORMAT = "La placa no tiene el formato de MOTO PARTICULAR.";

function editField(field: string, value: string) {
  const input = document.getElementById(`line-1-${field}`) as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

describe("editing a stored line", () => {
  async function openLine() {
    lines = [line()];
    render(<PedidoEditor />, { wrapper: Wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "Editar la placa ABC123" }));
  }

  it("sends a change made while the previous save is running", async () => {
    await openLine();
    editField("city", "BOGOTA");
    editField("quantity", "5");
    await screen.findByText("Guardado");
    const patches = requests.filter((request) => request.method === "PATCH");
    expect(patches.at(-1)?.body).toMatchObject({ city: "BOGOTA", quantity: 5 });
  });

  it("closes once the change is saved and says so", async () => {
    await openLine();
    editField("city", "BOGOTA");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar edición" }));
    expect(await screen.findByText("Guardado")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Cerrar edición" })).not.toBeInTheDocument());
  });

  it("stays open with the message when the change is refused", async () => {
    override = refuse("PATCH", 400, { code: "invalid_fields", message: "Revisa", fields: { city: "Ciudad desconocida." } });
    await openLine();
    editField("city", "XX");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar edición" }));
    expect(await screen.findByText("Ciudad desconocida.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar edición" })).toBeInTheDocument();
    expect(screen.queryByText("Guardando…")).not.toBeInTheDocument();
  });

  it("stays open after Escape when the running save is refused", async () => {
    override = refuse("PATCH", 400, { code: "invalid_fields", message: "Revisa", fields: { city: "Ciudad desconocida." } });
    await openLine();
    editField("city", "XX");
    fireEvent.keyDown(document.getElementById("line-1-city") as HTMLElement, { key: "Escape" });
    expect(await screen.findByText("Ciudad desconocida.")).toBeInTheDocument();
    fireEvent.keyDown(document.getElementById("line-1-city") as HTMLElement, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Cerrar edición" })).not.toBeInTheDocument());
  });

  it("toasts a refusal that arrives after another line was opened", async () => {
    override = refuse("PATCH", 400, { code: "invalid_fields", message: "Revisa", fields: { city: "Ciudad desconocida." } });
    lines = [line(), line({ id: 2, plate_number: "DEF456" })];
    render(<PedidoEditor />, { wrapper: Wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "Editar la placa ABC123" }));
    editField("city", "XX");
    fireEvent.click(screen.getByRole("button", { name: "Editar la placa DEF456" }));
    expect(await screen.findByText(/No guardamos el cambio de la placa .*Ciudad desconocida\./)).toBeInTheDocument();
  });

  it("does not offer to send while the open line has a change it cannot save", async () => {
    await openLine();
    editField("quantity", "1000");
    fireEvent.click(screen.getByRole("button", { name: "Enviar a INGSE" }));
    await waitFor(() => expect(document.getElementById("line-1-quantity")).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(requests.some((request) => request.method === "PATCH")).toBe(false);
  });

  it("does not offer to send when the open line's save is refused", async () => {
    override = refuse("PATCH", 400, { code: "invalid_fields", message: "Revisa", fields: { city: "Ciudad desconocida." } });
    await openLine();
    editField("city", "XX");
    fireEvent.click(screen.getByRole("button", { name: "Enviar a INGSE" }));
    await waitFor(() => expect(document.getElementById("line-1-city")).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("saves the open line before offering to send", async () => {
    await openLine();
    fireEvent.change(document.getElementById("line-1-quantity") as HTMLElement, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar a INGSE" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(requests.find((request) => request.method === "PATCH")?.body).toMatchObject({ quantity: 5 });
    expect(screen.getByText("5 placas")).toBeInTheDocument();
  });

  function refuseMotoFormat(): Handler {
    return (request, body) =>
      request.method === "PATCH" && (body as { plate_type: string }).plate_type === "MOTO PARTICULAR"
        ? json(400, { error: { code: "invalid_fields", message: "Revisa", fields: { plate_number: MOTO_FORMAT } } })
        : undefined;
  }

  async function chooseType(name: string) {
    const trigger = document.getElementById("line-1-plate_type") as HTMLElement;
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name }));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    fireEvent.blur(trigger);
  }

  it("clears a server error once the line is saved through another field", async () => {
    override = refuseMotoFormat();
    await openLine();
    await chooseType("MOTO PARTICULAR");
    expect(await screen.findByText(MOTO_FORMAT)).toBeInTheDocument();
    await chooseType("CARRO PÚBLICO");
    expect(await screen.findByText("Guardado")).toBeInTheDocument();
    expect(screen.queryByText(MOTO_FORMAT)).not.toBeInTheDocument();
  });

  it("clears a server error once the values are the stored ones again", async () => {
    override = refuseMotoFormat();
    await openLine();
    await chooseType("MOTO PARTICULAR");
    expect(await screen.findByText(MOTO_FORMAT)).toBeInTheDocument();
    await chooseType("CARRO PARTICULAR");
    expect(screen.queryByText(MOTO_FORMAT)).not.toBeInTheDocument();
    expect(requests.filter((request) => request.method === "PATCH")).toHaveLength(1);
  });

  it("clears the failure banner once the values are the stored ones again", async () => {
    override = refuse("PATCH", 500, { code: "server_error", message: "Algo falló." });
    await openLine();
    editField("city", "BOGOTA");
    expect(await screen.findByText("Algo falló.")).toBeInTheDocument();
    editField("city", "CALI");
    await waitFor(() => expect(screen.queryByText("Algo falló.")).not.toBeInTheDocument());
  });

  function holdFirstPatch(first: Response, later: () => Response | undefined = () => undefined) {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let patches = 0;
    override = async (request) => {
      if (request.method !== "PATCH") return undefined;
      patches += 1;
      if (patches > 1) return later();
      await held;
      return first;
    };
    return () => release();
  }

  function refusedPlate(message: string): Response {
    return json(400, { error: { code: "invalid_fields", message: "Revisa", fields: { plate_number: message } } });
  }

  it("sends a correction typed while the previous value is being refused", async () => {
    const release = holdFirstPatch(refusedPlate("ABC12 no es una placa."));
    await openLine();
    editField("plate_number", "ABC12");
    editField("plate_number", "DEF456");
    release();
    expect(await screen.findByText("Guardado")).toBeInTheDocument();
    const patches = requests.filter((request) => request.method === "PATCH");
    expect(patches.map((request) => (request.body as { plate_number: string }).plate_number)).toEqual(["ABC12", "DEF456"]);
    expect(screen.queryByText("ABC12 no es una placa.")).not.toBeInTheDocument();
    expect(lines[0].plate_number).toBe("DEF456");
  });

  it("shows only the last refusal when the correction is refused too", async () => {
    const release = holdFirstPatch(refusedPlate("ABC12 no es una placa."), () => refusedPlate("DEF45 no es una placa."));
    await openLine();
    editField("plate_number", "ABC12");
    editField("plate_number", "DEF45");
    release();
    expect(await screen.findByText("DEF45 no es una placa.")).toBeInTheDocument();
    expect(screen.queryByText("ABC12 no es una placa.")).not.toBeInTheDocument();
    expect(screen.queryByText("Guardando…")).not.toBeInTheDocument();
  });

  it("closes only the open Tipo de placa list on Escape", async () => {
    await openLine();
    fireEvent.change(document.getElementById("line-1-quantity") as HTMLElement, { target: { value: "1000" } });
    fireEvent.keyDown(document.getElementById("line-1-plate_type") as HTMLElement, { key: "ArrowDown" });
    fireEvent.keyDown(await screen.findByRole("listbox"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(document.getElementById("line-1-quantity")).toHaveValue("1000");
    fireEvent.keyDown(document.getElementById("line-1-quantity") as HTMLElement, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Cerrar edición" })).not.toBeInTheDocument());
  });

  it("shows why at once when Enter cannot save, and focuses the first bad field", async () => {
    await openLine();
    fireEvent.change(document.getElementById("line-1-quantity") as HTMLElement, { target: { value: "1000" } });
    const city = document.getElementById("line-1-city") as HTMLInputElement;
    city.focus();
    fireEvent.keyDown(city, { key: "Enter" });
    expect(screen.getByText(MESSAGES.quantity)).toBeInTheDocument();
    expect(document.getElementById("line-1-quantity")).toHaveFocus();
    expect(requests.some((request) => request.method === "PATCH")).toBe(false);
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
