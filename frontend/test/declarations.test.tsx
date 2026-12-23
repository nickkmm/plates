import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { type Declaration, DeclarationsScreen } from "@/features/declarations";
import { SessionProvider } from "@/lib/auth";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const REVIEW = ["declarations.review"];
const PERSON = { name: "MARIA LOPEZ", document_type: "CC", document_number: "1020304050", address: "CRA 1 # 2-3", neighborhood: "CENTRO", municipality: "PALMIRA", phone: "3001112233", email: "" };

function card(id: number, number: number, extra: Partial<Declaration["cards"][number]> = {}): Declaration["cards"][number] {
  return {
    id, number, reason: "DETERIORO", plate_quantity: 1, plate_number: `ABC12${number}`, transit_license: `L-${number}`,
    engine_number: null, chassis_number: null, vehicle_type: "CARRO PARTICULAR", registered_in: "PALMIRA", vehicle_brand: "MAZDA",
    owner_relation: "DUEÑO", owner: PERSON, review_flags: [], flag_details: [], plates_lost: false, can_reassign: false,
    customer: null, ownership_card: null, photos: { front: null, back: null, used_plates: null }, ...extra,
  };
}

function declaration(id: number, stage: string, extra: Partial<Declaration> = {}): Declaration {
  const status = { to_review: "pending_review", rejected: "rejected" }[stage] ?? "approved";
  return {
    id, status, stage, acting_as: "PROPIETARIO", created_at: "2026-12-14T15:31:00Z", review_flags: [],
    accepted_data_policy_at: "2026-12-14T15:31:00Z", accepts_marketing: true, declarant: { ...PERSON, name: `DECLARANTE ${id}` },
    gestor: null, review_note: null, reviewed_at: null, reviewed_by: null, cards: [card(id * 10 + 1, 1)],
    files: { signature: null, notarized_pdf: null, id_front: null, id_back: null }, pdf_url: null, photos_zip_url: null,
    plate_total: 1, notarization: { needed: false, received: false, received_at: null, received_by: null }, attended_order: null,
    ...extra,
  };
}

function summary(d: Declaration) {
  return {
    id: d.id, stage: d.stage, status: d.status, acting_as: d.acting_as, created_at: d.created_at,
    declarant: { name: d.declarant.name, document_type: d.declarant.document_type, document_number: d.declarant.document_number },
    review_flags: d.review_flags,
    cards: {
      card_count: d.cards.length, plate_total: d.plate_total, plates: d.cards.map((c) => c.plate_number),
      plate_types: d.cards.map((c) => c.vehicle_type ?? ""),
      reasons: [{ reason: "DETERIORO", count: d.cards.length }], has_loss: false,
      flagged_numbers: d.cards.filter((c) => c.review_flags.length > 0).map((c) => c.number),
    },
    attended_order: d.attended_order,
  };
}

let store: Map<number, Declaration>;
let patches: { id: number; body: Record<string, unknown> }[];
let listQueries: URLSearchParams[];
let onPatch: ((id: number, body: Record<string, unknown>) => Response | null) | undefined;

const COUNTS = { to_review: 2, awaiting_notarization: 1, ready: 3, attended: 4, rejected: 5, all: 15 };

function mockApi(permissions = REVIEW) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const url = new URL(request.url);
      if (url.pathname === "/api/auth/me") return json(200, { user: { id: 1, username: "ana" }, permissions });
      if (url.pathname === "/api/declarations") {
        listQueries.push(url.searchParams);
        const stage = url.searchParams.get("stage") ?? "to_review";
        const items = [...store.values()].filter((d) => stage === "all" || d.stage === stage).map(summary);
        return json(200, { items, counts: COUNTS });
      }
      const match = url.pathname.match(/^\/api\/declarations\/(\d+)$/);
      if (!match) throw new Error(`unexpected request to ${url.pathname}`);
      const id = Number(match[1]);
      const current = store.get(id);
      if (!current) return json(404, { error: { code: "not_found", message: "No encontrado." } });
      if (request.method !== "PATCH") return json(200, current);
      const body = (await request.clone().json()) as Record<string, unknown>;
      patches.push({ id, body });
      const answer = onPatch?.(id, body);
      if (answer) return answer;
      let next: Declaration;
      if ("notarized" in body) {
        const received = body.notarized === true;
        next = { ...current, stage: received ? "ready" : "awaiting_notarization", notarization: { ...current.notarization, received, received_at: received ? "2026-12-15T14:00:00Z" : null, received_by: received ? "ana" : null } };
      } else {
        const approved = body.status === "approved";
        next = { ...current, status: approved ? "approved" : "rejected", stage: approved ? "ready" : "rejected", review_note: (body.note as string) ?? null, reviewed_by: "ana", reviewed_at: "2026-12-15T14:00:00Z" };
      }
      store.set(id, next);
      return json(200, next);
    }),
  );
}

