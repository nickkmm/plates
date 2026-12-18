import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import {
  type CollidingPlate,
  comparePlates,
  type DuplicatePlate,
  DuplicatesScreen,
  nextPlateId,
  plateEditSchema,
  toEditBody,
  toEditValues,
  waitingText,
} from "@/features/duplicates";
import { SessionProvider } from "@/lib/auth";

function collision(id: number, extra: Partial<CollidingPlate> = {}): CollidingPlate {
  return {
    id, plate_type: "CARRO PARTICULAR", plate_number: "ABC123", plate_to: null, quantity: 1, city: "PALMIRA", reason: null,
    vehicle_brand: null, is_voided: false, is_plate_annulled: false, is_batch_replacement: false, is_possible_duplicate: false,
    order: { id: 100 + id, order_number: `${1000 + id}`, order_date: "2026-01-10", customer: "TRANSITOS SAS", production_status: "pending" },
    ...extra,
  };
}

function flagged(id: number, extra: Partial<DuplicatePlate> = {}): DuplicatePlate {
  return { ...collision(id), is_possible_duplicate: true, collisions: [collision(90)], ...extra };
}

describe("the edit body", () => {
  const plate = flagged(1, { plate_number: "VIEJA 1", plate_type: "TIPO VIEJO", quantity: 3 });
  const values = toEditValues(plate);

  it("is only is_voided without changes, and the old values are valid", () => {
    expect(plateEditSchema.safeParse(values).success).toBe(true);
    expect(toEditBody(values, plate)).toEqual({ is_voided: false });
  });

  it("carries only the changed fields", () => {
    expect(toEditBody({ ...values, quantity: "5" }, plate)).toEqual({ is_voided: false, quantity: 5 });
    expect(toEditBody({ ...values, plate_type: "REMOLQUE", is_voided: true }, plate)).toEqual({ is_voided: true, plate_type: "REMOLQUE" });
    expect(toEditBody({ ...values, plate_number: "ABC123" }, plate)).toEqual({ is_voided: false, plate_number: "ABC123" });
    // The same number, written without its space.
    expect(toEditBody({ ...values, plate_number: "VIEJA1" }, plate)).toEqual({ is_voided: false });
  });

  it("sends a cleared number as null", () => {
    expect(toEditBody({ ...values, plate_number: "" }, plate)).toEqual({ is_voided: false, plate_number: null });
  });

  it.each(["0", "100000", " 7 "])("accepts the quantity %s", (quantity) => {
    expect(plateEditSchema.safeParse({ ...values, quantity }).success).toBe(true);
  });

  it.each(["", "-1", "1.5", "100001", "dos"])("refuses the quantity %s", (quantity) => {
    expect(plateEditSchema.safeParse({ ...values, quantity }).success).toBe(false);
  });
});

describe("comparePlates", () => {
  const base = collision(1);
  const differing = (match: CollidingPlate) => comparePlates(base, match).filter((fact) => fact.differs).map((fact) => fact.label);

  it("marks nothing between equal plates, missing values included", () => {
    expect(differing({ ...base, id: 2 })).toEqual([]);
    expect(comparePlates({ ...base, city: null }, { ...base, city: null })[2]).toMatchObject({ value: "Sin dato", match: "Sin dato", differs: false });
  });

  it.each<[string, Partial<CollidingPlate>]>([
    ["Tipo", { plate_type: "CARRO PÚBLICO" }],
    ["Cantidad", { quantity: 2 }],
    ["Ciudad", { city: null }],
    ["Pedido", { order: { ...base.order, order_number: "9" } }],
    ["Fecha", { order: { ...base.order, order_date: "2026-01-11" } }],
    ["Cliente", { order: { ...base.order, customer: "OTRO" } }],
  ])("marks %s alone when it differs", (label, extra) => {
    expect(differing({ ...base, ...extra })).toEqual([label]);
  });
});

