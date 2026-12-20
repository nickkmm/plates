import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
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
  clientErrors,
  emptyDraft,
  importedMessage,
  importErrorLines,
  type PedidoLine,
  plateCount,
  sendConfirmation,
} from "@/features/portal/schemas";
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
type Handler = (request: Request, body: unknown) => Response | undefined;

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
      const answer = override?.(request, body);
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
        <PortalPedidoProvider initialState={state}>{children}</PortalPedidoProvider>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function withNewLine(changes: Partial<ReturnType<typeof emptyDraft>>): PortalPedidoState {
  return { ...initialPortalPedidoState, newLine: { ...initialPortalPedidoState.newLine, draft: { ...emptyDraft(), ...changes } } };
}

beforeAll(() => {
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
    expect(clientErrors({ ...range, plate_to: "R9", quantity: "0" }).quantity).toBeDefined();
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
    expect(portalPedidoReducer(state, { type: "edit/stop" }).editing).toBeNull();
  });
});

describe("PedidoEditor", () => {
  it("shows the empty state inside the frame", async () => {
    render(<PedidoEditor />, { wrapper: Wrapper });
    expect(await screen.findByText("Aún no tienes placas en tu pedido.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar a INGSE" })).toBeDisabled();
  });

  it("adds a line with every key and says it saved", async () => {
    render(
      <Wrapper state={withNewLine({ plate_type: "CARRO PARTICULAR", city: "CALI" })}>
        <PedidoEditor />
      </Wrapper>,
    );
    const form = await screen.findByRole("form", { name: "Agregar placa" });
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
    const form = await screen.findByRole("form", { name: "Agregar placa" });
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

describe("SubmitDialog", () => {
  it("asks the payment method, confirms the count and keeps the dialog open on an error", async () => {
    override = (request) =>
      new URL(request.url).pathname.endsWith("/submit")
        ? json(409, { error: { code: "empty_pedido", message: "Tu pedido no tiene placas." } })
        : undefined;
    render(
      <Wrapper>
        <SubmitDialog open onOpenChange={() => {}} count={3} />
      </Wrapper>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText("Elige la forma de pago.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "TRANSFERENCIA" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText("Vas a enviar 3 placas. Después de enviarlo ya no puedes cambiarlo.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Tu pedido no tiene placas.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(requests.find((request) => request.path.endsWith("/submit"))?.body).toEqual({ payment_method: "TRANSFERENCIA" });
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

  it("posts the file as multipart and toasts the lines added", async () => {
    override = (request) =>
      new URL(request.url).pathname.endsWith("/import") ? json(200, { id: 3, lines: [line(), line({ id: 2 })], updated_at: null }) : undefined;
    render(<PedidoImport lineCount={0} />, { wrapper: Wrapper });
    upload();
    expect(await screen.findByText("Agregamos 2 placas")).toBeInTheDocument();
    expect(requests.find((request) => request.path.endsWith("/import"))?.contentType).toContain("multipart/form-data");
  });

  it("shows invalid_file in the zone", async () => {
    override = (request) =>
      new URL(request.url).pathname.endsWith("/import")
        ? json(400, { error: { code: "invalid_file", message: "No pudimos leer el archivo." } })
        : undefined;
    render(<PedidoImport lineCount={0} />, { wrapper: Wrapper });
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
