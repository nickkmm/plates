import { z } from "zod";
import { countRange, takesTwoPlates } from "@/features/portal/plate-range";
import type { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { PLATE_TYPES } from "@/lib/plate-values";

export type OpenPedido = components["schemas"]["OpenPedidoOut"];
export type PedidoLine = components["schemas"]["PedidoLineOut"];
export type PedidoLineBody = components["schemas"]["PedidoLineIn"];
export type SentPedido = components["schemas"]["SentPedidoOut"];
export type PortalPedido = components["schemas"]["PortalPedidoOut"];
export type PortalPedidoDetail = components["schemas"]["PortalPedidoDetailOut"];

export const RETURNED = "returned";

export function isNotEditable(error: ApiError): boolean {
  return error.code === "pedido_not_editable";
}

export function isGone(error: ApiError): boolean {
  return error.status === 404;
}

export const LINE_TYPES = ["placa", "rango"] as const;
export type LineType = (typeof LINE_TYPES)[number];
export const LINE_FIELDS = ["line_type", "plate_type", "plate_number", "plate_to", "plates_per_number", "quantity", "city"] as const;
export type LineField = (typeof LINE_FIELDS)[number];
export type FieldErrors = Partial<Record<LineField, string>>;

export const PLATES_PER_NUMBER = ["1", "2"] as const;
export const QUANTITY_MIN = 1;
export const QUANTITY_MAX = 999;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export const MESSAGES = {
  plateType: "Elige un tipo de placa de la lista.",
  plate: "Escribe la placa.",
  rangeFrom: "Escribe la primera placa del rango.",
  rangeTo: "Escribe la última placa del rango.",
  rangeReversed: "La última placa del rango debe ir después de la primera.",
  rangeSeries: "Las dos placas del rango deben terminar en las mismas letras. Divide el rango en varias líneas.",
  city: "Elige la ciudad. Si la placa no lleva ciudad, elige COLOMBIA.",
  quantity: `La cantidad debe ser un número entre ${QUANTITY_MIN} y ${QUANTITY_MAX}.`,
} as const;

export const lineDraftSchema = z.object({
  line_type: z.enum(LINE_TYPES),
  plate_type: z.string(),
  plate_number: z.string(),
  plate_to: z.string(),
  plates_per_number: z.enum(PLATES_PER_NUMBER),
  quantity: z.string(),
  city: z.string(),
});
export type LineDraft = z.infer<typeof lineDraftSchema>;

export function emptyDraft(previous?: LineDraft): LineDraft {
  return {
    line_type: previous?.line_type ?? "placa",
    plate_type: previous?.plate_type ?? "",
    plate_number: "",
    plate_to: "",
    plates_per_number: previous?.plates_per_number ?? "2",
    quantity: previous?.line_type === "rango" ? "" : "1",
    city: previous?.city ?? "",
  };
}

function platesPerNumber(draft: Pick<LineDraft, "plate_type" | "plates_per_number">): number {
  return takesTwoPlates(draft.plate_type) ? Number(draft.plates_per_number) : 1;
}

function rangeQuantity(draft: LineDraft): string {
  const range = countRange(draft.plate_type, draft.plate_number, draft.plate_to);
  return "count" in range ? String(range.count * platesPerNumber(draft)) : "";
}

export function changeField(draft: LineDraft, field: LineField, value: string): LineDraft {
  const next = { ...draft, [field]: value };
  if (next.line_type === "rango") return { ...next, quantity: rangeQuantity(next) };
  return field === "line_type" ? { ...next, quantity: String(QUANTITY_MIN) } : next;
}

function storedPlatesPerNumber(line: PedidoLine): LineDraft["plates_per_number"] {
  const range = countRange(line.plate_type, line.plate_number ?? "", line.plate_to ?? "");
  return "count" in range && range.count === line.quantity ? "1" : "2";
}

function rangeError(draft: LineDraft): string | undefined {
  if (!draft.plate_to.trim()) return MESSAGES.rangeTo;
  const range = countRange(draft.plate_type, draft.plate_number, draft.plate_to);
  if ("problem" in range) {
    if (range.problem === "reversed") return MESSAGES.rangeReversed;
    return range.problem === "series" ? MESSAGES.rangeSeries : undefined;
  }
  const quantity = range.count * platesPerNumber(draft);
  return quantity > QUANTITY_MAX
    ? `El rango tiene ${quantity} placas y el máximo por línea es ${QUANTITY_MAX}. Divide el rango en varias líneas.`
    : undefined;
}

export function draftOf(line: PedidoLine): LineDraft {
  return {
    line_type: line.line_type === "rango" ? "rango" : "placa",
    plate_type: line.plate_type,
    plate_number: line.plate_number ?? "",
    plate_to: line.plate_to ?? "",
    plates_per_number: storedPlatesPerNumber(line),
    quantity: String(line.quantity),
    city: line.city ?? "",
  };
}

function parseQuantity(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const quantity = Number(value.trim());
  return quantity >= QUANTITY_MIN && quantity <= QUANTITY_MAX ? quantity : null;
}

export function clientErrors(draft: LineDraft): FieldErrors {
  const errors: FieldErrors = {};
  const range = draft.line_type === "rango";
  if (!(PLATE_TYPES as readonly string[]).includes(draft.plate_type)) errors.plate_type = MESSAGES.plateType;
  if (!draft.plate_number.trim()) errors.plate_number = range ? MESSAGES.rangeFrom : MESSAGES.plate;
  const endError = range ? rangeError(draft) : undefined;
  if (endError) errors.plate_to = endError;
  if (!range && parseQuantity(draft.quantity) === null) errors.quantity = MESSAGES.quantity;
  if (!draft.city.trim()) errors.city = MESSAGES.city;
  return errors;
}

export function bodyOf(draft: LineDraft): PedidoLineBody {
  const range = draft.line_type === "rango";
  return {
    line_type: draft.line_type,
    plate_type: draft.plate_type,
    plate_number: draft.plate_number.trim(),
    plate_to: range ? draft.plate_to.trim() : null,
    quantity: parseQuantity(draft.quantity) ?? QUANTITY_MIN,
    city: draft.city.trim() || null,
  };
}

export function sameDraft(draft: LineDraft, other: LineDraft): boolean {
  return LINE_FIELDS.every((field) => draft[field].trim() === other[field].trim());
}

export function focusFirstInvalid(idPrefix: string, errors: FieldErrors): void {
  const field = LINE_FIELDS.find((name) => errors[name]);
  if (field) document.getElementById(`${idPrefix}-${field}`)?.focus();
}

export function saveButtonId(lineId: number): string {
  return `line-${lineId}-save`;
}

export function editButtonId(lineId: number): string {
  return `line-${lineId}-edit`;
}

export function focusSaveButton(lineId: number): boolean {
  const button = document.getElementById(saveButtonId(lineId));
  button?.focus();
  return button !== null;
}

export function focusEditButton(lineId: number): void {
  document.getElementById(editButtonId(lineId))?.focus();
}

export function plateCount(lines: readonly Pick<PedidoLine, "quantity">[]): number {
  return lines.reduce((total, line) => total + line.quantity, 0);
}

export function platesLabel(count: number): string {
  return count === 1 ? "1 placa" : `${count} placas`;
}

export function sendConfirmation(count: number): string {
  return `Vas a enviar ${platesLabel(count)}. Después de enviarlo ya no puedes cambiarlo.`;
}

export function resendConfirmation(number: string, count: number): string {
  return `Vas a enviar otra vez el pedido ${number} con ${platesLabel(count)}. Después de enviarlo ya no puedes cambiarlo.`;
}

export function importedMessage(count: number): string {
  return count === 1 ? "Agregamos 1 placa" : `Agregamos ${count} placas`;
}

export function lineFieldErrors(fields: Readonly<Record<string, string>> | undefined): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of LINE_FIELDS) {
    const message = fields?.[field];
    if (message) errors[field] = message;
  }
  return errors;
}

export function importErrorLines(fields: Readonly<Record<string, string>> | undefined, limit = 3): string[] {
  return Object.entries(fields ?? {})
    .map(([key, message]) => {
      const match = /^lines\.(\d+)\./.exec(key);
      return match ? { row: Number(match[1]) + 1, message } : null;
    })
    .filter((item): item is { row: number; message: string } => item !== null)
    .sort((a, b) => a.row - b.row)
    .slice(0, limit)
    .map(({ row, message }) => `Fila ${row}: ${message}`);
}
