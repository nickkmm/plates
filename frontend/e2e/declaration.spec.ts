import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

// The public declaration form on next dev, for a visitor without a session,
// with its options stubbed. Behind the proxy it is skipped, like the shell spec.
test.skip(Boolean(process.env.E2E_BASE_URL), "the declaration spec stubs the API and runs on next dev only");
test.use({ viewport: { width: 375, height: 740 } });

const DRAFT_KEY = "declaration.draft";
const FORM_TOKEN = "stubbed-form-token";
const UNAVAILABLE = "El formulario no está disponible por ahora. Acércate al mostrador de INGSE.";
const NOT_SENT = "Tu declaración no se ha enviado";

const OPTIONS = {
  form_token: FORM_TOKEN,
  turnstile_site_key: "",
  document_types: ["NIT", "CÉDULA", "CÉDULA DE EXTRANJERÍA", "OTROS"],
  reasons: ["DETERIORO", "PÉRDIDA"],
  vehicle_types: [
    "MOTO PARTICULAR",
    "CARRO PARTICULAR",
    "MOTO CARRO PARTICULAR",
    "MOTO CARRO PÚBLICO",
    "CARRO PÚBLICO",
    "REMOLQUE",
  ],
  max_plates_by_type: {
    "MOTO PARTICULAR": 1,
    "CARRO PARTICULAR": 2,
    "MOTO CARRO PARTICULAR": 1,
    "MOTO CARRO PÚBLICO": 1,
    "CARRO PÚBLICO": 2,
    REMOLQUE: 1,
  },
  max_cards: 30,
  data_policy: {
    title: "AUTORIZACIÓN DE TRATAMIENTO DE DATOS PERSONALES",
    paragraph_1: "En cumplimiento de la Ley 1581 de 2012, quien suscribe autoriza a INGENIERÍA DE SEÑALIZACIÓN S.A.S.",
    paragraph_2_parts: [
      "El titular puede conocer sus datos a través del correo ",
      "datos@example.com",
      ". La Política está disponible en ",
      "https://example.com/politica",
      ". Los datos se conservarán el tiempo que exija la ley.",
    ],
  },
  marketing: {
    statement: "autorizo el envío de información comercial y ofertas.",
    choice_yes: "SI",
    choice_no: "NO",
  },
};

const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const next = (page: Page) => page.getByRole("button", { name: "Siguiente" }).click();
const card = (page: Page, number: number) => page.getByRole("region", { name: `Tarjeta de propiedad ${number}` });
const policy = (page: Page) => page.getByRole("checkbox", { name: /Autorizo el tratamiento/ });
const draft = (page: Page) => page.evaluate((key) => window.localStorage.getItem(key), DRAFT_KEY);

async function choose(scope: Page | Locator, page: Page, label: string, option: string) {
  await scope.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function open(page: Page) {
  await page.goto("/declaration");
  // The first visit waits for next dev to compile the route.
  await expect(heading(page, "Datos")).toBeVisible({ timeout: 20_000 });
}

async function answerConsents(page: Page) {
  await policy(page).click();
  // Its error, when there was one, leaves the page and moves the rows below.
  await expect(policy(page)).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("radio", { name: "NO" }).click();
}

async function fillData(page: Page) {
  await page.getByRole("radio", { name: "Poseedor" }).click();
  await page.getByRole("textbox", { name: "Nombre completo" }).fill("Ana María Ruiz");
  await choose(page, page, "Tipo de documento", "CÉDULA");
  await page.getByRole("textbox", { name: "Número de documento" }).fill("1032456789");
  await page.getByRole("textbox", { name: "Dirección de domicilio" }).fill("Calle 10 # 4-20");
  await page.getByRole("textbox", { name: "Barrio" }).fill("Centro");
  await page.getByRole("textbox", { name: "Municipio" }).fill("Palmira");
  await page.getByRole("textbox", { name: "Teléfono" }).fill("3001234567");
  await answerConsents(page);
}

async function fillCard(page: Page, number: number, vehicleType: string, plate: string) {
  const scope = card(page, number);
  await choose(scope, page, "Tipo de vehículo", vehicleType);
  await scope.getByRole("textbox", { name: "Placa" }).fill(plate);
  await scope.getByRole("textbox", { name: "Licencia de tránsito No." }).fill(`1001234${number}`);
  await scope.getByRole("textbox", { name: "Matriculado en" }).fill("PALMIRA");
  await scope.getByRole("radio", { name: "Deterioro de las placas" }).click();
}

async function expectNoSidewaysScroll(page: Page) {
  const [scroll, client] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(scroll).toBeLessThanOrEqual(client);
}

let posts: string[];

test.beforeEach(async ({ page }) => {
  posts = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/public/declarations")) posts.push(request.url());
  });
  const refused = { status: 401, json: { error: { code: "not_authenticated", message: "Inicia sesión." } } };
  await page.route("**/api/auth/me", (route) => route.fulfill(refused));
  await page.route("**/api/auth/refresh", (route) => route.fulfill(refused));
  await page.route("**/api/public/declaration-form", (route) => route.fulfill({ json: OPTIONS }));
});