describe("nextPlateId", () => {
  it("is the plate after the resolved one, skipping those that left", () => {
    expect(nextPlateId([1, 2, 3], 1, [2, 3])).toBe(2);
    expect(nextPlateId([1, 2, 3], 1, [3])).toBe(3);
  });

  it("is the first one left when none follows, and null when the queue is empty", () => {
    expect(nextPlateId([1, 2, 3], 3, [1, 2])).toBe(1);
    expect(nextPlateId([1], 1, [])).toBeNull();
    expect(nextPlateId([1], 1, [1])).toBeNull();
  });
});

it("counts with real plurals", () => {
  expect([waitingText(1), waitingText(2)]).toEqual(["1 placa por revisar", "2 placas por revisar"]);
});

// --- The screen over a stubbed API ---

let plates: DuplicatePlate[];
let writes: { method: string; id: number; body: unknown }[];
let lists: number;
let listAnswer: (() => Response) | undefined;
let writeAnswer: (() => Response | Promise<Response>) | undefined;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderScreen(search = "", permissions = ["duplicates.review"]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const { pathname } = new URL(request.url);
      if (pathname === "/api/auth/me") return json(200, { user: { id: 1, username: "ana" }, permissions });
      if (pathname === "/api/plates") {
        lists += 1;
        return listAnswer?.() ?? json(200, { items: plates });
      }
      const id = Number(pathname.split("/").at(-1));
      const body = request.method === "PATCH" ? ((await request.clone().json()) as Record<string, unknown>) : null;
      writes.push({ method: request.method, id, body });
      const answer = await writeAnswer?.();
      if (answer) return answer;
      const plate = plates.find((item) => item.id === id) ?? flagged(id);
      plates = plates.filter((item) => item.id !== id);
      if (body?.is_possible_duplicate === true) plates = [plate, ...plates];
      return request.method === "DELETE" ? new Response(null, { status: 204 }) : json(200, plate);
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <NuqsTestingAdapter searchParams={search} hasMemory>
          <DuplicatesScreen />
        </NuqsTestingAdapter>
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
  return client;
}

