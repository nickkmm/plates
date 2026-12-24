import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SentPedidoScreen, SentPedidosScreen } from "@/features/portal";
import { PedidoProgress } from "@/features/portal/components/pedido-progress";
import { PortalNav } from "@/features/portal/components/portal-nav";
import { ReturnedBannerList } from "@/features/portal/components/returned-banner-list";
import type { PedidoLine, PortalPedidoDetail } from "@/features/portal/schemas";

const NOT_EDITABLE = "Este pedido ya no se puede cambiar: solo puedes corregir un pedido devuelto.";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function refusal(status: number, code: string, message: string): Response {
  return json(status, { error: { code, message } });
}

function state(code: string, label: string, changes: Partial<PortalPedidoDetail["state"]> = {}): PortalPedidoDetail["state"] {
  return { code, label, order_number: null, received_by_name: null, delivered_at: null, ...changes };
}

const LINE: PedidoLine = {
  id: 1,
  added_at: "2026-12-17T10:00:00Z",
  line_type: "placa",
  plate_type: "CARRO PARTICULAR",
  plate_number: "ABC123",
  plate_to: null,
  quantity: 1,
  city: "CALI",
  warnings: [],
  photos: { front: null, back: null },
};

const RETURNED: PortalPedidoDetail = {
  id: 9,
  number: "P-0231",
  payment_method: "EFECTIVO",
  submitted_at: "2026-12-17T15:00:00Z",
  returned_at: "2026-12-18T15:00:00Z",
  return_note: "Revisa la ciudad.",
  state: state("returned", "Devuelto para corregir"),
  lines: [LINE],
};

const PENDING: PortalPedidoDetail = {
  ...RETURNED,
  returned_at: null,
  return_note: null,
  state: state("pending_review", "Por revisar"),
};

type Recorded = { method: string; path: string; query: string; body: unknown };

let requests: Recorded[];
let stored: PortalPedidoDetail;
let listed: PortalPedidoDetail[];
let refuse: ((method: string, path: string) => Response | undefined) | null;

function mockApi() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const { pathname: path, search: query } = new URL(request.url);
      const text = await request.clone().text();
      const body = text ? JSON.parse(text) : null;
      const { method } = request;
      requests.push({ method, path, query, body });
      const refused = refuse?.(method, path);
      if (refused) return refused;
      if (path === "/api/portal/cities") return json(200, { items: ["CALI", "PALMIRA"] });
      if (path === "/api/portal/pedidos") return json(200, { items: listed });
      if (path === "/api/portal/pedidos/9/submit") {
        stored = { ...PENDING, payment_method: stored.payment_method, lines: stored.lines };
        return json(200, stored);
      }
      if (path === "/api/portal/pedidos/9/lines/1" && method === "PATCH") {
        const line = { ...LINE, ...body };
        stored = { ...stored, lines: [line] };
        return json(200, line);
      }
      if (path === "/api/portal/pedidos/9") {
        if (method === "PATCH") stored = { ...stored, ...body };
        return json(200, stored);
      }
      throw new Error(`unexpected request to ${method} ${path}`);
    }),
  );
}