test("a visitor without a session stays on the form", async ({ page }) => {
  const refused = page.waitForResponse("**/api/auth/refresh");
  await open(page);
  await refused;
  // Long enough for a redirect to have happened.
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/declaration$/);
  await expect(heading(page, "Datos")).toBeVisible();
  await expect(page.getByText("Paso 1 de 5")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Datos" })).toHaveAttribute("aria-current", "step");
  await expect(page.getByRole("link", { name: "datos@example.com" })).toHaveAttribute("href", "mailto:datos@example.com");
});

test("a reload restores what was typed, and neither the consents nor the token are saved", async ({ page }) => {
  await open(page);
  await fillData(page);
  await next(page);
  await fillCard(page, 1, "CARRO PARTICULAR", "ABC123");
  await page.getByRole("button", { name: "Agregar tarjeta de propiedad" }).click();
  await fillCard(page, 2, "MOTO PARTICULAR", "KWD91G");
  await expect(page.getByRole("status", { name: "Total de placas a fabricar" })).toHaveText("3");

  const saved = await draft(page);
  expect(saved).toContain("Ana María Ruiz");
  expect(saved).toContain("ABC123");
  expect(saved).toContain("KWD91G");
  expect(saved).not.toContain(FORM_TOKEN);
  expect(saved).not.toMatch(/accept|consent|marketing|policy/);

  await page.reload();
  await expect(heading(page, "Datos")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Poseedor" })).toBeChecked();
  await expect(page.getByRole("textbox", { name: "Nombre completo" })).toHaveValue("Ana María Ruiz");
  await expect(page.getByRole("combobox", { name: "Tipo de documento" })).toHaveText("CÉDULA");
  await expect(policy(page)).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "SÍ" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "NO" })).not.toBeChecked();

  await answerConsents(page);
  await next(page);
  await expect(card(page, 1).getByRole("textbox", { name: "Placa" })).toHaveValue("ABC123");
  await expect(card(page, 1).getByRole("combobox", { name: "Cantidad de placas" })).toHaveText("2");
  await expect(card(page, 2).getByRole("textbox", { name: "Placa" })).toHaveValue("KWD91G");
});

