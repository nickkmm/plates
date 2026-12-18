import { type DraftLine, IMPLICIT_CITY, type LineType } from "@/features/orders/draft-schema";
import type { PlateType } from "@/features/orders/schemas";
import { normalizePlate } from "@/lib/format";

// The plate line rules of app/orders/service.py (_build_rows) and
// app/shared/normalize.py, so the screen says what the save would.

export const LINE_TYPE_LABELS: Record<LineType, string> = {
  placa: "Placa",
  rango: "Rango",
  reposicion: "Reposición",
  anulada_orden: "Pedido anulado",
  placa_anulada: "Placa anulada",
  muestra: "Muestra",
};

// PLATE_PATTERNS and _PLATE_DESC.
const CAR = { pattern: /^[A-Z]{3}\d{3}$/, description: "3 letras y 3 números (ej. HMF922)", example: "AAA000" };
const MOTO_CARRO = { pattern: /^\d{3}[A-Z]{3}$/, description: "3 números y 3 letras (ej. 923NAA)", example: "000AAA" };
const PLATE_FORMATS: Record<PlateType, { pattern: RegExp; description: string; example: string }> = {
  "MOTO PARTICULAR": {
    pattern: /^[A-Z]{3}\d{2}[A-Z]?$/,
    description: "3 letras y 2 números, con o sin 1 letra al final (ej. KWD91G o KWD91)",
    example: "AAA00A",
  },
  "CARRO PARTICULAR": CAR,
  "CARRO PÚBLICO": CAR,
  "MOTO CARRO PARTICULAR": MOTO_CARRO,
  "MOTO CARRO PÚBLICO": MOTO_CARRO,
  REMOLQUE: { pattern: /^[RS]\d{5}$/, description: "R o S y 5 números (ej. R12345)", example: "R00000" },
  ORNAMENTAL: CAR,
};

/** The format shown in an empty plate field; none until the plate type is chosen. */
export function plateExample(plateType: PlateType | ""): string {
  return plateType ? PLATE_FORMATS[plateType].example : "";
}

/** validate_plate's message for a typed number, or null when it fits its type (or there is no type yet). */
export function validatePlate(value: string, plateType: PlateType | ""): string | null {
  if (!plateType) return null;
  const { pattern, description } = PLATE_FORMATS[plateType];
  return pattern.test(value) ? null : `La placa '${value}' no tiene el formato de ${plateType}: ${description}.`;
}

export function takesPlate(type: LineType): boolean {
  return type !== "reposicion" && type !== "anulada_orden";
}

export function takesRangeEnd(type: LineType): boolean {
  return type === "rango";
}

/** A sample carries any text; every other number follows its type's format. */
export function checksPlateFormat(type: LineType): boolean {
  return type !== "muestra";
}

export function requiresCity(type: LineType): boolean {
  return type !== "anulada_orden";
}

/** A voided order and an annulled plate are never charged. */
export function isCharged(type: LineType): boolean {
  return type !== "anulada_orden" && type !== "placa_anulada";
}

// _CITY_SPECIFIC_TYPES: the other types are nationwide. A line with no type
// yet gets no suggested city either.
export function isCitySpecific(plateType: PlateType | ""): boolean {
  return plateType === "" || plateType === "CARRO PARTICULAR" || plateType === "CARRO PÚBLICO";
}

/** A blank city of a nationwide type becomes an editable COLOMBIA. */
export function suggestCity(line: DraftLine): DraftLine {
  if (isCitySpecific(line.plate_type) || line.city.trim()) return line;
  return { ...line, city: IMPLICIT_CITY, city_suggested: true };
}

/** The line with another type, without the plate fields that type doesn't take. */
export function withLineType(line: DraftLine, type: LineType): DraftLine {
  const plate = checksPlateFormat(type) ? normalizePlate(line.plate_number) : line.plate_number;
  const next = {
    ...line,
    line_type: type,
    plate_number: takesPlate(type) ? plate : "",
    plate_to: takesRangeEnd(type) ? line.plate_to : "",
  };
  return requiresCity(type) ? suggestCity(next) : next;
}

/** The line with another plate type: its tariff replaces the price when there is one. */
export function withPlateType(line: DraftLine, type: PlateType, hasTariff: boolean): DraftLine {
  const next = { ...line, plate_type: type };
  if (hasTariff) Object.assign(next, { unit_price: null, price_edited: false });
  if (isCitySpecific(type) && line.city_suggested) return { ...next, city: "", city_suggested: false };
  return suggestCity(next);
}

// is_real_plate: samples and internal markers repeat without being duplicates.
const NON_PLATES = new Set(["MUESTRA", "MUESTRAS", "INGSE", "KWP"]);

export function isRealPlate(value: string): boolean {
  const plate = value.trim().toUpperCase();
  return plate !== "" && !NON_PLATES.has(plate) && !plate.startsWith("S/");
}

/** The number the save looks for among the saved plates (a range's first one), or null. */
export function plateToLookUp(line: DraftLine): string | null {
  if (!takesPlate(line.line_type) || !isRealPlate(line.plate_number)) return null;
  if (checksPlateFormat(line.line_type) && validatePlate(line.plate_number, line.plate_type)) return null;
  return line.plate_number.trim().toUpperCase();
}

/** The plate numbers typed on more than one line of this order. */
export function repeatedPlates(lines: readonly DraftLine[]): ReadonlySet<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const line of lines) {
    const plate = plateToLookUp(line);
    if (plate === null) continue;
    if (seen.has(plate)) repeated.add(plate);
    seen.add(plate);
  }
  return repeated;
}
