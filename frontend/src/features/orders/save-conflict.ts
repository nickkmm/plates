import { findField } from "@/features/orders/field-id";
import type { OrderDraft } from "@/features/orders/draft-schema";
import {
  customerDocumentConflictSchema,
  type DuplicatePlate,
  duplicatePlatesSchema,
  type ExistingOrder,
  orderNumberConflictSchema,
  type SameDocumentCustomer,
} from "@/features/orders/schemas";
import { type DraftErrors, lineKey } from "@/features/orders/validate-draft";
import type { ApiError } from "@/lib/api/errors";

/** A refusal the user can confirm. */
export type SaveConflict =
  | { kind: "customer"; customers: SameDocumentCustomer[] }
  | { kind: "order_number"; orders: ExistingOrder[] }
  | { kind: "plates"; plates: DuplicatePlate[] };

/** The 409 the dialogs can answer, or null for any other error. */
export function conflictOf(error: ApiError): SaveConflict | null {
  if (error.code === "customer_document_exists") {
    const result = customerDocumentConflictSchema.safeParse(error.details);
    return result.success ? { kind: "customer", customers: result.data.customers } : null;
  }
  if (error.code === "order_number_exists") {
    const result = orderNumberConflictSchema.safeParse(error.details);
    return result.success ? { kind: "order_number", orders: result.data.orders } : null;
  }
  if (error.code === "duplicate_plates") {
    const result = duplicatePlatesSchema.safeParse(error.details);
    return result.success ? { kind: "plates", plates: result.data.plates } : null;
  }
  return null;
}

// "lines.1.city" names the position in the request; the screen names a line by its id.
function localKey(key: string, lines: OrderDraft["lines"]): string {
  const [, index, field] = /^lines\.(\d+)\.(\w+)$/.exec(key) ?? [];
  const line = index === undefined ? undefined : lines[Number(index)];
  return line ? lineKey(line.id, field) : key;
}

/** The API's field messages split into the ones a field on screen can show and the rest. */
export function placeFieldErrors(fields: Readonly<Record<string, string>>, draft: OrderDraft) {
  const errors: Record<string, string> = {};
  const unplaced: string[] = [];
  for (const [apiKey, message] of Object.entries(fields)) {
    const key = localKey(apiKey, draft.lines);
    if (findField(key)) errors[key] = message;
    else unplaced.push(message);
  }
  return { errors: errors as DraftErrors, banner: unplaced.length > 0 ? unplaced.join(" ") : null };
}