test("a wrong plate keeps the step; a right one ends where nothing was sent", async ({ page }) => {
  await open(page);
  await fillData(page);
  await next(page);
  await expect(heading(page, "Vehículos")).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await fillCard(page, 1, "CARRO PARTICULAR", "AB12");
  const plate = page.getByRole("textbox", { name: "Placa" });
  await expect(plate).toHaveAccessibleDescription("Escribe la placa con 3 letras y 3 números, por ejemplo HMF922.");
  await next(page);
  await expect(plate).toBeFocused();
  await expect(heading(page, "Vehículos")).toBeVisible();

  await plate.fill("ABC123");
  await next(page);
  await expect(heading(page, NOT_SENT)).toBeFocused();
  await expect(
    page.getByText("Las fotos, la firma y el envío todavía no están disponibles en esta página."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Siguiente" })).toHaveCount(0);
  expect(posts).toEqual([]);

  await page.getByRole("button", { name: "Atrás" }).click();
  await expect(plate).toHaveValue("ABC123");
});

test("Siguiente on an empty form marks every required field and focuses the first", async ({ page }) => {
  await open(page);
  await next(page);

  const required = {
    "Nombre completo": "Escribe tu nombre completo.",
    "Número de documento": "Escribe tu número de documento.",
    "Dirección de domicilio": "Escribe tu dirección de domicilio.",
    Barrio: "Escribe tu barrio.",
    Municipio: "Escribe tu municipio.",
    Teléfono: "Escribe tu teléfono.",
  };
  for (const [name, message] of Object.entries(required)) {
    await expect(page.getByRole("textbox", { name })).toHaveAccessibleDescription(message);
  }
  await expect(page.getByRole("combobox", { name: "Tipo de documento" })).toHaveAccessibleDescription(
    "Elige el tipo de documento.",
  );
  await expect(page.getByRole("radiogroup", { name: "Calidad en la que actúas" })).toHaveAccessibleDescription(
    "Elige si eres propietario o poseedor.",
  );
  await expect(policy(page)).toHaveAccessibleDescription("Autoriza el tratamiento de tus datos para continuar.");
  await expect(page.getByRole("radiogroup", { name: /información comercial/ })).toHaveAccessibleDescription("Elige SÍ o NO.");
  await expect(page.getByRole("textbox", { name: /Correo electrónico/ })).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("radio", { name: /^Propietario/ })).toBeFocused();

  // A fixed field loses its error at once, before it is left.
  const name = page.getByRole("textbox", { name: "Nombre completo" });
  await name.fill("Ana");
  await expect(name).toBeFocused();
  await expect(page.getByText("Escribe tu nombre completo.")).toHaveCount(0);
  await expect(page.getByText("Escribe tu barrio.")).toBeVisible();
});

test("a focused field and its error stay clear of the buttons at the bottom", async ({ page }) => {
  await open(page);
  await page.getByRole("radio", { name: "Poseedor" }).click();
  await page.getByRole("textbox", { name: "Nombre completo" }).fill("Ana María Ruiz");
  await choose(page, page, "Tipo de documento", "CÉDULA");
  await page.getByRole("textbox", { name: "Número de documento" }).fill("1032456789");
  await page.getByRole("textbox", { name: "Dirección de domicilio" }).fill("Calle 10");
  await page.getByRole("textbox", { name: "Barrio" }).fill("Centro");
  await page.getByRole("textbox", { name: "Municipio" }).fill("Palmira");
  await page.evaluate(() => window.scrollTo(0, 0));
  await next(page);

  await expect(page.getByRole("textbox", { name: "Teléfono" })).toBeFocused();
  const error = (await page.getByText("Escribe tu teléfono.").boundingBox())!;
  const button = (await page.getByRole("button", { name: "Siguiente" }).boundingBox())!;
  expect(error.y + error.height).toBeLessThanOrEqual(button.y);
});

test("Atrás keeps the data and the consents", async ({ page }) => {
  await open(page);
  await fillData(page);
  await expect(page.getByRole("button", { name: "Atrás" })).toHaveCount(0);
  await next(page);
  await expect(heading(page, "Vehículos")).toBeVisible();
  await page.getByRole("button", { name: "Atrás" }).click();

  await expect(heading(page, "Datos")).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Nombre completo" })).toHaveValue("Ana María Ruiz");
  await expect(page.getByRole("textbox", { name: "Teléfono" })).toHaveValue("3001234567");
  await expect(policy(page)).toBeChecked();
  await expect(page.getByRole("radio", { name: "NO" })).toBeChecked();
});

test("Borrar mis datos asks first, then empties the form and the device", async ({ page }) => {
  await open(page);
  await fillData(page);
  await next(page);
  const erase = page.getByRole("button", { name: "Borrar mis datos" });
  await erase.click();
  const dialog = page.getByRole("alertdialog", { name: "¿Borrar los datos de tu declaración?" });
  await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(heading(page, "Vehículos")).toBeVisible();
  expect(await draft(page)).toContain("Ana María Ruiz");

  await erase.click();
  await dialog.getByRole("button", { name: "Borrar mis datos" }).click();
  await expect(heading(page, "Datos")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nombre completo" })).toHaveValue("");
  await expect(page.getByRole("radio", { name: "Poseedor" })).not.toBeChecked();
  await expect(policy(page)).not.toBeChecked();
  expect(await draft(page)).toBeNull();

  await page.reload();
  await expect(page.getByRole("textbox", { name: "Nombre completo" })).toHaveValue("");
  expect(await draft(page)).toBeNull();
});

test("a form that is off shows the API's message and is not asked for again", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/public/declaration-form", (route) => {
    calls++;
    return route.fulfill({ status: 503, json: { error: { code: "unavailable", message: UNAVAILABLE } } });
  });
  await page.goto("/declaration");
  await expect(page.getByText(UNAVAILABLE)).toBeVisible();
  await expect(page.getByRole("button", { name: "Siguiente" })).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(calls).toBe(1);
});