const row = (id: number) => document.querySelector<HTMLElement>(`[data-plate-id="${id}"]`)!;
const button = (name: string) => screen.findByRole("button", { name });

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  plates = [flagged(1), flagged(2, { plate_number: "DEF456", is_voided: true })];
  writes = [];
  lists = 0;
  listAnswer = undefined;
  writeAnswer = undefined;
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the screen", () => {
  it("asks for nothing without duplicates.review", async () => {
    renderScreen("", ["records.view"]);
    expect(await screen.findByRole("heading", { name: "Sin permiso para esta pantalla" })).toBeInTheDocument();
    expect(lists).toBe(0);
  });

  it("shows the queue with its count and the voided mark, and opens nothing by itself", async () => {
    renderScreen();
    expect(await screen.findByText("2 placas por revisar")).toBeInTheDocument();
    expect(within(row(2)).getByText("Anulada")).toBeInTheDocument();
    expect(within(row(1)).queryByText("Anulada")).toBeNull();
    expect(screen.getByText("Elige una placa de la lista")).toBeInTheDocument();
  });

  it("marks a difference with text", async () => {
    plates = [flagged(1, { quantity: 4 })];
    renderScreen("?plate=1");
    expect(await screen.findByRole("rowheader", { name: "Cantidad Diferente" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Tipo" })).toBeInTheDocument();
  });

  it("reaches each of several matches", async () => {
    plates = [flagged(1, { collisions: [collision(7, { city: "CALI" }), collision(8, { city: "BUGA" }), collision(9, { city: "TULUA" })] })];
    renderScreen("?plate=1");
    expect(await screen.findByText("Coincidencia 1 de 3")).toBeInTheDocument();
    const next = await button("Ver la coincidencia siguiente");
    for (const [position, city] of [[1, "CALI"], [2, "BUGA"], [3, "TULUA"]] as const) {
      expect(screen.getByText(`Coincidencia ${position} de 3`)).toBeInTheDocument();
      expect(screen.getByRole("cell", { name: city })).toBeInTheDocument();
      fireEvent.click(next);
    }
    expect(screen.getByText("Coincidencia 1 de 3")).toBeInTheDocument();
  });

  it("says when no other plate has the number, with the three actions on", async () => {
    plates = [flagged(1, { collisions: [] })];
    renderScreen("?plate=1");
    expect(await screen.findByText("Ninguna otra placa activa tiene este número.")).toBeInTheDocument();
    for (const name of ["No es duplicado", "Editar", "Eliminar"]) expect(await button(name)).toBeEnabled();
  });

  it("shows the API message when the list fails, and Reintentar asks again", async () => {
    listAnswer = () => json(400, { error: { code: "x", message: "No se pudo leer la lista." } });
    renderScreen();
    expect(await screen.findByText("No se pudo leer la lista.")).toBeInTheDocument();
    listAnswer = undefined;
    fireEvent.click(await button("Reintentar"));
    expect(await screen.findByText("2 placas por revisar")).toBeInTheDocument();
  });

  it("sends one request for repeated presses, with the actions disabled meanwhile", async () => {
    let release: (response: Response) => void = () => {};
    writeAnswer = () => new Promise<Response>((resolve) => (release = resolve));
    renderScreen("?plate=1");
    fireEvent.click(await button("No es duplicado"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Editar" })).toBeDisabled());
    fireEvent.keyDown(window, { key: "n" });
    fireEvent.keyDown(window, { key: "Delete" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(writes).toHaveLength(1);
    writeAnswer = undefined;
    plates = plates.filter((plate) => plate.id !== 1);
    release(json(200, flagged(1)));
    await waitFor(() => expect(row(2)).toHaveFocus());
    expect(writes).toEqual([{ method: "PATCH", id: 1, body: { is_possible_duplicate: false } }]);
  });

  it("moves on after a 404 and says the plate is gone", async () => {
    writeAnswer = () => {
      plates = plates.filter((plate) => plate.id !== 1);
      return json(404, { error: { code: "not_found", message: "No encontrado." } });
    };
    renderScreen("?plate=1");
    fireEvent.click(await button("No es duplicado"));
    expect(await screen.findByText("Placa ABC123 ya no existe. Actualizamos la lista.")).toBeInTheDocument();
    expect(row(2)).toHaveAttribute("aria-current", "true");
  });

  it("keeps the plate open with the message of any other failure", async () => {
    writeAnswer = () => json(403, { error: { code: "forbidden", message: "No tienes permiso para hacer esto." } });
    renderScreen("?plate=1");
    fireEvent.click(await button("Eliminar"));
    fireEvent.click(await button("Eliminar placa"));
    expect(await screen.findByRole("alert")).toHaveTextContent("No tienes permiso para hacer esto.");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(row(1)).toHaveAttribute("aria-current", "true");
  });

  it("keeps the typed values when the plate leaves the list during the edit", async () => {
    const client = renderScreen("?plate=1");
    fireEvent.click(await button("Editar"));
    fireEvent.change(screen.getByLabelText("Cantidad"), { target: { value: "8" } });
    plates = [];
    await client.refetchQueries();
    expect(screen.getByLabelText("Cantidad")).toHaveValue("8");
    fireEvent.click(await button("Guardar cambios"));
    expect(await screen.findByText("Sin posibles duplicados")).toBeInTheDocument();
    expect(writes).toEqual([{ method: "PATCH", id: 1, body: { is_voided: false, quantity: 8 } }]);
  });

  it("shows a toast when Deshacer fails", async () => {
    renderScreen("?plate=1");
    fireEvent.click(await button("No es duplicado"));
    const undo = await button("Deshacer");
    writeAnswer = () => json(403, { error: { code: "forbidden", message: "No tienes permiso para hacer esto." } });
    fireEvent.click(undo);
    expect(await screen.findByText("No tienes permiso para hacer esto.")).toBeInTheDocument();
  });
});
