import type { AttentionItem } from "@/features/dashboard/schemas";
import { hourInBogota } from "@/lib/dates";
import { formatDayMonth, formatNumber } from "@/lib/format";

/** "1 pedido", "14 pedidos": the number with its noun. */
export function counted(count: number, singular: string, plural: string): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
}

/** "Buenos días" from 05:00, "Buenas tardes" from 12:00, "Buenas noches" from 19:00, in Bogota. */
export function greeting(now: Date): string {
  const hour = hourInBogota(now);
  if (hour >= 5 && hour < 12) return "Buenos días";
  if (hour >= 12 && hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

export function ordersDifferenceText(difference: number): string {
  if (difference === 0) return "Igual que ayer";
  return `${formatNumber(Math.abs(difference))} ${difference > 0 ? "más" : "menos"} que ayer`;
}

/** The tooltip and accessible name of a bar: "23 placas · 26/11". */
export function platesDayText(count: number, date: string): string {
  return `${counted(count, "placa", "placas")} · ${formatDayMonth(date)}`;
}

const ATTENTION_LABELS: Record<string, [singular: string, plural: string]> = {
  overdue_deliveries: ["Entrega vencida", "Entregas vencidas"],
  declarations_to_review: ["Declaración por revisar", "Declaraciones por revisar"],
  customer_pedidos_to_attend: ["Pedido de cliente por atender", "Pedidos de clientes por atender"],
  possible_duplicates: ["Posible duplicado", "Posibles duplicados"],
  doubtful_data: ["Dato dudoso", "Datos dudosos"],
};

/** An attention item in words, or null for a kind this version doesn't know. */
export function attentionText({ kind, count, category, available }: AttentionItem): string | null {
  if (kind === "low_blanks") return `Lámina ${category} baja: ${formatNumber(available ?? 0)}`;
  const labels = ATTENTION_LABELS[kind];
  return labels ? labels[count === 1 ? 0 : 1] : null;
}

/** Up to two initials of a username: "ana" -> "A", "ana.perez" -> "AP". */
export function initials(username: string): string {
  const words = username.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0].toUpperCase()).join("");
}
