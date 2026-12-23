import { z } from "zod";
import type { components } from "@/lib/api/schema";
import { formatDate, formatNumber } from "@/lib/format";

export type ReviewCase = components["schemas"]["ReviewCaseOut"];
export type ReviewCaseList = components["schemas"]["ReviewCaseList"];
export type CaseKind = ReviewCase["kind"];
export type CaseOrder = components["schemas"]["CaseOrderOut"];
export type CasePlate = components["schemas"]["CasePlateOut"];
export type CaseCustomer = components["schemas"]["CaseCustomerOut"];
export type CaseChanges = Pick<
  components["schemas"]["ReviewCaseCorrection"],
  "order_number" | "city" | "quantity" | "phone" | "document_number"
>;
export type CaseField = keyof CaseChanges;

export const CASE_LABELS: Record<CaseKind, string> = {
  invalid_order_number: "N.º de pedido inválido",
  repeated_order_number: "N.º de pedido repetido",
  unknown_city: "Ciudad sin identificar",
  plate_quantity: "Cantidad dudosa",
  shared_document: "Documento compartido",
  invalid_phone: "Teléfono incompleto",
};

export const REVIEW_TYPES = ["duplicate", ...(Object.keys(CASE_LABELS) as CaseKind[])] as const;
export type ReviewType = (typeof REVIEW_TYPES)[number];
export const REVIEW_TYPE_LABELS: Record<ReviewType, string> = { duplicate: "Placa duplicada", ...CASE_LABELS };

export const CORRECT_LABELS: Record<CaseKind, string> = {
  invalid_order_number: "Corregir número",
  repeated_order_number: "Corregir número",
  unknown_city: "Corregir ciudad",
  plate_quantity: "Corregir cantidad",
  shared_document: "Corregir documento",
  invalid_phone: "Corregir teléfono",
};

export const CORRECT_FIELDS: Record<CaseKind, readonly CaseField[]> = {
  invalid_order_number: ["order_number"],
  repeated_order_number: ["order_number"],
  unknown_city: ["city"],
  plate_quantity: ["quantity", "city"],
  shared_document: ["document_number"],
  invalid_phone: ["phone"],
};

export function isOrderNumberCase(kind: CaseKind): boolean {
  return kind === "invalid_order_number" || kind === "repeated_order_number";
}

export function isCustomerCase(kind: CaseKind): boolean {
  return kind === "shared_document" || kind === "invalid_phone";
}

export function casesText(count: number): string {
  return `${formatNumber(count)} ${count === 1 ? "caso" : "casos"} por revisar`;
}

export function reviewCounts(plates: number, cases: readonly ReviewCase[]): Partial<Record<ReviewType, number>> {
  const counts: Partial<Record<ReviewType, number>> = { duplicate: plates };
  for (const { kind } of cases) counts[kind] = (counts[kind] ?? 0) + 1;
  return counts;
}

export function caseProblem({ kind, value, orders, customers }: ReviewCase): string {
  switch (kind) {
    case "invalid_order_number":
      return `El pedido quedó con el número «${value}», que no es válido.`;
    case "repeated_order_number":
      return `${formatNumber(orders.length)} pedidos tienen el número ${value}.`;
    case "unknown_city":
      return `La placa dice «${value}» y esa ciudad no está en la lista.`;
    case "plate_quantity":
      return `La placa tiene cantidad ${value} y puede estar mal.`;
    case "shared_document":
      return `${formatNumber(customers.length)} clientes tienen el documento ${value}.`;
    case "invalid_phone":
      return `El teléfono «${value}» no tiene 10 números.`;
  }
}

export function caseSubject({ orders, customers }: ReviewCase): string {
  const names = customers.length > 0 ? customers.map((customer) => customer.name) : orders.map((order) => order.customer);
  return [...new Set(names)].join(", ");
}

export function caseDate({ orders }: ReviewCase): string | null {
  return orders.length > 0 ? formatDate(orders[0].order_date) : null;
}

export function ordersText(count: number): string {
  return `${formatNumber(count)} ${count === 1 ? "pedido" : "pedidos"}`;
}

const KEPT_FIELDS = [
  ["type", "tipo"],
  ["document_number", "documento"],
  ["phone", "teléfono"],
  ["email", "correo"],
  ["municipality", "municipio"],
] as const;

export function lostInMerge(merged: CaseCustomer, kept: CaseCustomer): string[] {
  return KEPT_FIELDS.filter(([field]) => merged[field] && kept[field] && merged[field] !== kept[field]).map(
    ([field, label]) => `${label} ${merged[field]}`,
  );
}

export function mergeDescription(merged: CaseCustomer, kept: CaseCustomer): string {
  const lost = lostInMerge(merged, kept);
  const moved = merged.order_count > 0 ? `${ordersText(merged.order_count)} de ${merged.name} ${merged.order_count === 1 ? "pasa" : "pasan"} a ${kept.name}. ` : "";
  const kept_data = lost.length > 0 ? `Se pierde de ${merged.name}: ${lost.join(", ")}. ` : "";
  return `${moved}${merged.name} se elimina, y su nombre seguirá llevando a ${kept.name}. ${kept_data}No se puede deshacer.`;
}

export function deleteOrderDescription(order: CaseOrder): string {
  const units = order.plates.reduce((sum, plate) => sum + plate.quantity, 0);
  return `Es de ${order.customer}, del ${formatDate(order.order_date)}. Se eliminan también sus placas (${formatNumber(units)} en total). No se puede deshacer.`;
}

export type CorrectionValues = Partial<Record<CaseField, string>>;

const REQUIRED: Record<CaseField, string | null> = {
  order_number: "Escribe el número del pedido.",
  city: "Elige la ciudad de la lista.",
  quantity: "Escribe un número entero de 1 a 100.000.",
  phone: null,
  document_number: null,
};

const wholeNumber = z.string().trim().regex(/^\d{1,6}$/).transform(Number).pipe(z.number().min(1).max(100_000));

export function toChanges(
  fields: readonly CaseField[],
  values: CorrectionValues,
): { changes: CaseChanges } | { errors: CorrectionValues } {
  const changes: CaseChanges = {};
  const errors: CorrectionValues = {};
  for (const field of fields) {
    const text = (values[field] ?? "").trim();
    if (field === "quantity") {
      const quantity = wholeNumber.safeParse(text);
      if (quantity.success) changes.quantity = quantity.data;
      else errors.quantity = REQUIRED.quantity ?? undefined;
      continue;
    }
    const required = REQUIRED[field];
    if (text) changes[field] = text;
    else if (field === "city" && fields.length > 1) continue;
    else if (required) errors[field] = required;
    else changes[field] = null;
  }
  return Object.keys(errors).length > 0 ? { errors } : { changes };
}

export function nextCaseKey(shown: readonly string[], resolved: string, left: readonly string[]): string | null {
  const rest = left.filter((key) => key !== resolved);
  const after = shown.slice(shown.indexOf(resolved) + 1);
  return after.find((key) => rest.includes(key)) ?? rest[0] ?? null;
}