function renderPortal(children: ReactNode, search = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NuqsTestingAdapter searchParams={search} hasMemory>
      <QueryClientProvider client={client}>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster />
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

function writes(): string[] {
  return requests.filter(({ method }) => method !== "GET").map(({ method, path }) => `${method} ${path}`);
}

async function editCity(city: string) {
  fireEvent.click(await screen.findByRole("button", { name: "Editar la placa ABC123" }));
  const form = screen.getByRole("form", { name: "Editar la placa ABC123" });
  fireEvent.change(within(form).getByRole("combobox", { name: /^Ciudad/ }), { target: { value: city } });
  return form;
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
  requests = [];
  stored = RETURNED;
  listed = [RETURNED];
  refuse = null;
  mockApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SentPedidosScreen", () => {
  it("lists each pedido with its state and a link to it", async () => {
    renderPortal(<SentPedidosScreen />);
    const link = await screen.findByRole("link", { name: /P-0231/ });
    expect(link).toHaveAttribute("href", "/portal/sent/9");
    expect(link).toHaveTextContent("Enviado el 17/12/2026");
    expect(link).toHaveTextContent("Devuelto para corregir");
  });

  it("sends the searched plate to the API and clears it when nothing matches", async () => {
    renderPortal(<SentPedidosScreen />);
    await screen.findByRole("link", { name: /P-0231/ });
    listed = [];
    fireEvent.change(screen.getByRole("textbox", { name: "Placa" }), { target: { value: "xyz 789" } });
    fireEvent.submit(screen.getByRole("search"));
    expect(await screen.findByText("Ningún pedido tiene la placa XYZ789.")).toBeInTheDocument();
    expect(requests.at(-1)?.query).toBe("?plate=XYZ789");
    listed = [RETURNED];
    fireEvent.click(screen.getByRole("button", { name: "Ver todos los pedidos" }));
    expect(await screen.findByRole("link", { name: /P-0231/ })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Placa" })).toHaveValue("");
  });

  it("starts from the plate in the URL", async () => {
    renderPortal(<SentPedidosScreen />, "?plate=ABC123");
    await screen.findByRole("link", { name: /P-0231/ });
    expect(screen.getByRole("textbox", { name: "Placa" })).toHaveValue("ABC123");
    expect(requests.at(-1)?.query).toBe("?plate=ABC123");
  });

  it("invites to Mi pedido when nothing was sent", async () => {
    listed = [];
    renderPortal(<SentPedidosScreen />);
    expect(await screen.findByText("Aún no has enviado pedidos.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a Mi pedido" })).toHaveAttribute("href", "/portal");
  });

  it("shows the reason of a refused filter", async () => {
    refuse = (_method, path) =>
      path === "/api/portal/pedidos" ? refusal(400, "invalid_filter", "El filtro no es válido.") : undefined;
    renderPortal(<SentPedidosScreen />);
    expect(await screen.findByText("El filtro no es válido.")).toBeInTheDocument();
  });
});

describe("PedidoProgress", () => {
  it.each([
    ["pending_review", "Por revisar"],
    ["returned", "Devuelto para corregir"],
    ["received", "Recibido"],
    ["in_production", "En producción"],
    ["ready", "Listo"],
    ["delivered", "Entregado"],
  ])("marks the step of %s", (code, label) => {
    render(<PedidoProgress pedido={{ ...PENDING, state: state(code, label) }} />);
    const current = screen.getAllByRole("listitem").filter((item) => item.getAttribute("aria-current") === "step");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent(label);
  });

  it("names who received the plates only when the API does", () => {
    const signed = state("delivered", "Entregado", { received_by_name: "ANA RUIZ", delivered_at: "2026-12-19T15:00:00Z" });
    const { rerender } = render(<PedidoProgress pedido={{ ...PENDING, state: signed }} />);
    expect(screen.getByText("Recibió ANA RUIZ")).toBeInTheDocument();
    expect(screen.getByText("19/12/2026")).toBeInTheDocument();
    rerender(<PedidoProgress pedido={{ ...PENDING, state: state("delivered", "Entregado") }} />);
    expect(screen.queryByText(/Recibió/)).not.toBeInTheDocument();
  });
});

describe("SentPedidoScreen", () => {
  it("shows a sent pedido read-only, without duplicate warnings", async () => {
    stored = {
      ...PENDING,
      state: state("received", "Recibido · pedido 4123", { order_number: "4123" }),
      lines: [{ ...LINE, warnings: ["La placa ABC123 ya la enviaste en el P-0001."] }],
    };
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    expect(await screen.findByRole("heading", { name: "Pedido P-0231" })).toBeInTheDocument();
    expect(screen.getByText("Recibido · pedido 4123")).toBeInTheDocument();
    expect(screen.getByText("4123")).toBeInTheDocument();
    expect(screen.getByText("EFECTIVO")).toBeInTheDocument();
    expect(screen.queryByText(/ya la enviaste/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Editar|Reenviar/ })).not.toBeInTheDocument();
  });

  it("says when the pedido does not exist", async () => {
    refuse = () => refusal(404, "not_found", "No encontrado.");
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    expect(await screen.findByText("No encontramos este pedido.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver enviados" })).toHaveAttribute("href", "/portal/sent");
  });

  it("offers to retry any other failure", async () => {
    let failing = true;
    refuse = () => (failing ? refusal(403, "forbidden", "Sin permiso.") : undefined);
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    const retry = await screen.findByRole("button", { name: "Reintentar" });
    failing = false;
    fireEvent.click(retry);
    expect(await screen.findByRole("heading", { name: "Pedido P-0231" })).toBeInTheDocument();
  });
});

