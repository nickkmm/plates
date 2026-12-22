import { expect, test, type Locator, type Page } from "@playwright/test";

// The public form for real, against the full stack behind the proxy with
// TURNSTILE_BYPASS=1 and no site key: a customer sends a declaration, then
// staff find it in /declarations. Gated like login.spec.ts.
const { E2E_BASE_URL, E2E_USERNAME, E2E_PASSWORD } = process.env;

test.skip(
  !E2E_BASE_URL || !E2E_USERNAME || !E2E_PASSWORD,
  "needs the compose stack behind the proxy: set E2E_BASE_URL, E2E_USERNAME and E2E_PASSWORD",
);
test.use({ viewport: { width: 375, height: 740 } });

// A 1x1 PNG: a photo the browser can decode and the server accepts.
const PHOTO = {
  name: "foto.png",
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
};

const letters = (count: number) =>
  Array.from({ length: count }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");
const digits = (count: number) => String(Math.floor(Math.random() * 10 ** count)).padStart(count, "0");

const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const next = (page: Page) => page.getByRole("button", { name: "Siguiente" }).click();
const card = (page: Page, number: number) => page.getByRole("region", { name: `Tarjeta de propiedad ${number}` });

async function choose(scope: Page | Locator, page: Page, label: string, option: string) {
  await scope.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function fillCard(page: Page, number: number, vehicleType: string, plate: string) {
  const scope = card(page, number);
  await choose(scope, page, "Tipo de vehículo", vehicleType);
  await scope.getByRole("textbox", { name: "Placa" }).fill(plate);
  await scope.getByRole("textbox", { name: "Licencia de tránsito No." }).fill(`${digits(9)}${number}`);
  await scope.getByRole("combobox", { name: "Matriculado en" }).fill("PALMIRA");
  await scope.getByRole("radio", { name: "Deterioro de las placas" }).click();
}

test("a customer sends a declaration with two cards and staff find it", async ({ page }) => {
  const car = `${letters(3)}${digits(3)}`;
  const motorcycle = `${letters(3)}${digits(2)}${letters(1)}`;
  const name = `Prueba ${letters(8)}`;

  await page.goto("/declaracion");
  await expect(heading(page, "Datos")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("radio", { name: /^Propietario/ }).click();
  await page.getByRole("textbox", { name: "Nombre completo" }).fill(name);
  await choose(page, page, "Tipo de documento", "CÉDULA");
  await page.getByRole("textbox", { name: "Número de documento" }).fill(digits(10));
  await page.getByRole("textbox", { name: "Dirección de domicilio" }).fill("Calle 10 # 4-20");
  await page.getByRole("textbox", { name: "Barrio" }).fill("Centro");
  await page.getByRole("combobox", { name: "Municipio" }).fill("Palmira");
  await page.getByRole("textbox", { name: "Teléfono" }).fill("3001234567");
  await page.getByRole("checkbox", { name: /Autorizo el tratamiento/ }).click();
  await page.getByRole("radio", { name: "NO" }).click();
  await next(page);

  await fillCard(page, 1, "CARRO PARTICULAR", car);
  await page.getByRole("button", { name: "Agregar tarjeta de propiedad" }).click();
  await fillCard(page, 2, "MOTO PARTICULAR", motorcycle);
  await next(page);

  await expect(heading(page, "Fotos")).toBeFocused();
  const inputs = page.locator('input[type="file"]:not([capture])');
  for (let index = 0; index < (await inputs.count()); index++) await inputs.nth(index).setInputFiles(PHOTO);
  await expect(page.getByText(/^Foto lista/)).toHaveCount(8);
  await next(page);

  await expect(heading(page, "Firma")).toBeFocused();
  await page.getByRole("checkbox", { name: /acepto la declaración/ }).click();
  const pad = (await page.getByRole("img", { name: /^Firma del declarante/ }).boundingBox())!;
  await page.mouse.move(pad.x + 20, pad.y + pad.height / 2);
  await page.mouse.down();
  await page.mouse.move(pad.x + pad.width - 20, pad.y + 20, { steps: 8 });
  await page.mouse.up();
  await next(page);

  await expect(heading(page, "Confirmación")).toBeFocused();
  await page.getByRole("button", { name: "Enviar declaración" }).click();
  await expect(heading(page, "Recibimos tu declaración")).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/declaracion$/);

  await page.goto("/login?next=/declarations");
  await page.getByLabel("Usuario").fill(E2E_USERNAME ?? "");
  await page.getByLabel("Contraseña", { exact: true }).fill(E2E_PASSWORD ?? "");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/declarations/);
  // The list shows the declarant and, drawn as plates, the first two plates.
  const row = page.getByRole("button").filter({ hasText: new RegExp(name, "i") });
  await expect(row).toBeVisible({ timeout: 15_000 });
  const plates = (await row.innerText()).replace(/[\s-]/g, "");
  expect(plates).toContain(car);
  expect(plates).toContain(motorcycle);
});
