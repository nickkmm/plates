import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { validatePlate } from "@/features/orders/line-rules";
import { type Order, type OrderPlate } from "@/features/orders/schemas";
import { PLATE_TYPES, type PlateType } from "@/lib/plate-values";
import type { components } from "@/lib/api/schema";

// The edit of a saved order in the /orders panel: the form's values, their
// checks (the ones of app/orders/service.py update_order that the screen can
// make), and the PUT /api/orders/{id} body built from them.

export type OrderUpdate = components["schemas"]["OrderUpdate"];
export type OrderLineUpdate = components["schemas"]["OrderLineUpdate"];

// MAX_QUANTITY in app/orders/service.py.
const MAX_QUANTITY = 100_000;
export const TYPE_MESSAGE = "Elige el tipo de placa.";
export const QUANTITY_MESSAGE = "Escribe un número entero de 0 a 100.000.";

/** The optional text fields of the header, sent as null when blank. */
export const OPTIONAL_HEADER_FIELDS = [
  "receipt_type",
  "receipt_number",
  "payment_method",
  "payment_date",
  "tracking_number",
  "client_order_number",
  "delivery_date",
  "dispatched_by",
  "received_by",
  "notes",
] as const;

/** Every header field, in the order they have on the screen. */
export const HEADER_FIELDS = ["order_date", "order_number", "requested_by", "is_voided", ...OPTIONAL_HEADER_FIELDS] as const;

/** The fields of a plate row, in the order they have on the screen. */
export const LINE_FIELDS = [
  "plate_type",
  "quantity",
  "plate_number",
  "plate_to",
  "city",
  "reason",
  "vehicle_brand",
  "is_plate_annulled",
  "unit_price",
] as const;

function isPlateType(value: string): value is PlateType {
  return (PLATE_TYPES as readonly string[]).includes(value);
}

const lineSchema = z
  .object({
    /** The saved plate it edits; null on a new row. */
    id: z.number().nullable(),
    plate_type: z.string(),
    plate_number: z.string(),
    plate_to: z.string(),
    city: z.string(),
    quantity: z.string(),
    reason: z.string(),
    vehicle_brand: z.string(),
    is_plate_annulled: z.boolean(),
    /** Editable on a new row only; a saved row shows its stored price. */
    unit_price: z.number().nullable(),
    // Read-only facts of the saved plate, shown beside its fields.
    card_transit_license: z.string().nullable(),
    is_batch_replacement: z.boolean(),
  })
  .superRefine((line, context) => {
    if (!line.plate_type) context.addIssue({ code: "custom", path: ["plate_type"], message: TYPE_MESSAGE });
    const quantity = line.quantity.trim();
    if (!/^\d+$/.test(quantity) || Number(quantity) > MAX_QUANTITY) {
      context.addIssue({ code: "custom", path: ["quantity"], message: QUANTITY_MESSAGE });
    }
    // An old stored type has no format to check.
    if (!isPlateType(line.plate_type)) return;
    for (const field of ["plate_number", "plate_to"] as const) {
      const message = line[field] ? validatePlate(line[field], line.plate_type) : null;
      if (message) context.addIssue({ code: "custom", path: [field], message });
    }
  });

export type EditLine = z.infer<typeof lineSchema>;

/** The form's checks; the order date can't be after `today` (Bogota). */
export function orderEditSchema(today: string) {
  return z.object({
    order_date: z
      .string()
      .refine((value) => value !== "", "Elige la fecha del pedido.")
      .refine((value) => value === "" || value <= today, "La fecha no puede ser posterior a hoy."),
    order_number: z.string().refine((value) => value.trim() !== "", "Escribe el número del pedido."),
    requested_by: z.string().refine((value) => value.trim() !== "", "Escribe quién solicita el pedido."),
    is_voided: z.boolean(),
    receipt_type: z.string(),
    receipt_number: z.string(),
    payment_method: z.string(),
    payment_date: z.string(),
    tracking_number: z.string(),
    client_order_number: z.string(),
    delivery_date: z.string(),
    dispatched_by: z.string(),
    received_by: z.string(),
    notes: z.string(),
    lines: z.array(lineSchema),
  });
}