let urls: UrlUpdateEvent[];

function renderScreen(search = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory onUrlUpdate={(event) => urls.push(event)}>
          <DeclarationsScreen noPermission={<p>Sin permiso para esta pantalla</p>} />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

function seed(...declarations: Declaration[]) {
  store = new Map(declarations.map((d) => [d.id, d]));
}

const heading = (id: number) => screen.findByRole("heading", { name: `Declaración #${id}` });

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  patches = [];
  listQueries = [];
  urls = [];
  onPatch = undefined;
  seed(declaration(1, "to_review"), declaration(2, "to_review"), declaration(3, "ready"));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the list", () => {
  it("shows the six tabs with their counts and puts the chosen one in the URL", async () => {
    mockApi();
    renderScreen();
    const tabs = await screen.findByRole("navigation", { name: "Etapas" });
    await within(tabs).findByRole("link", { name: /^Por revisar\s*2$/ });
    expect(within(tabs).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Por revisar2", "Falta autenticación1", "Lista para pedido3", "Atendidas4", "Rechazadas5", "Todas15",
    ]);
    expect(within(tabs).getByRole("link", { name: /^Por revisar/ })).toHaveAttribute("aria-current", "page");
    expect(within(tabs).getByRole("link", { name: /^Atendidas/ })).toHaveAttribute("href", "/declarations?stage=attended");

    fireEvent.click(within(tabs).getByRole("link", { name: /^Lista para pedido/ }));
    await waitFor(() => expect(urls.at(-1)?.queryString).toBe("?stage=ready"));
    await waitFor(() => expect(listQueries.at(-1)?.get("stage")).toBe("ready"));
    expect(await screen.findByText("DECLARANTE 3")).toBeInTheDocument();
  });

  it("draws each row's plates in their type, its reasons and its flags", async () => {
    seed(declaration(1, "to_review", {
      review_flags: ["card_other_owner"],
      cards: [card(11, 1), card(12, 2, { vehicle_type: "MOTO PARTICULAR", review_flags: ["card_other_owner"] }), card(13, 3)],
      plate_total: 3,
    }));
    mockApi();
    renderScreen();
    const row = (await screen.findByText("DECLARANTE 1")).closest("button")!;
    expect(row).toHaveTextContent("#1");
    expect(row).toHaveTextContent("14/12/2026 10:31");
    expect(row).toHaveTextContent("PROPIETARIO");
    expect(within(row).getByTitle("CARRO PARTICULAR")).toHaveTextContent("ABC121");
    expect(within(row).getByTitle("MOTO PARTICULAR")).toHaveTextContent("ABC122");
    expect(row).toHaveTextContent("+1");
    expect(row).toHaveTextContent("3 deterioro");
    expect(row).toHaveTextContent("Tarjeta de otro dueño en la tarjeta 2");
    expect(within(row).getByText("Por revisar")).toBeInTheDocument();
  });

  it("says so when a search finds nothing, and clears it", async () => {
    mockApi();
    renderScreen("?stage=rejected&q=nadie");
    expect(await screen.findByText("Sin declaraciones que coincidan con la búsqueda")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Limpiar filtros" })[0]);
    await waitFor(() => expect(urls.at(-1)?.queryString).toBe("?stage=rejected"));
    expect(await screen.findByText("Sin declaraciones en esta etapa")).toBeInTheDocument();
  });

  it("asks for the list again every 30 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockApi();
    renderScreen();
    await screen.findByText("DECLARANTE 1");
    expect(listQueries).toHaveLength(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    await waitFor(() => expect(listQueries).toHaveLength(2));
  });

  it("makes no request for a user without declarations.review", async () => {
    mockApi(["production.view"]);
    renderScreen();
    expect(await screen.findByText("Sin permiso para esta pantalla")).toBeInTheDocument();
    expect(listQueries).toEqual([]);
  });
});

