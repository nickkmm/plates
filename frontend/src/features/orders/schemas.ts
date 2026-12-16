import { z } from "zod";
import type { components } from "@/lib/api/schema";

export type Order = components["schemas"]["OrderOut"];
export type OrderSummary = components["schemas"]["OrderSummaryOut"];
export type OrderCreate = components["schemas"]["OrderCreate"];
export type ExistingOrder = components["schemas"]["ExistingOrderOut"];
export type DuplicatePlate = components["schemas"]["DuplicatePlateOut"];

// The closed vocabularies, equal to app/shared/normalize.py. They are stored
// and shown in capitals, as staff write them.
export const PAYMENT_METHODS = ["EFECTIVO", "TRANSFERENCIA", "CRÉDITO", "OTROS"] as const;
export const RECEIPT_TYPES = ["FACTURA", "RECIBO", "OTROS"] as const;
export const REASONS = ["DETERIORO", "PÉRDIDA", "OTROS"] as const;
export const PLATE_TYPES = [
  "MOTO PARTICULAR",
  "CARRO PARTICULAR",
  "MOTO CARRO PARTICULAR",
  "MOTO CARRO PÚBLICO",
  "CARRO PÚBLICO",
  "REMOLQUE",
  "ORNAMENTAL",
] as const;
export type PlateType = (typeof PLATE_TYPES)[number];

const existingOrderSchema = z.object({
  id: z.number(),
  order_number: z.string(),
  order_date: z.string(),
  customer: z.string(),
});

// What the 409s of POST /api/orders carry beside their message (ApiError.details).
export const orderNumberConflictSchema = z.object({ orders: z.array(existingOrderSchema).min(1) });
export const duplicatePlatesSchema = z.object({
  plates: z.array(z.object({ plate_number: z.string(), orders: z.array(existingOrderSchema) })).min(1),
});

/** The order's page, still the Flask one. */
export function orderHref(id: number): string {
  return `/records/${id}`;
}

export function plateCountText(count: number): string {
  return count === 1 ? "1 placa" : `${count} placas`;
}
