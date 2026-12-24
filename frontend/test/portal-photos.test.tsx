import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PedidoLineItem } from "@/features/customer-pedidos/components/pedido-line-item";
import { storyLine as staffLine } from "@/features/customer-pedidos/components/story-fixtures";
import { LineList } from "@/features/portal/components/line-list";
import { SentLinesCard } from "@/features/portal/components/sent-lines-card";
import { PortalPedidoProvider } from "@/features/portal/context/portal-pedido-context";
import { useOpenPedido } from "@/features/portal/api/use-open-pedido";
import type { PedidoLine } from "@/features/portal/schemas";
import { storyLine } from "@/features/portal/story-providers";
import { PHOTO_TYPE_MESSAGE } from "@/lib/photo-file";

const LINES = "/api/portal/pedidos/open/lines";
const FRONT = `${LINES}/1/photos/front?v=1`;
const BACK = `${LINES}/1/photos/back?v=2`;

type Answer = () => Response | Promise<Response>;

let lines: PedidoLine[];
let requests: string[];
let answers: Record<string, Answer>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function refusal(status: number, code: string, message: string, fields?: Record<string, string>): Answer {
  return () => json(status, { error: { code, message, fields } });
}

function setPhoto(side: "front" | "back", url: string | null): Response {
  lines = lines.map((line) => ({ ...line, photos: { ...line.photos, [side]: url } }));
  return url ? json(200, lines[0]) : new Response(null, { status: 204 });
}

class UndecodableImage {
  onerror = () => {};
  set src(_: string) {
    queueMicrotask(() => this.onerror());
  }
}

