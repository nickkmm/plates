import { z } from "zod";
import type { StatusTone } from "@/components/status-badge";
import type { components } from "@/lib/api/schema";

export type CustomerPedidoList = components["schemas"]["StaffPedidoListOut"];
export type CustomerPedidoSummary = components["schemas"]["StaffPedidoItemOut"];
export type CustomerPedido = components["schemas"]["StaffPedidoDetailOut"];
export type CustomerPedidoLine = components["schemas"]["StaffPedidoLineOut"];
export type PlateOrder = components["schemas"]["StaffPlateOrderOut"];
export type AuditEvent = components["schemas"]["StaffAuditEventOut"];
export type TabCounts = components["schemas"]["StaffPedidoCountsOut"];

export const TABS = ["to_attend", "returned", "attended"] as const;
export type Tab = (typeof TABS)[number];
export const DEFAULT_TAB: Tab = "to_attend";

export const TAB_LABELS: Record<Tab, string> = {
  to_attend: "Por atender",
  returned: "Devueltos",
  attended: "Atendidos",
};

export const EMPTY_MESSAGES: Record<Tab, string> = {
  to_attend: "No hay pedidos por atender",
  returned: "No hay pedidos devueltos",
  attended: "No hay pedidos atendidos",
};

const STATES: Record<string, { label: string; tone: StatusTone }> = {
  to_attend: { label: "Por atender", tone: "warning" },
  returned: { label: "Devuelto", tone: "danger" },
  attended: { label: "Atendido", tone: "info" },
};

export function stateOf(state: string): { label: string; tone: StatusTone } {
  return STATES[state] ?? { label: state, tone: "neutral" };
}

export const UNKNOWN_CUSTOMER = "Cliente sin nombre";

export function lineCountText(count: number): string {
  return count === 1 ? "1 línea" : `${count} líneas`;
}

export function plateCountText(count: number): string {
  return count === 1 ? "1 placa" : `${count} placas`;
}

export function customerDocument(customer: CustomerPedido["customer"]): string {
  return [customer?.document_type, customer?.document_number].filter(Boolean).join(" ");
}

export const RETURN_NOTE_MAX_LENGTH = 1000;

export const returnFormSchema = z.object({
  return_note: z
    .string()
    .trim()
    .min(1, "Escribe qué debe corregir el cliente antes de devolver el pedido.")
    .max(
      RETURN_NOTE_MAX_LENGTH,
      `La nota puede tener hasta ${RETURN_NOTE_MAX_LENGTH} caracteres. Acórtala e inténtalo de nuevo.`,
    ),
});
export type ReturnFormValues = z.infer<typeof returnFormSchema>;