describe("the detail", () => {
  it("opens a row with a click and shows its sections", async () => {
    mockApi();
    renderScreen();
    fireEvent.click(await screen.findByText("DECLARANTE 2"));
    await heading(2);
    expect(urls.at(-1)?.queryString).toBe("?declaration=2");
    for (const name of ["Declaración", "Declarante", "Archivos"]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { name: /^Tarjeta de propiedad 1 de 1/ })).toBeInTheDocument();
    expect(screen.getByText("Sin archivos adjuntos")).toBeInTheDocument();
    expect(screen.getByText("Autorizado el 14/12/2026 10:31")).toBeInTheDocument();
  });

  it("links the customer only for customers.manage", async () => {
    const approved = declaration(3, "ready", { cards: [card(31, 1, { customer: { id: 5, name: "MARIA LOPEZ SAS" } })] });
    seed(approved);
    mockApi([...REVIEW, "customers.manage"]);
    renderScreen("?stage=ready&declaration=3");
    expect(await screen.findByRole("link", { name: "MARIA LOPEZ SAS" })).toHaveAttribute("href", "/customers?customer=5");
  });

  it("shows the customer as text without customers.manage", async () => {
    seed(declaration(3, "ready", { cards: [card(31, 1, { customer: { id: 5, name: "MARIA LOPEZ SAS" } })] }));
    mockApi();
    renderScreen("?stage=ready&declaration=3");
    expect(await screen.findByText("MARIA LOPEZ SAS")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "MARIA LOPEZ SAS" })).not.toBeInTheDocument();
  });

  it("offers Crear pedido on a ready one and links the order of an attended one", async () => {
    seed(
      declaration(3, "ready"),
      declaration(4, "attended", { attended_order: { id: 77, order_number: "8123", production_status: "in_progress" } }),
    );
    mockApi();
    renderScreen("?stage=all&declaration=3");
    expect(await screen.findByRole("link", { name: "Crear pedido" })).toHaveAttribute("href", "/orders/new?declaration_id=3");
    fireEvent.click(screen.getByText("DECLARANTE 4"));
    expect(await screen.findByRole("link", { name: "8123" })).toHaveAttribute("href", "/orders?order=77");
    expect(screen.getAllByText(/En realización/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Crear pedido" })).not.toBeInTheDocument();
  });
});

