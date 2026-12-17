import { z } from "zod";
import type { components } from "@/lib/api/schema";

export type Declaration = components["schemas"]["DeclarationOut"];
export type DeclarationCard = components["schemas"]["DeclarationCardOut"];
export type DeclarationSummary = components["schemas"]["DeclarationSummaryOut"];
export type DeclarationList = components["schemas"]["DeclarationList"];
export type StageCounts = components["schemas"]["StageCountsOut"];
export type Person = components["schemas"]["PersonOut"];
export type AttendedOrder = components["schemas"]["AttendedOrderOut"];

/** The stage tabs in order: STAGES in app/declarations/repository.py, then "all". */
export const STAGES = ["to_review", "awaiting_notarization", "ready", "attended", "rejected", "all"] as const;
export type Stage = (typeof STAGES)[number];

export const REASONS = ["all", "loss", "deterioration"] as const;
export type Reason = (typeof REASONS)[number];

/** GET /api/declarations filters; the counts ignore reason and q. */
export type DeclarationFilters = { stage: Stage; reason: Reason; q: string };

/** The work queue: the default tab, also read by the sidebar count. */
export const DEFAULT_FILTERS: DeclarationFilters = { stage: "to_review", reason: "all", q: "" };

// The tab labels, as the retired STAGE_FILTERS of app/declarations/routes.py.
export const STAGE_TAB_LABELS: Record<Stage, string> = {
  to_review: "Por revisar",
  awaiting_notarization: "Falta autenticación",
  ready: "Lista para pedido",
  attended: "Atendidas",
  rejected: "Rechazadas",
  all: "Todas",
};

// One declaration's badge (the retired STAGE_LABELS): singular.
export const STAGE_LABELS: Record<string, string> = {
  to_review: "Por revisar",
  awaiting_notarization: "Falta autenticación",
  ready: "Lista para pedido",
  attended: "Atendida",
  rejected: "Rechazada",
};

export const STAGE_TONES: Record<string, "neutral" | "success" | "warning" | "danger" | "info"> = {
  to_review: "warning",
  awaiting_notarization: "danger",
  ready: "success",
  attended: "info",
  rejected: "neutral",
};

export const REASON_LABELS: Record<Reason, string> = {
  all: "Todos",
  loss: "Pérdida",
  deterioration: "Deterioro",
};

// The review flags (FLAG_* in app/declarations/repository.py).
export const FLAG_LABELS: Record<string, string> = {
  plate_made_recently: "Placa reciente",
  card_other_owner: "Tarjeta de otro dueño",
  card_data_mismatch: "Datos no cuadran",
  customer_type_mismatch: "Tipo de cliente",
  customer_document_mismatch: "Documento distinto",
};

/** REASON_LOSS in app/declarations/repository.py. */
export const REASON_LOSS = "PÉRDIDA";

export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? stage;
}

/** A flag's label; an unknown code is shown as is. */
export function flagLabel(code: string): string {
  return FLAG_LABELS[code] ?? code;
}

/** "1 tarjeta", "2 tarjetas". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "2 pérdida, 1 deterioro": the cards per reason, PÉRDIDA first (the API's order). */
export function reasonsText(reasons: readonly { reason: string; count: number }[]): string {
  return reasons.map((r) => `${r.count} ${r.reason.toLowerCase()}`).join(", ");
}

/** "en la tarjeta 2", "en las tarjetas 1 y 3". */
export function flaggedCardsText(numbers: readonly number[]): string {
  if (numbers.length === 1) return `en la tarjeta ${numbers[0]}`;
  return `en las tarjetas ${numbers.slice(0, -1).join(", ")} y ${numbers.at(-1)}`;
}

/**
 * The declaration to open after reviewing `reviewed`: the pending one after it
 * in `queue` (the to_review ids of the list shown when the review started),
 * else the first other one, else null.
 */
export function nextPendingId(queue: readonly number[], reviewed: number): number | null {
  const index = queue.indexOf(reviewed);
  const after = index >= 0 ? queue.slice(index + 1) : [];
  return after[0] ?? queue.find((id) => id !== reviewed) ?? null;
}

// MSG_NOTE_REQUIRED in app/declarations/api.py.
export const NOTE_REQUIRED_MESSAGE = "Escribe una nota explicando el rechazo.";

export const rejectFormSchema = z.object({
  note: z.string().trim().min(1, NOTE_REQUIRED_MESSAGE),
});
export type RejectFormInput = z.input<typeof rejectFormSchema>;
export type RejectFormValues = z.output<typeof rejectFormSchema>;