export type OrderEditValues = z.infer<ReturnType<typeof orderEditSchema>>;

function editLine(plate: OrderPlate): EditLine {
  return {
    id: plate.id,
    plate_type: plate.plate_type,
    plate_number: plate.plate_number ?? "",
    plate_to: plate.plate_to ?? "",
    city: plate.city ?? "",
    quantity: String(plate.quantity),
    reason: plate.reason ?? "",
    vehicle_brand: plate.vehicle_brand ?? "",
    is_plate_annulled: plate.is_plate_annulled,
    unit_price: plate.unit_price,
    card_transit_license: plate.card_transit_license,
    is_batch_replacement: plate.is_batch_replacement,
  };
}

/** The form prefilled from the saved order. */
export function toEditValues(order: Order): OrderEditValues {
  const optional = Object.fromEntries(OPTIONAL_HEADER_FIELDS.map((field) => [field, order[field] ?? ""])) as Record<
    (typeof OPTIONAL_HEADER_FIELDS)[number],
    string
  >;
  return {
    order_date: order.order_date,
    order_number: order.order_number,
    requested_by: order.requested_by,
    is_voided: order.is_voided,
    ...optional,
    lines: order.plates.map(editLine),
  };
}

/** The row *Agregar placa* appends: no type yet, one plate. */
export function newLine(extra: Partial<EditLine> = {}): EditLine {
  return {
    id: null,
    plate_type: "",
    plate_number: "",
    plate_to: "",
    city: "",
    quantity: "1",
    reason: "",
    vehicle_brand: "",
    is_plate_annulled: false,
    unit_price: null,
    card_transit_license: null,
    is_batch_replacement: false,
    ...extra,
  };
}

/** A saved reposición batch of more than one plate offers to split it. */
export function splitCount(line: EditLine): number | null {
  const quantity = Number(line.quantity.trim());
  return line.id !== null && line.is_batch_replacement && Number.isInteger(quantity) && quantity > 1 ? quantity : null;
}

/**
 * A reposición batch of N plates as N rows of one: the first keeps the saved
 * plate, the others are new rows with its type, city, motivo, marca, annulled
 * flag and unit price (so the order total does not change) and no number yet.
 */
export function splitBatchLine(line: EditLine): EditLine[] {
  const count = splitCount(line);
  if (count === null) return [line];
  const copy = newLine({
    plate_type: line.plate_type,
    city: line.city,
    reason: line.reason,
    vehicle_brand: line.vehicle_brand,
    is_plate_annulled: line.is_plate_annulled,
    unit_price: line.unit_price,
  });
  return [{ ...line, quantity: "1" }, ...Array.from({ length: count - 1 }, () => ({ ...copy }))];
}

const blankToNull = (value: string) => value.trim() || null;

// A saved row carries its id and never a price: it keeps its own. A new row
// has no id and carries its Valor, or null to take the current tariff.
function toLineUpdate(line: EditLine): OrderLineUpdate {
  return {
    id: line.id,
    plate_type: blankToNull(line.plate_type),
    plate_number: blankToNull(line.plate_number),
    plate_to: blankToNull(line.plate_to),
    city: blankToNull(line.city),
    quantity: Number(line.quantity.trim()),
    reason: blankToNull(line.reason),
    vehicle_brand: blankToNull(line.vehicle_brand),
    is_plate_annulled: line.is_plate_annulled,
    unit_price: line.id === null ? line.unit_price : null,
  };
}

