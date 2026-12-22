import { z } from "zod";
import { PLATE_TYPES } from "@/lib/plate-values";
import type { components } from "@/lib/api/schema";
import { formatDate, formatNumber, formatPlate, normalizePlate } from "@/lib/format";

/** A flagged plate with its order and the active plates with its number. */
export type DuplicatePlate = components["schemas"]["ReviewPlateOut"];
export type CollidingPlate = components["schemas"]["CollidingPlateOut"];
export type DuplicatePlateList = components["schemas"]["ReviewPlateList"];
export type PlateEdit = components["schemas"]["PlateEdit"];

/** "1 placa por revisar", "4 placas por revisar". */
export function waitingText(count: number): string {
  return `${formatNumber(count)} ${count === 1 ? "placa" : "placas"} por revisar`;
}

/** "Placa ABC123", "Placa sin número": a plate inside a sentence. */
export function plateName(plate: Pick<CollidingPlate, "plate_number">): string {
  return plate.plate_number ? `Placa ${formatPlate(plate.plate_number)}` : "Placa sin número";
}

// --- The comparison ---

export const MISSING = "Sin dato";

export type PlateFact = { key: string; label: string; value: string };
export type ComparedFact = PlateFact & { match: string; differs: boolean };

const text = (value: string | null) => value?.trim() || MISSING;

/** The compared fields of a plate, as shown. */
export function plateFacts(plate: CollidingPlate): PlateFact[] {
  return [
    { key: "type", label: "Tipo", value: text(plate.plate_type) },
    { key: "quantity", label: "Cantidad", value: formatNumber(plate.quantity) },
    { key: "city", label: "Ciudad", value: text(plate.city) },
    { key: "order", label: "Pedido", value: text(plate.order.order_number) },
    { key: "date", label: "Fecha", value: formatDate(plate.order.order_date) },
    { key: "customer", label: "Cliente", value: text(plate.order.customer) },
  ];
}

/** Each field of the flagged plate beside the match's; a missing value compares like any other. */
export function comparePlates(plate: CollidingPlate, match: CollidingPlate): ComparedFact[] {
  const others = plateFacts(match);
  return plateFacts(plate).map((fact, index) => ({
    ...fact,
    match: others[index].value,
    differs: fact.value !== others[index].value,
  }));
}

// --- The queue ---

/**
 * The plate to open once `resolved` left the queue: the first one after it in
 * `shown` (the ids on screen when the action started) still in `left`, else
 * the first one left, else null.
 */
export function nextPlateId(shown: readonly number[], resolved: number, left: readonly number[]): number | null {
  const rest = left.filter((id) => id !== resolved);
  const after = shown.slice(shown.indexOf(resolved) + 1);
  return after.find((id) => rest.includes(id)) ?? rest[0] ?? null;
}

// --- The edit form ---

// MAX_QUANTITY in app/orders/service.py.
export const MAX_QUANTITY = 100_000;
export const QUANTITY_MESSAGE = "Escribe un número entero de 0 a 100.000.";
export const TYPE_MESSAGE = "Elige el tipo de placa.";

/** The plate types to choose from, with the stored one when it is an old type. */
export function typeOptions(stored: string): string[] {
  const types: string[] = [...PLATE_TYPES];
  return stored && !types.includes(stored) ? [...types, stored] : types;
}

export const plateEditSchema = z.object({
  plate_type: z.string().min(1, TYPE_MESSAGE),
  plate_number: z.string(),
  quantity: z
    .string()
    .trim()
    .refine((value) => /^\d+$/.test(value) && Number(value) <= MAX_QUANTITY, QUANTITY_MESSAGE),
  is_voided: z.boolean(),
});
export type PlateEditValues = z.infer<typeof plateEditSchema>;
export const PLATE_EDIT_FIELDS = ["plate_type", "plate_number", "quantity", "is_voided"] as const;

export function toEditValues(plate: CollidingPlate): PlateEditValues {
  return {
    plate_type: plate.plate_type,
    plate_number: plate.plate_number ?? "",
    quantity: String(plate.quantity),
    is_voided: plate.is_voided,
  };
}

/**
 * The PATCH body: is_voided always, so saving without changes still takes the
 * plate out of the queue, and only the other fields that changed, so an old
 * stored type or number is never checked again. A cleared number is null.
 */
export function toEditBody(values: PlateEditValues, plate: CollidingPlate): PlateEdit {
  const number = normalizePlate(values.plate_number);
  return {
    is_voided: values.is_voided,
    ...(values.plate_type !== plate.plate_type && { plate_type: values.plate_type }),
    ...(number !== normalizePlate(plate.plate_number ?? "") && { plate_number: number || null }),
    ...(Number(values.quantity) !== plate.quantity && { quantity: Number(values.quantity) }),
  };
}
