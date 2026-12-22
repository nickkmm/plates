import { z } from "zod";
import type { components } from "@/lib/api/schema";

export type Order = components["schemas"]["OrderOut"];
export type OrderSummary = components["schemas"]["OrderSummaryOut"];
export type OrderCreate = components["schemas"]["OrderCreate"];
export type OrderPlate = components["schemas"]["OrderPlateOut"];
export type OrderCustomer = components["schemas"]["OrderCustomerOut"];
export type OrderEvent = Order["events"][number];
export type OrderDelivery = NonNullable<Order["delivery"]>;
export type OrderDeclaration = Order["declarations"][number];
export type ExistingOrder = components["schemas"]["ExistingOrderOut"];
export type DuplicatePlate = components["schemas"]["DuplicatePlateOut"];
export type ApiOrderDraft = components["schemas"]["OrderDraftOut"];
export type PlateLookup = components["schemas"]["PlateLookupOut"];
export type PlateLookupOrder = PlateLookup["orders"][number];

// The closed vocabularies, equal to app/shared/normalize.py. They are stored
// and shown in capitals, as staff write them.
export const RECEIPT_TYPES = ["FACTURA", "RECIBO", "OTROS"] as const;
export const REASONS = ["DETERIORO", "PÉRDIDA", "OTROS"] as const;

const existingOrderSchema = z.object({
  id: z.number(),
  order_number: z.string(),
  order_date: z.string(),
  customer: z.string(),
});

// What the 409s of POST /api/orders carry beside their message (ApiError.details).
export const orderNumberConflictSchema = z.object({ orders: z.array(existingOrderSchema).min(1) });
// declaration_unusable, of POST /api/orders and POST /api/order-drafts: the order that attended it, if any.
export const declarationUnusableSchema = z.object({
  attended_order: z.object({ id: z.number(), order_number: z.string() }).nullable(),
});
export type AttendedOrder = NonNullable<z.infer<typeof declarationUnusableSchema>["attended_order"]>;
const customerRefSchema = z.object({ id: z.number(), name: z.string() });
const sameDocumentCustomerSchema = customerRefSchema.extend({ company: customerRefSchema.nullable() });
export type SameDocumentCustomer = z.infer<typeof sameDocumentCustomerSchema>;
export const customerDocumentConflictSchema = z.object({ customers: z.array(sameDocumentCustomerSchema).min(1) });
export const duplicatePlatesSchema = z.object({
  plates: z.array(z.object({ plate_number: z.string(), orders: z.array(existingOrderSchema) })).min(1),
});

/** The order's panel on the /orders screen. */
export function orderHref(id: number): string {
  return `/orders?order=${id}`;
}

// GET /api/orders answers at most this many orders when no limit is sent.
export const ORDER_LIST_LIMIT = 50;

// The declaration statuses of app/declarations/service.py.
export const DECLARATION_STATUS_LABELS: Record<string, string> = {
  pending_review: "Pendiente de revisión",
  approved: "Aprobada",
  rejected: "Rechazada",
};

/** The screen's filters as they live in the URL; "" or null is no filter. */
export type OrderFilters = {
  q: string;
  from: string | null;
  to: string | null;
  customer: string;
  company: number | null;
  paymentMethod: string | null;
  status: string | null;
};

/** The GET /api/orders and export query of the filters, in API names; empty values left out. */
export function orderQuery(filters: OrderFilters): Record<string, string> {
  const entries: [string, string | null][] = [
    ["from", filters.from],
    ["to", filters.to],
    ["customer", filters.customer.trim()],
    ["company_id", filters.company === null ? null : String(filters.company)],
    ["payment_method", filters.paymentMethod],
    ["production_status", filters.status],
    ["q", filters.q.trim()],
  ];
  return Object.fromEntries(entries.filter((entry): entry is [string, string] => Boolean(entry[1])));
}

/** The Excel download of the orders the filters keep. */
export function orderExportHref(filters: OrderFilters): string {
  const query = new URLSearchParams(orderQuery(filters)).toString();
  return query ? `/api/orders/export.xlsx?${query}` : "/api/orders/export.xlsx";
}

export function hasOrderFilters(filters: OrderFilters): boolean {
  return Object.keys(orderQuery(filters)).length > 0;
}

export function orderCountText(count: number): string {
  return count === 1 ? "1 pedido" : `${count} pedidos`;
}

export function plateCountText(count: number): string {
  return count === 1 ? "1 placa" : `${count} placas`;
}

/** The line under the list: the count, or that only the newest orders are shown. */
export function orderListSummary(count: number): string {
  if (count >= ORDER_LIST_LIMIT) {
    return `Se muestran los ${ORDER_LIST_LIMIT} pedidos más recientes. Filtra o exporta para ver el resto.`;
  }
  return orderCountText(count);
}

/** The line over the lookup result: "Se revisaron 3 placas de pedido-4130.pdf.", "Se revisó 1 placa de …". */
export function plateLookupSummary(count: number, fileName: string): string {
  return count === 1 ? `Se revisó 1 placa de ${fileName}.` : `Se revisaron ${count} placas de ${fileName}.`;
}

export function orderCustomerText({ customer, company }: OrderSummary): string {
  return company ? `${customer} · ${company}` : customer;
}

export function billingText({ name, document_type, document_number }: OrderCustomer["billing"]): string {
  return [name, [document_type, document_number].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

/** "CÉDULA 1020304050 (DUEÑO)": the parts the customer has. */
export function customerDocumentText(customer: OrderCustomer): string {
  const number = [customer.document_type, customer.document_number].filter(Boolean).join(" ");
  if (!customer.document_relation) return number;
  return number ? `${number} (${customer.document_relation})` : customer.document_relation;
}

/** "FACTURA 123": the receipt type and number the order has. */
export function receiptText(order: Order): string {
  return [order.receipt_type, order.receipt_number].filter(Boolean).join(" ");
}

/** A status change in words: "Pasó de Por realizar a En realización". */
export function eventText(event: OrderEvent, labels: Record<string, string>): string {
  const from = labels[event.from_status] ?? event.from_status;
  const to = labels[event.to_status] ?? event.to_status;
  return `${event.type === "undo" ? "Volvió" : "Pasó"} de ${from} a ${to}`;
}

/** The text badges of a plate's flags, in a fixed order. */
export function plateFlags(plate: OrderPlate): string[] {
  return [
    plate.is_voided && "Anulada",
    plate.is_plate_annulled && "Placa anulada",
    plate.is_batch_replacement && "Reposición",
    plate.is_possible_duplicate && "Posible duplicado",
  ].filter((flag): flag is string => Boolean(flag));
}
