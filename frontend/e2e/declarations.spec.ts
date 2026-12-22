import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

// The declarations review on next dev, with the session and /api/declarations
// stubbed by an in-memory store that applies the reviews like the API.
// Behind the proxy it is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the declarations spec stubs the API and runs on next dev only");

type Patch = { id: number; body: Record<string, unknown> };

// A 1x1 PNG for the signature and the photos.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");

const PERSON = {
  name: "MARIA LOPEZ", document_type: "CC", document_number: "1020304050", address: "CRA 1 # 2-3",
  neighborhood: "CENTRO", municipality: "PALMIRA", phone: "3001112233", email: "",
};

function card(id: number, number: number, extra: Record<string, unknown> = {}) {
  return {
    id, number, reason: "DETERIORO", plate_quantity: 1, plate_number: `ABC12${number}`, transit_license: `L-${id}`,
    engine_number: null, chassis_number: null, vehicle_type: "CARRO PARTICULAR", registered_in: "PALMIRA",
    vehicle_brand: "MAZDA", owner_relation: "DUEÑO", owner: PERSON, review_flags: [] as string[], flag_details: [],
    plates_lost: false, can_reassign: false, customer: null, ownership_card: null,
    photos: { front: `/api/declarations/${Math.floor(id / 10)}/cards/${id}/front`, back: null, used_plates: null },
    ...extra,
  };
}

function declaration(id: number, stage: string, extra: Record<string, unknown> = {}) {
  return {
    id, status: stage === "to_review" ? "pending_review" : stage === "rejected" ? "rejected" : "approved", stage,
    acting_as: "PROPIETARIO", created_at: "2026-12-14T15:31:00Z", review_flags: [] as string[],
    accepted_data_policy_at: "2026-12-14T15:31:00Z", accepts_marketing: null,
    declarant: { ...PERSON, name: `DECLARANTE ${id}` }, gestor: null, review_note: null as string | null,
    reviewed_at: null as string | null, reviewed_by: null as string | null, cards: [card(id * 10 + 1, 1)],
    files: { signature: `/api/declarations/${id}/files/signature`, notarized_pdf: null, id_front: null, id_back: null },
    pdf_url: null as string | null, photos_zip_url: null, plate_total: 1,
    notarization: { needed: false, received: false, received_at: null, received_by: null }, attended_order: null,
    ...extra,
  };
}

type Declaration = ReturnType<typeof declaration>;

function summary(d: Declaration) {
  return {
    id: d.id, stage: d.stage, status: d.status, acting_as: d.acting_as, created_at: d.created_at,
    declarant: { name: d.declarant.name, document_type: d.declarant.document_type, document_number: d.declarant.document_number },
    review_flags: d.review_flags,
    cards: {
      card_count: d.cards.length, plate_total: d.plate_total, plates: d.cards.map((c) => c.plate_number),
      plate_types: d.cards.map((c) => c.vehicle_type), reasons: [{ reason: "DETERIORO", count: d.cards.length }],
      has_loss: false, flagged_numbers: d.cards.filter((c) => c.review_flags.length > 0).map((c) => c.number),
    },
    attended_order: d.attended_order,
  };
}

async function signIn(page: Page) {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: { id: 1, username: "ana", roles: ["point_of_sale"] }, permissions: ["declarations.review"] } }),
  );
  await page.route("**/api/auth/refresh", (route) =>
    route.fulfill({ status: 401, json: { error: { code: "not_authenticated", message: "Inicia sesión." } } }),
  );
}

// Every PATCH is recorded in `patches`.
async function stubDeclarations(page: Page) {
  const store = new Map<number, Declaration>([
    [1, declaration(1, "to_review", { review_flags: ["card_other_owner"], cards: [card(11, 1, { review_flags: ["card_other_owner"], can_reassign: true, flag_details: [{ flag: "card_other_owner", title: "La tarjeta ya existe a nombre de otro cliente", lines: ["Placa ABC121, a nombre de OTRO DUENO."] }] })] })],
    [2, declaration(2, "to_review")],
    [3, declaration(3, "ready", { pdf_url: "/api/declarations/3/pdf" })],
  ]);
  const patches: Patch[] = [];
  await page.route("**/api/declarations**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/declarations") {
      const stage = url.searchParams.get("stage") ?? "to_review";
      const all = [...store.values()];
      const count = (s: string) => all.filter((d) => d.stage === s).length;
      return route.fulfill({
        json: {
          items: all.filter((d) => stage === "all" || d.stage === stage).map(summary),
          counts: { to_review: count("to_review"), awaiting_notarization: 0, ready: count("ready"), attended: 0, rejected: count("rejected"), all: all.length },
        },
      });
    }
    const match = url.pathname.match(/^\/api\/declarations\/(\d+)$/);
    if (!match) return route.fulfill({ contentType: "image/png", body: PNG });
    const id = Number(match[1]);
    const current = store.get(id)!;
    if (request.method() !== "PATCH") return route.fulfill({ json: current });
    const body = request.postDataJSON() as Record<string, unknown>;
    patches.push({ id, body });
    if (id === 2 && body.status === "approved" && !body.customer_choices) {
      return route.fulfill({
        status: 409,
        json: {
          error: {
            code: "customer_document_exists", message: "Este documento ya es de otro cliente.",
            person: { name: "MARIA LOPEZ", document_number: "1020304050" }, customers: [{ id: 12, name: "MARIA LOPEZ RUIZ", company: null }],
          },
        },
      });
    }
    const approved = body.status === "approved";
    const next = { ...current, status: approved ? "approved" : "rejected", stage: approved ? "ready" : "rejected", review_note: (body.note as string) ?? null, reviewed_by: "ana", reviewed_at: "2026-12-15T14:00:00Z" };
    store.set(id, next);
    return route.fulfill({ json: next });
  });
  return patches;
}