/** The PUT body: the whole order, blank optional fields as null, the rows in screen order. */
export function toOrderUpdate(values: OrderEditValues): OrderUpdate {
  return {
    order_date: values.order_date,
    order_number: values.order_number.trim(),
    requested_by: values.requested_by.trim(),
    is_voided: values.is_voided,
    receipt_type: blankToNull(values.receipt_type),
    receipt_number: blankToNull(values.receipt_number),
    payment_method: blankToNull(values.payment_method),
    payment_date: blankToNull(values.payment_date),
    tracking_number: blankToNull(values.tracking_number),
    client_order_number: blankToNull(values.client_order_number),
    delivery_date: blankToNull(values.delivery_date),
    dispatched_by: blankToNull(values.dispatched_by),
    received_by: blankToNull(values.received_by),
    notes: blankToNull(values.notes),
    lines: values.lines.map(toLineUpdate),
  };
}

/** A form field: a header field or `lines.<i>.<field>`. */
export type EditFieldPath = (typeof HEADER_FIELDS)[number] | `lines.${number}.${(typeof LINE_FIELDS)[number]}`;

function fieldPathOf(key: string, lineCount: number): EditFieldPath | null {
  if ((HEADER_FIELDS as readonly string[]).includes(key)) return key as EditFieldPath;
  const [, index, field] = /^lines\.(\d+)\.(\w+)$/.exec(key) ?? [];
  if (index === undefined || Number(index) >= lineCount || !(LINE_FIELDS as readonly string[]).includes(field)) {
    return null;
  }
  return key as EditFieldPath;
}

/**
 * The API's field messages split into the ones a field on screen shows (the
 * PUT sends the rows in screen order, so `lines.<i>` is row i) and the rest,
 * joined for the top banner (`lines.<i>.id`, say).
 */
export function placeEditErrors(fields: Readonly<Record<string, string>>, lineCount: number) {
  const placed: [EditFieldPath, string][] = [];
  const unplaced: string[] = [];
  for (const [key, message] of Object.entries(fields)) {
    const path = fieldPathOf(key, lineCount);
    if (path) placed.push([path, message]);
    else unplaced.push(message);
  }
  return { placed: sortPaths(placed, lineCount), banner: unplaced.length > 0 ? unplaced.join(" ") : null };
}

function screenOrder(lineCount: number): EditFieldPath[] {
  const lines = Array.from({ length: lineCount }, (_, index) =>
    LINE_FIELDS.map((field): EditFieldPath => `lines.${index}.${field}`),
  );
  return [...HEADER_FIELDS, ...lines.flat()];
}

function sortPaths(placed: [EditFieldPath, string][], lineCount: number): [EditFieldPath, string][] {
  const order = screenOrder(lineCount);
  return [...placed].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
}

/** The id of a field's control in the form `formId`. */
export function editFieldId(formId: string, path: EditFieldPath): string {
  return `${formId}-${path.replaceAll(".", "-")}`;
}

/** The plate types to choose from, with the stored one when it is an old type. */
export function plateTypeOptions(current: string): string[] {
  const types: string[] = [...PLATE_TYPES];
  return current && !types.includes(current) ? [...types, current] : types;
}

/** The first field with an error, in screen order, for the focus. */
export function firstInvalidField(errors: FieldErrors<OrderEditValues>, lineCount: number): EditFieldPath | null {
  return (
    screenOrder(lineCount).find((path) => {
      const [head, index, field] = path.split(".");
      if (index === undefined) return Boolean(errors[head as keyof OrderEditValues]);
      const line = errors.lines?.[Number(index)];
      return Boolean(line?.[field as keyof EditLine]);
    }) ?? null
  );
}

/** The confirmation of *Eliminar pedido*, with the order's plate count (the sum of quantities). */
export function deleteDescription(orderNumber: string, plateCount: number): string {
  if (plateCount === 0) return `Se eliminará el pedido ${orderNumber}. No tiene placas.`;
  if (plateCount === 1) return `Se eliminará el pedido ${orderNumber} con su placa.`;
  return `Se eliminará el pedido ${orderNumber} con sus ${plateCount} placas.`;
}
