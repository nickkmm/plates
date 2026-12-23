import { z } from "zod";
import type { components } from "@/lib/api/schema";

export type ProductionOrder = components["schemas"]["ProductionOrderOut"];
export type ProductionPlate = components["schemas"]["ProductionPlateOut"];
export type ProductionDeclaration = components["schemas"]["ProductionDeclarationOut"];
export type ProductionDeclarationCard = components["schemas"]["ProductionDeclarationCardOut"];
export type ProductionDelivery = components["schemas"]["ProductionDeliveryOut"];
/** One order on the board: its non-voided plates, no order date. */
export type ProductionOrderSummary = components["schemas"]["ProductionOrderSummary"];
export type ProductionPlateSummary = components["schemas"]["ProductionPlateSummary"];

/** GET /api/production-orders filters; delivery_from and delivery_to are YYYY-MM-DD. */
export type ProductionOrderFilters = {
  status?: string;
  customer?: string;
  /** The exact customers id (production_orders.customer_id). */
  customer_id?: number;
  delivery_from?: string;
  delivery_to?: string;
  q?: string;
};

/** The four steps in order: PRODUCTION_STATUSES in app/production/repository.py. */
export const PRODUCTION_STATUSES = ["pending", "in_progress", "ready", "delivered"] as const;
export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

export function isProductionStatus(status: string): status is ProductionStatus {
  return PRODUCTION_STATUSES.some((known) => known === status);
}

// The same labels as PRODUCTION_STATUS_LABELS in app/production/service.py.
export const PRODUCTION_STATUS_LABELS: Record<string, string> = {
  pending: "Por realizar",
  in_progress: "En realización",
  ready: "Lista para entregar",
  delivered: "Entregada",
};

// The forward button of each status. Ready opens the delivery panel instead
// of posting an advance: a delivery needs the recipient's signature.
export const ADVANCE_LABELS: Record<string, string> = {
  pending: "Empezar realización",
  in_progress: "Marcar lista para entregar",
  ready: "Entregar",
};

/** The banner of an order that is no longer ready (a 409, or loaded in another status). */
export function notReadyMessage(status: string): string {
  return `Este pedido ya no está listo para entregar. Estado actual: ${PRODUCTION_STATUS_LABELS[status] ?? status}.`;
}

// MSG_NAME_REQUIRED, MSG_NAME_TOO_LONG and MSG_DOCUMENT_TOO_LONG in app/production/api.py.
export const MAX_RECEIVED_BY_NAME = 120;
export const MAX_RECEIVED_BY_DOCUMENT = 30;
export const NAME_REQUIRED_MESSAGE = "Escribe el nombre de quien recibe.";

export const deliveryFormSchema = z.object({
  receivedByName: z
    .string()
    .trim()
    .min(1, NAME_REQUIRED_MESSAGE)
    .max(MAX_RECEIVED_BY_NAME, `El nombre de quien recibe puede tener hasta ${MAX_RECEIVED_BY_NAME} caracteres.`),
  receivedByDocument: z
    .string()
    .trim()
    .max(MAX_RECEIVED_BY_DOCUMENT, `El documento de quien recibe puede tener hasta ${MAX_RECEIVED_BY_DOCUMENT} caracteres.`),
});

export type DeliveryFormInput = z.input<typeof deliveryFormSchema>;
export type DeliveryFormValues = z.output<typeof deliveryFormSchema>;

/** What the delivery form hands up: the trimmed name and document and the signature PNG. */
export type DeliverySubmission = { name: string; document: string; signature: Blob };