function row(page: Page, id: number) {
  return page.locator(`[data-declaration-id="${id}"]`);
}

test("A approves the open declaration and opens the next pending one", async ({ page }) => {
  await signIn(page);
  const patches = await stubDeclarations(page);
  await page.goto("/declarations");

  await row(page, 1).click();
  await expect(page.getByRole("heading", { name: "Declaración #1" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Reasignar esta tarjeta/ }).click();
  await page.getByLabel("Nota (opcional)").fill("revisada en mostrador");
  await page.getByRole("heading", { name: "Declaración #1" }).click();
  await page.keyboard.press("a");

  await expect(page.getByRole("heading", { name: "Declaración #2" })).toBeVisible();
  await expect(page).toHaveURL(/declaration=2/);
  expect(patches).toEqual([{ id: 1, body: { status: "approved", note: "revisada en mostrador", reassign_card_ids: [11] } }]);
  await expect(page.getByText("Declaración #1 aprobada")).toBeVisible();
});

test("R asks the reason, refuses a blank one and rejects", async ({ page }) => {
  await signIn(page);
  const patches = await stubDeclarations(page);
  await page.goto("/declarations?declaration=2");
  await expect(page.getByRole("heading", { name: "Declaración #2" })).toBeVisible();

  await page.keyboard.press("r");
  const dialog = page.getByRole("dialog", { name: "Rechazar la declaración #2" });
  await expect(dialog.getByLabel("Motivo del rechazo")).toBeFocused();
  await dialog.getByRole("button", { name: "Rechazar declaración" }).click();
  await expect(dialog.getByText("Escribe una nota explicando el rechazo.")).toBeVisible();
  expect(patches).toEqual([]);

  await dialog.getByLabel("Motivo del rechazo").fill("datos falsos");
  await dialog.getByRole("button", { name: "Rechazar declaración" }).click();
  await expect(dialog).toHaveCount(0);
  expect(patches).toEqual([{ id: 2, body: { status: "rejected", note: "datos falsos" } }]);
  await expect(page.getByRole("heading", { name: "Declaración #1" })).toBeVisible();
});

for (const [button, customerName] of [["Usar este cliente: MARIA LOPEZ RUIZ", "MARIA LOPEZ RUIZ"], ["Crear cliente nuevo", null]] as const) {
  test(`a repeated document is settled with "${button}"`, async ({ page }) => {
    await signIn(page);
    const patches = await stubDeclarations(page);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/declarations?declaration=2");
    await page.getByRole("button", { name: "Aprobar" }).click();

    const dialog = page.getByRole("alertdialog", { name: "Este documento ya es de otro cliente" });
    await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
    expect((await new AxeBuilder({ page }).include("[role=alertdialog]").analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Declaración #2" })).toBeVisible();

    await page.getByRole("button", { name: "Aprobar" }).click();
    await dialog.getByRole("button", { name: button }).click();
    await expect(page.getByText("Declaración #2 aprobada")).toBeVisible();
    expect(patches.at(-1)!.body.customer_choices).toEqual([
      { name: "MARIA LOPEZ", document_number: "1020304050", customer_name: customerName, parent_customer_id: null },
    ]);
  });
}

test("Crear pedido opens the point of sale with the declaration", async ({ page }) => {
  await signIn(page);
  await stubDeclarations(page);
  await page.goto("/declarations?stage=ready&declaration=3");

  const create = page.getByRole("link", { name: "Crear pedido" });
  await expect(create).toHaveAttribute("href", "/orders/new?declaration_id=3");
  await create.click();
  await expect(page).toHaveURL(/\/orders\/new/);
});

test("at 375 px the list and the detail never scroll sideways", async ({ page }) => {
  await signIn(page);
  await stubDeclarations(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/declarations");
  await expect(row(page, 1)).toBeVisible();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);

  await row(page, 1).press("Enter");
  await expect(page.getByRole("heading", { name: "Declaración #1" })).toBeVisible();
  await expect(page.getByLabel("Declaración abierta")).toBeFocused();
  await expect(row(page, 1)).toBeHidden();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Volver a la lista" }).click();
  await expect(row(page, 1)).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`the list and the open declaration have no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await signIn(page);
      await stubDeclarations(page);
      await page.goto("/declarations?declaration=1");
      await expect(page.getByRole("heading", { name: "Declaración #1" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      await page.goto("/declarations?stage=ready&declaration=3");
      await expect(page.getByRole("link", { name: "Crear pedido" })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}
