import { PRODUCTION_STATUSES, type ProductionStatus } from "@/features/production/schemas";

// may_advance, may_undo, next_status and previous_status of
// app/production/service.py, kept equal: the board hides what the API would
// answer 403 to (it still enforces it).
export const MANAGE_PERMISSION = "production.manage";
export const DELIVER_PERMISSION = "production.deliver";

/** production.manage makes every step forward; production.deliver only ready to delivered. */
export function mayAdvance(status: string, permissions: ReadonlySet<string>): boolean {
  if (permissions.has(MANAGE_PERMISSION)) return true;
  return status === "ready" && permissions.has(DELIVER_PERMISSION);
}

/** production.manage undoes every step; production.deliver only a delivery. */
export function mayUndo(status: string, permissions: ReadonlySet<string>): boolean {
  if (permissions.has(MANAGE_PERMISSION)) return true;
  return status === "delivered" && permissions.has(DELIVER_PERMISSION);
}

function indexOf(status: string): number {
  return PRODUCTION_STATUSES.indexOf(status as ProductionStatus);
}

/** The status after `status`; null after delivered or for an unknown one. */
export function nextStatus(status: string): ProductionStatus | null {
  const index = indexOf(status);
  return index >= 0 && index < PRODUCTION_STATUSES.length - 1 ? PRODUCTION_STATUSES[index + 1] : null;
}

/** The status before `status`; null before pending or for an unknown one. */
export function previousStatus(status: string): ProductionStatus | null {
  const index = indexOf(status);
  return index > 0 ? PRODUCTION_STATUSES[index - 1] : null;
}

/** The card may move forward: there is a next step and the user may make it. */
export function canMoveForward(status: string, permissions: ReadonlySet<string>): boolean {
  return nextStatus(status) !== null && mayAdvance(status, permissions);
}

/** The card may move back: there is a previous step and the user may undo it. */
export function canMoveBack(status: string, permissions: ReadonlySet<string>): boolean {
  return previousStatus(status) !== null && mayUndo(status, permissions);
}

export type DeliveryTone = "danger" | "warning" | "neutral";

/** Overdue (before today in Bogota) is danger, today is warning, later is neutral. */
export function deliveryTone(deliveryDate: string, today: string): DeliveryTone {
  if (deliveryDate < today) return "danger";
  return deliveryDate === today ? "warning" : "neutral";
}