beforeEach(() => {
  vi.stubGlobal("Image", UndecodableImage);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  URL.createObjectURL ??= () => "blob:card";
  URL.revokeObjectURL ??= () => {};
  lines = [storyLine()];
  requests = [];
  answers = {
    [`PUT ${LINES}/1/photos/front`]: () => setPhoto("front", FRONT),
    [`DELETE ${LINES}/1/photos/front`]: () => setPhoto("front", null),
    [`DELETE ${LINES}/1`]: () => {
      lines = [];
      return new Response(null, { status: 204 });
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      const key = `${request.method} ${path}`;
      if (request.method !== "GET") requests.push(key);
      if (path === "/api/portal/pedidos/open") return json(200, { id: 3, lines, updated_at: null });
      if (path === "/api/portal/cities") return json(200, { items: ["CALI"] });
      return answers[key]();
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function OpenLines() {
  return <LineList lines={useOpenPedido().data?.lines ?? []} />;
}

async function renderLines() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <PortalPedidoProvider>
          <OpenLines />
        </PortalPedidoProvider>
      </TooltipProvider>
      <Toaster />
    </QueryClientProvider>,
  );
  await screen.findByRole("list", { name: "Placas de tu pedido" });
  await screen.findByRole("button", { name: "Editar la placa ABC123" });
}

function openPanel(name = "Agregar tarjeta, placa ABC123") {
  fireEvent.click(screen.getByRole("button", { name }));
  return screen.getByRole("group", { name: "Tarjeta (frente)" });
}

function choose(slot: HTMLElement, file = new File(["x"], "tarjeta.jpg", { type: "image/jpeg" })) {
  fireEvent.change(slot.querySelector("input[type=file]")!, { target: { files: [file] } });
}

describe("the card photos of a line", () => {
  it("uploads a photo, announces it and counts it", async () => {
    await renderLines();
    const slot = openPanel();
    choose(slot);
    expect(await within(slot).findByText("Foto guardada")).toBeInTheDocument();
    expect(within(slot).getByRole("button", { name: "Tarjeta (frente)" }).querySelector("img")).toHaveAttribute("src", FRONT);
    expect(screen.getByRole("button", { name: "Tarjeta, 1 foto, placa ABC123" })).toHaveAttribute("aria-expanded", "true");
    expect(requests).toEqual([`PUT ${LINES}/1/photos/front`]);
  });

  it("disables the buttons while the photo uploads", async () => {
    let finish = () => {};
    answers[`PUT ${LINES}/1/photos/front`] = () =>
      new Promise((resolve) => {
        finish = () => resolve(setPhoto("front", FRONT));
      });
    await renderLines();
    const slot = openPanel();
    choose(slot);
    expect(await within(slot).findByText("Subiendo la foto")).toBeInTheDocument();
    expect(within(slot).getByRole("button", { name: "Tomar foto, Tarjeta (frente)" })).toBeDisabled();
    await waitFor(() => expect(requests).toHaveLength(1));
    finish();
    expect(await within(slot).findByText("Foto guardada")).toBeInTheDocument();
  });

  it("refuses another kind of file without a request", async () => {
    await renderLines();
    const slot = openPanel();
    choose(slot, new File(["x"], "tarjeta.pdf", { type: "application/pdf" }));
    expect(await within(slot).findByText(PHOTO_TYPE_MESSAGE)).toBeInTheDocument();
    expect(requests).toEqual([]);
  });

  it.each([
    ["the server's reason", refusal(400, "invalid_fields", "Revisa", { file: "La foto está vacía." }), "La foto está vacía."],
    ["a lost connection", () => Promise.reject(new TypeError("offline")), /No pudimos conectar con el servidor/],
  ])("shows %s in the slot and lets the customer try again", async (_, answer, message) => {
    const upload = answers[`PUT ${LINES}/1/photos/front`];
    answers[`PUT ${LINES}/1/photos/front`] = answer;
    await renderLines();
    const slot = openPanel();
    choose(slot);
    expect(await within(slot).findByText(message)).toBeInTheDocument();
    answers[`PUT ${LINES}/1/photos/front`] = upload;
    choose(slot);
    expect(await within(slot).findByText("Foto guardada")).toBeInTheDocument();
    expect(within(slot).queryByText(message)).not.toBeInTheDocument();
  });

  it("says the photo was not saved when the pedido was already sent", async () => {
    answers[`PUT ${LINES}/1/photos/front`] = refusal(404, "not_found", "No existe");
    await renderLines();
    choose(openPanel());
    expect(await screen.findByText(/esa línea ya no se puede editar/)).toBeInTheDocument();
  });

  it("asks before removing a photo", async () => {
    setPhoto("front", FRONT);
    await renderLines();
    const slot = openPanel("Tarjeta, 1 foto, placa ABC123");
    fireEvent.click(within(slot).getByRole("button", { name: "Quitar foto, Tarjeta (frente)" }));
    expect(requests).toEqual([]);
    const dialog = screen.getByRole("alertdialog", { name: "¿Quitar la foto del frente?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Quitar foto" }));
    expect(await screen.findByRole("button", { name: "Agregar tarjeta, placa ABC123" })).toBeInTheDocument();
    expect(requests).toEqual([`DELETE ${LINES}/1/photos/front`]);
  });

  it("asks for no photos on a range", async () => {
    lines = [storyLine({ line_type: "rango", plate_to: "ABC124", quantity: 2 })];
    await renderLines();
    expect(screen.queryByRole("button", { name: /tarjeta/i })).not.toBeInTheDocument();
  });
});

describe("a line with photos", () => {
  it("is deleted only after confirming, with no undo", async () => {
    setPhoto("front", FRONT);
    await renderLines();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar la placa ABC123" }));
    expect(requests).toEqual([]);
    const dialog = screen.getByRole("alertdialog", { name: "¿Eliminar la placa ABC123?" });
    expect(dialog).toHaveTextContent("También se borra la foto de su tarjeta y no podrás recuperarla.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar placa" }));
    expect(await screen.findByText("Eliminamos la placa ABC123")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deshacer" })).not.toBeInTheDocument();
  });

  it("without photos is deleted at once, with undo", async () => {
    await renderLines();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar la placa ABC123" }));
    expect(await screen.findByRole("button", { name: "Deshacer" })).toBeInTheDocument();
  });

  it("shows them while editing and says what happens to them", async () => {
    setPhoto("front", FRONT);
    await renderLines();
    fireEvent.click(screen.getByRole("button", { name: "Editar la placa ABC123" }));
    expect(screen.getByRole("group", { name: "Tarjeta (frente)" })).toBeVisible();
    expect(screen.queryByText(/se conservan/)).not.toBeInTheDocument();
    fireEvent.change(document.getElementById("line-1-plate_number")!, { target: { value: "XYZ789" } });
    expect(screen.getByText("Las fotos de la tarjeta se conservan. Revisa que sean de la placa nueva.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Un rango" }));
    expect(screen.getByText("Al guardar como rango se borran las fotos de la tarjeta.")).toBeInTheDocument();
  });
});

describe("the photos of a sent pedido", () => {
  it("are only shown to the customer", () => {
    render(<SentLinesCard lines={[storyLine({ photos: { front: FRONT, back: BACK } }), storyLine({ id: 2 })]} />);
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "Tarjeta de la placa ABC123, frente",
      "Tarjeta de la placa ABC123, respaldo",
    ]);
  });

  it("open in full size for the staff", () => {
    const photos = { front: "/api/customer-pedidos/3/lines/1/photos/front?v=1", back: null };
    render(<PedidoLineItem line={staffLine(1, { plate_number: "ABC123", photos })} canOpenOrders />);
    fireEvent.click(screen.getByRole("button", { name: "Tarjeta de la placa ABC123, frente" }));
    const dialog = screen.getByRole("dialog", { name: "Tarjeta de la placa ABC123, frente" });
    expect(within(dialog).getByRole("img")).toHaveAttribute("src", photos.front);
  });
});