describe("the review", () => {
  it("approves with A, the note and the ticked cards, then opens the next pending one", async () => {
    seed(
      declaration(1, "to_review", { cards: [card(11, 1, { can_reassign: true, review_flags: ["card_other_owner"] }), card(12, 2)] }),
      declaration(2, "to_review"),
    );
    mockApi();
    renderScreen("?declaration=1");
    await heading(1);
    fireEvent.change(screen.getByLabelText("Nota (opcional)"), { target: { value: "  revisada  " } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Reasignar esta tarjeta/ }));

    fireEvent.keyDown(document.body, { key: "a" });
    await heading(2);
    expect(patches).toEqual([{ id: 1, body: { status: "approved", note: "revisada", reassign_card_ids: [11] } }]);
    expect(await screen.findByText("Declaración #1 aprobada")).toBeInTheDocument();
  });

  it("ignores the shortcuts while typing", async () => {
    mockApi();
    renderScreen("?declaration=1");
    await heading(1);
    const note = screen.getByLabelText("Nota (opcional)");
    fireEvent.keyDown(note, { key: "a" });
    fireEvent.keyDown(note, { key: "r" });
    fireEvent.keyDown(document.body, { key: "a", ctrlKey: true });
    expect(patches).toEqual([]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("ignores the shortcuts in the Motivo list, open or closed", async () => {
    mockApi();
    renderScreen("?declaration=1");
    await heading(1);
    const trigger = screen.getByRole("combobox", { name: "Motivo" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "a" });
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const list = await screen.findByRole("listbox");
    await waitFor(() => expect(list).toContainElement(document.activeElement as HTMLElement));
    fireEvent.keyDown(document.activeElement!, { key: "a" });
    fireEvent.keyDown(document.activeElement!, { key: "r" });
    expect(patches).toEqual([]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("ignores the shortcuts in an open menu", async () => {
    mockApi();
    renderScreen("?declaration=1");
    await heading(1);
    render(
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger>ana</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Cerrar sesión</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const item = await screen.findByRole("menuitem", { name: "Cerrar sesión" });
    fireEvent.keyDown(item, { key: "a" });
    fireEvent.keyDown(item, { key: "r" });
    expect(patches).toEqual([]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks the reason with R and rejects", async () => {
    mockApi();
    renderScreen("?declaration=1");
    await heading(1);
    fireEvent.keyDown(document.body, { key: "r" });
    const dialog = await screen.findByRole("dialog", { name: "Rechazar la declaración #1" });
    const reason = within(dialog).getByLabelText("Motivo del rechazo");
    await waitFor(() => expect(reason).toHaveFocus());

    fireEvent.click(within(dialog).getByRole("button", { name: "Rechazar declaración" }));
    expect(await within(dialog).findByText("Escribe una nota explicando el rechazo.")).toBeInTheDocument();
    expect(patches).toEqual([]);

    fireEvent.change(reason, { target: { value: "datos falsos" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Rechazar declaración" }));
    await heading(2);
    expect(patches).toEqual([{ id: 1, body: { status: "rejected", note: "datos falsos" } }]);
    expect(await screen.findByText("Declaración #1 rechazada")).toBeInTheDocument();
  });

  it("clears the detail when no pending declaration is left", async () => {
    seed(declaration(1, "to_review"));
    mockApi();
    renderScreen("?declaration=1");
    await heading(1);
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    expect(await screen.findByText("No quedan declaraciones por revisar")).toBeInTheDocument();
    expect(urls.at(-1)?.queryString).toBe("");
  });

  it("shows a 409 in a banner and keeps the note", async () => {
    const message = "La tarjeta 2 (placa DEF456) ya existe a nombre de otro cliente.";
    onPatch = () => json(409, { error: { code: "review_conflict", message } });
    mockApi();
    renderScreen("?declaration=1");
    await heading(1);
    fireEvent.change(screen.getByLabelText("Nota (opcional)"), { target: { value: "ok" } });
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Nota (opcional)")).toHaveValue("ok");
    expect(screen.getByRole("heading", { name: "Declaración #1" })).toBeInTheDocument();
  });
});

describe("a document another customer already has", () => {
  const repeated = (name: string, ...customers: string[]) =>
    json(409, {
      error: {
        code: "customer_document_exists", message: "Este documento ya es de otro cliente.",
        person: { name, document_number: "1020304050" }, customers: customers.map((customer, id) => ({ id, name: customer, company: customer === COMPANY.name ? COMPANY : null })),
      },
    });
  const choice = (name: string, customer: string | null) => ({
    name, document_number: "1020304050", customer_name: customer, parent_customer_id: null as number | null,
  });
  const COMPANY = { id: 30, name: "FLOTA ANDINA SAS" };
  const open = async () => {
    mockApi();
    renderScreen("?declaration=1");
    await heading(1);
    fireEvent.change(screen.getByLabelText("Nota (opcional)"), { target: { value: "ok" } });
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    return screen.findByRole("alertdialog", { name: "Este documento ya es de otro cliente" });
  };

  it("approves with the customer that already has it", async () => {
    onPatch = (_id, body) => (body.customer_choices ? null : repeated("MARIA LOPES", "MARIA LOPEZ"));
    const dialog = await open();
    expect(dialog).toHaveTextContent("MARIA LOPES, documento 1020304050");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Usar este cliente: MARIA LOPEZ" }));
    await heading(2);
    expect(patches.at(-1)?.body).toEqual({
      status: "approved", note: "ok", reassign_card_ids: [], customer_choices: [choice("MARIA LOPES", "MARIA LOPEZ")],
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("creates the person under the company that has it", async () => {
    onPatch = (_id, body) => (body.customer_choices ? null : repeated("MARIA LOPES", COMPANY.name));
    fireEvent.click(within(await open()).getByRole("button", { name: "Pertenece a FLOTA ANDINA SAS" }));
    await heading(2);
    expect(patches.at(-1)?.body.customer_choices).toEqual([{ ...choice("MARIA LOPES", null), parent_customer_id: COMPANY.id }]);
  });

  it("asks about each person and sends every answer", async () => {
    onPatch = (_id, body) => {
      const answers = (body.customer_choices as unknown[] | undefined)?.length ?? 0;
      if (answers === 0) return repeated("MARIA LOPES", "MARIA LOPEZ");
      return answers === 1 ? repeated("PEDRO RUIS", "PEDRO RUIZ") : null;
    };
    fireEvent.click(within(await open()).getByRole("button", { name: "Crear cliente nuevo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Usar este cliente: PEDRO RUIZ" }));
    await heading(2);
    expect(patches.at(-1)?.body.customer_choices).toEqual([choice("MARIA LOPES", null), choice("PEDRO RUIS", "PEDRO RUIZ")]);
  });

  it("changes nothing on Cancelar and asks again on the next approval", async () => {
    onPatch = () => repeated("MARIA LOPES", "MARIA LOPEZ");
    fireEvent.click(within(await open()).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nota (opcional)")).toHaveValue("ok");
    expect(patches).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
    await screen.findByRole("alertdialog");
    expect(patches.at(-1)?.body).not.toHaveProperty("customer_choices");
  });

  it("closes and says why when the chosen customer can't be used", async () => {
    const message = "El cliente 'MARIA LOPEZ' ya existe con tipo EMPRESA.";
    onPatch = (_id, body) =>
      body.customer_choices ? json(409, { error: { code: "review_conflict", message } }) : repeated("MARIA LOPES", "MARIA LOPEZ");
    fireEvent.click(within(await open()).getByRole("button", { name: /^Usar este cliente/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("the notarization", () => {
  it("marks the notarized copy and Deshacer sends the undo", async () => {
    seed(declaration(5, "awaiting_notarization", {
      pdf_url: "/api/declarations/5/pdf",
      notarization: { needed: true, received: false, received_at: null, received_by: null },
    }));
    mockApi();
    renderScreen("?stage=awaiting_notarization&declaration=5");
    expect(await screen.findByRole("link", { name: "Descargar PDF para autenticación" })).toHaveAttribute("href", "/api/declarations/5/pdf");
    fireEvent.click(screen.getByRole("switch", { name: "Notarizada" }));
    expect(await screen.findByText("Autenticación marcada como recibida")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("switch", { name: "Notarizada" })).toBeChecked());

    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(await screen.findByText("Autenticación desmarcada")).toBeInTheDocument();
    expect(patches.map((patch) => patch.body)).toEqual([{ notarized: true }, { notarized: false }]);
  });

  it("can't be undone once the declaration has an order", async () => {
    seed(declaration(6, "attended", {
      pdf_url: "/api/declarations/6/pdf",
      notarization: { needed: true, received: true, received_at: "2026-12-10T15:00:00Z", received_by: "ana" },
      attended_order: { id: 9, order_number: "8200", production_status: "pending" },
    }));
    mockApi();
    renderScreen("?stage=attended&declaration=6");
    expect(await screen.findByRole("switch", { name: "Notarizada" })).toBeDisabled();
    expect(screen.getByText("Ya tiene pedido: no se puede deshacer.")).toBeInTheDocument();
    expect(screen.getByText("Recibida el 10/12/2026 10:00, registrada por ana")).toBeInTheDocument();
  });
});