describe("a returned pedido", () => {
  it("saves a line on the pedido itself and resends it with the stored method", async () => {
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    expect(await screen.findByText("Revisa la ciudad.")).toBeInTheDocument();
    fireEvent.submit(await editCity("PALMIRA"));
    expect(await screen.findByText(/1 placa, PALMIRA/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reenviar a INGSE" }));
    const dialog = await screen.findByRole("dialog", { name: "Reenviar a INGSE" });
    expect(within(dialog).getByRole("radio", { name: "EFECTIVO" })).toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", { name: "Reenviar pedido" }));
    expect(await screen.findByText("Reenviamos tu pedido P-0231")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Reenviar a INGSE" })).not.toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(writes()).toEqual(["PATCH /api/portal/pedidos/9/lines/1", "POST /api/portal/pedidos/9/submit"]);
  });

  it("stores a changed payment method before resending", async () => {
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reenviar a INGSE" }));
    fireEvent.click(await screen.findByRole("radio", { name: "TRANSFERENCIA" }));
    fireEvent.click(screen.getByRole("button", { name: "Reenviar pedido" }));
    expect(await screen.findByText("Reenviamos tu pedido P-0231")).toBeInTheDocument();
    expect(writes()).toEqual(["PATCH /api/portal/pedidos/9", "POST /api/portal/pedidos/9/submit"]);
    expect(requests.find(({ method }) => method === "PATCH")?.body).toEqual({ payment_method: "TRANSFERENCIA" });
  });

  it("does not resend over an unsaved line", async () => {
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    await editCity("PALMIRA");
    fireEvent.click(screen.getByRole("button", { name: "Reenviar a INGSE" }));
    expect(await screen.findByText(/Primero guarda o cancela/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tells that a colleague already resent it, on a line and on the resend", async () => {
    refuse = (method) => {
      if (method === "GET") return undefined;
      stored = PENDING;
      return refusal(409, "pedido_not_editable", NOT_EDITABLE);
    };
    const { unmount } = renderPortal(<SentPedidoScreen pedidoId={9} />);
    fireEvent.submit(await editCity("PALMIRA"));
    expect(await screen.findByText(NOT_EDITABLE)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("form")).not.toBeInTheDocument());
    unmount();

    stored = RETURNED;
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    fireEvent.click(await screen.findByRole("button", { name: "Reenviar a INGSE" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reenviar pedido" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole("form")).not.toBeInTheDocument());
    expect(screen.getAllByText(NOT_EDITABLE).length).toBeGreaterThan(0);
  });

  it("is not blocked by the edit of a line a colleague deleted", async () => {
    stored = { ...RETURNED, lines: [LINE, { ...LINE, id: 2, plate_number: "DEF456" }] };
    refuse = (method) => {
      if (method !== "PATCH") return undefined;
      stored = { ...stored, lines: stored.lines.filter(({ id }) => id !== 1) };
      return refusal(404, "not_found", "No encontrado.");
    };
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    fireEvent.submit(await editCity("PALMIRA"));
    expect(await screen.findByText("La placa ABC123 ya no está en el pedido.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Editar la placa ABC123" })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Reenviar a INGSE" }));
    expect(await screen.findByRole("dialog", { name: "Reenviar a INGSE" })).toBeInTheDocument();
  });

  it("has nothing to resend without lines", async () => {
    stored = { ...RETURNED, lines: [] };
    renderPortal(<SentPedidoScreen pedidoId={9} />);
    expect(await screen.findByText("Aún no tienes placas en tu pedido.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reenviar a INGSE" })).not.toBeInTheDocument();
  });
});

describe("the ways into Enviados", () => {
  it.each(["/portal/sent", "/portal/sent/12"])("marks Enviados on %s", (pathname) => {
    render(<PortalNav pathname={pathname} />);
    expect(screen.getByRole("link", { name: "Enviados" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Mi pedido" })).not.toHaveAttribute("aria-current");
  });

  it("links a returned banner to its pedido", () => {
    render(<ReturnedBannerList pedidos={[RETURNED]} />);
    expect(screen.getByRole("link", { name: "Corregir pedido P-0231" })).toHaveAttribute("href", "/portal/sent/9");
  });
});
