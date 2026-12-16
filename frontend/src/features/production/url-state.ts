import { createSerializer, parseAsBoolean, parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs/server";
import { PRODUCTION_STATUS_LABELS, PRODUCTION_STATUSES, type ProductionOrderFilters } from "@/features/production/schemas";
import { type DateRange, yesterdayRange } from "@/lib/dates";

// From nuqs/server, as the feature's index.ts (also read by server pages)
// exports productionUrl: "nuqs" itself only runs in client modules.

// /production's URL state: the view (board or list), the search, the
// customer, the delivery-date range, one status or the overdue orders (what
// Inicio links to), the wall display and the open order panel. Filters apply
// to both views, so a reload or a shared link restores the same screen.
export const PRODUCTION_URL_STATE = {
  view: parseAsStringLiteral(["board", "list"] as const).withDefault("board"),
  q: parseAsString.withDefault(""),
  customer: parseAsString.withDefault(""),
  from: parseAsString,
  to: parseAsString,
  status: parseAsStringLiteral(PRODUCTION_STATUSES),
  overdue: parseAsBoolean.withDefault(false),
  display: parseAsStringLiteral(["wall"] as const),
  order: parseAsInteger,
};

/** A /production URL with these params; defaults are left out. */
export const productionUrl = createSerializer(PRODUCTION_URL_STATE);

type LinkedFilter = { status: string | null; overdue: boolean };

const UNDELIVERED = PRODUCTION_STATUSES.filter((status) => status !== "delivered").join(",");

/**
 * The API's status and delivery dates for the URL's filters. Overdue, which
 * wins over a status, is undelivered with a delivery date before `today`; with
 * a range too, the earlier end applies.
 */
export function statusAndDateFilters(
  { status, overdue }: LinkedFilter,
  range: DateRange | null,
  today: string,
): Pick<ProductionOrderFilters, "status" | "delivery_from" | "delivery_to"> {
  if (!overdue) return { status: status ?? undefined, delivery_from: range?.from, delivery_to: range?.to };
  const yesterday = yesterdayRange(today).to;
  return {
    status: UNDELIVERED,
    delivery_from: range?.from,
    delivery_to: range && range.to < yesterday ? range.to : yesterday,
  };
}

/** The active status or overdue filter in words, or null with neither. */
export function linkedFilterLabel({ status, overdue }: LinkedFilter): string | null {
  if (overdue) return "Entregas vencidas";
  return status ? `Estado: ${PRODUCTION_STATUS_LABELS[status]}` : null;
}
