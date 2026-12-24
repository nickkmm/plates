import { z } from "zod";
import { CUSTOMER_TYPES, DOCUMENT_RELATIONS, DOCUMENT_TYPES } from "@/features/customers";
import { REASONS, RECEIPT_TYPES } from "@/features/orders/schemas";
import { PAYMENT_METHODS, PLATE_TYPES } from "@/lib/plate-values";

export const LINE_TYPES = ["placa", "rango", "reposicion", "anulada_orden", "placa_anulada", "muestra"] as const;
export type LineType = (typeof LINE_TYPES)[number];

// An empty select is "", never null.
function choice<const Values extends readonly [string, ...string[]]>(values: Values) {
  return z.union([z.literal(""), z.enum(values)]);
}

const headerSchema = z.object({
  order_number: z.string(),
  // null until the user picks one: the order is then dated the day it is saved.
  order_date: z.string().nullable(),
  payment_method: choice(PAYMENT_METHODS),
  receipt_type: choice(RECEIPT_TYPES),
  receipt_number: z.string(),
  tracking_number: z.string(),
  client_order_number: z.string(),
  delivery_date: z.string(),
  payment_date: z.string(),
  dispatched_by: z.string(),
  received_by: z.string(),
  notes: z.string(),
});

const customerFieldsSchema = z.object({
  type: choice(CUSTOMER_TYPES),
  document_type: choice(DOCUMENT_TYPES),
  document_number: z.string(),
  document_relation: choice(DOCUMENT_RELATIONS),
  phone: z.string(),
  email: z.string(),
  address: z.string(),
  neighborhood: z.string(),
  municipality: z.string(),
});

const draftParentSchema = z.object({ id: z.number().int(), name: z.string(), has_document: z.boolean() });

// "existing" holds only what was typed to complete the stored customer: the
// stored values themselves stay in TanStack Query.
const customerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none"), name: z.literal(""), fields: customerFieldsSchema }),
  z.object({ kind: z.literal("existing"), id: z.number().int(), name: z.string(), fields: customerFieldsSchema }),
  z.object({
    kind: z.literal("new"),
    name: z.string(),
    parent: draftParentSchema.nullable().default(null),
    fields: customerFieldsSchema,
  }),
]);

const lineSchema = z.object({
  id: z.number().int(),
  line_type: z.enum(LINE_TYPES),
  // Blank when a pedido or a declaration didn't say: the save asks for it.
  plate_type: choice(PLATE_TYPES),
  plate_number: z.string(),
  plate_to: z.string(),
  quantity: z.string(),
  city: z.string(),
  // COLOMBIA put there by the screen, not typed.
  city_suggested: z.boolean(),
  reason: choice(REASONS),
  vehicle_brand: z.string(),
  // Read only once price_edited: until then the price is the current tariff.
  unit_price: z.number().int().nonnegative().nullable(),
  price_edited: z.boolean(),
});

// Where the draft was filled from. A declaration's plates are the ones the
// order attends, so they are no duplicates.
const sourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({ kind: z.literal("file") }),
  z.object({ kind: z.literal("declaration"), id: z.number().int(), exempt_plates: z.array(z.string()) }),
  z.object({ kind: z.literal("customer_pedido"), id: z.number().int(), number: z.string() }),
]);

// The order being typed, exactly as it is kept in localStorage.
export const orderDraftSchema = z.object({
  source: sourceSchema,
  header: headerSchema,
  customer: customerSchema,
  lines: z.array(lineSchema).min(1),
  next_line_id: z.number().int(),
});

export type OrderDraft = z.infer<typeof orderDraftSchema>;
export type DraftHeader = z.infer<typeof headerSchema>;
export type DraftCustomer = z.infer<typeof customerSchema>;
export type DraftParent = z.infer<typeof draftParentSchema>;
export type CustomerFields = z.infer<typeof customerFieldsSchema>;
export type CustomerField = keyof CustomerFields;
export type DraftLine = z.infer<typeof lineSchema>;
export type DraftSource = z.infer<typeof sourceSchema>;

export const CUSTOMER_FIELDS = Object.keys(customerFieldsSchema.shape) as CustomerField[];

export const EMPTY_CUSTOMER_FIELDS: CustomerFields = {
  type: "",
  document_type: "",
  document_number: "",
  document_relation: "",
  phone: "",
  email: "",
  address: "",
  neighborhood: "",
  municipality: "",
};

export const IMPLICIT_CITY = "COLOMBIA";

/** A new line, as the point of sale starts it: one MOTO PARTICULAR plate. */
export function createLine(id: number): DraftLine {
  return {
    id,
    line_type: "placa",
    plate_type: "MOTO PARTICULAR",
    plate_number: "",
    plate_to: "",
    quantity: "1",
    city: IMPLICIT_CITY,
    city_suggested: true,
    reason: "",
    vehicle_brand: "",
    unit_price: null,
    price_edited: false,
  };
}

export function createDraft(): OrderDraft {
  return {
    source: { kind: "none" },
    header: {
      order_number: "",
      order_date: null,
      payment_method: "",
      receipt_type: "",
      receipt_number: "",
      tracking_number: "",
      client_order_number: "",
      delivery_date: "",
      payment_date: "",
      dispatched_by: "",
      received_by: "",
      notes: "",
    },
    customer: { kind: "none", name: "", fields: EMPTY_CUSTOMER_FIELDS },
    lines: [createLine(1)],
    next_line_id: 2,
  };
}

/** Nothing typed or loaded yet: there is nothing to keep or to lose. */
export function isBlankDraft(draft: OrderDraft): boolean {
  const blank = createDraft();
  return (
    draft.lines.length === 1 &&
    JSON.stringify([draft.source, draft.header, draft.customer, { ...draft.lines[0], id: 1 }]) ===
      JSON.stringify([blank.source, blank.header, blank.customer, blank.lines[0]])
  );
}