test("a failed load offers Reintentar, which loads the form", async ({ page }) => {
  let healthy = false;
  await page.route("**/api/public/declaration-form", (route) =>
    healthy ? route.fulfill({ json: OPTIONS }) : route.fulfill({ status: 500, body: "" }),
  );
  await page.goto("/declaration");
  const retry = page.getByRole("button", { name: "Reintentar" });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  healthy = true;
  await retry.click();
  await expect(heading(page, "Datos")).toBeVisible();
});

test("a later refetch that fails leaves the form and what was typed", async ({ page }) => {
  await open(page);
  await page.getByRole("textbox", { name: "Nombre completo" }).fill("Ana");
  await page.route("**/api/public/declaration-form", (route) =>
    route.fulfill({ status: 503, json: { error: { code: "unavailable", message: UNAVAILABLE } } }),
  );
  const refetched = page.waitForResponse("**/api/public/declaration-form");
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await refetched;
  await page.waitForTimeout(300);
  await expect(page.getByRole("textbox", { name: "Nombre completo" })).toHaveValue("Ana");
  await expect(page.getByText(UNAVAILABLE)).toHaveCount(0);
});

for (const width of [320, 375]) {
  test(`every step label fits in its own column at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await open(page);
    const steps = page.getByRole("list", { name: "Pasos de la declaración" }).getByRole("listitem");
    await expect(steps).toHaveCount(5);
    const overflowing = await steps.evaluateAll((items) =>
      items
        .filter((item) => {
          const text = document.createRange();
          text.selectNodeContents(item);
          return text.getBoundingClientRect().right > item.getBoundingClientRect().right + 0.5;
        })
        .map((item) => item.textContent),
    );
    expect(overflowing).toEqual([]);
    await expectNoSidewaysScroll(page);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test(`Datos and Vehículos have no accessibility violations nor sideways scroll in ${colorScheme}`, async ({ page }) => {
      const scan = async () => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await open(page);
      await expectNoSidewaysScroll(page);
      await scan();
      await next(page);
      await expect(page.getByText("Escribe tu nombre completo.")).toBeVisible();
      await scan();

      await fillData(page);
      await next(page);
      await expect(heading(page, "Vehículos")).toBeVisible();
      await expectNoSidewaysScroll(page);
      await scan();
      await next(page);
      await expect(page.getByText("Escribe la placa.")).toBeVisible();
      await expectNoSidewaysScroll(page);
      await scan();
    });
  });
}
