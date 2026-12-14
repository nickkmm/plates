import { z } from "zod";
import type { components } from "@/lib/api/schema";

export type ProductionOrder = components["schemas"]["ProductionOrderOut"];
export type ProductionPlate = components["schemas"]["ProductionPlateOut"];

export type ProductionOrderFilters = { status?: string; customer?: string; q?: string };

// The same labels as PRODUCTION_STATUS_LABELS in app/production/routes.py.
export const PRODUCTION_STATUS_LABELS: Record<string, string> = {
  pending: "Por realizar",
  in_progress: "En realización",
  ready: "Lista para entregar",
  delivered: "Entregada",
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
