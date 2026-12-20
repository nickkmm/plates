import { z } from "zod";
import type { components } from "@/lib/api/schema";
import { PLATE_TYPES } from "@/lib/plate-values";

export type OpenPedido = components["schemas"]["OpenPedidoOut"];
export type PedidoLine = components["schemas"]["PedidoLineOut"];
export type PedidoLineBody = components["schemas"]["PedidoLineIn"];
export type SentPedido = components["schemas"]["SentPedidoOut"];
export type PortalPedido = components["schemas"]["PortalPedidoOut"];

export const LINE_TYPES = ["placa", "rango"] as const;
export type LineType = (typeof LINE_TYPES)[number];
export const LINE_FIELDS = ["line_type", "plate_type", "plate_number", "plate_to", "quantity", "city"] as const;
export type LineField = (typeof LINE_FIELDS)[number];
export type FieldErrors = Partial<Record<LineField, string>>;

export const QUANTITY_MIN = 1;
export const QUANTITY_MAX = 999;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export const MESSAGES = {
  plateType: "Elige un tipo de placa de la lista.",
  plate: "Escribe la placa.",
  rangeFrom: "Escribe la primera placa del rango.",
  rangeTo: "Escribe la última placa del rango.",
  city: "Elige la ciudad (para las placas que no dependen de una ciudad usa COLOMBIA).",
  quantity: `La cantidad debe ser un número entre ${QUANTITY_MIN} y ${QUANTITY_MAX}.`,
} as const;

export const lineDraftSchema = z.object({
  line_type: z.enum(LINE_TYPES),
  plate_type: z.string(),
  plate_number: z.string(),
  plate_to: z.string(),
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
    quantity: "1",
    city: previous?.city ?? "",
  };
}

export function draftOf(line: PedidoLine): LineDraft {
  return {
    line_type: line.line_type === "rango" ? "rango" : "placa",
    plate_type: line.plate_type,
    plate_number: line.plate_number ?? "",
    plate_to: line.plate_to ?? "",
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
  if (range && !draft.plate_to.trim()) errors.plate_to = MESSAGES.rangeTo;
  if (parseQuantity(draft.quantity) === null) errors.quantity = MESSAGES.quantity;
  if (!draft.city.trim()) errors.city = MESSAGES.city;
  return errors;
}

export function isComplete(draft: LineDraft): boolean {
  return Object.keys(clientErrors(draft)).length === 0;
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

export function sameLine(draft: LineDraft, line: PedidoLine): boolean {
  const stored = draftOf(line);
  return LINE_FIELDS.every((field) => draft[field].trim() === stored[field].trim());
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
