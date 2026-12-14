import type { ProductionOrderSummary } from "@/features/production/schemas";
import { todayInBogota } from "@/lib/dates";

// Orders for the stories: dates are relative to today in Bogota, so the
// overdue and today badges stay true whenever Storybook runs.
export const TODAY = todayInBogota();

export function dayFromToday(days: number): string {
  const date = new Date(`${TODAY}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function storyOrder(id: number, extra: Partial<ProductionOrderSummary> = {}): ProductionOrderSummary {
  return {
    id,
    order_number: String(8000 + id),
    customer: "TRANSITOS SAS",
    plates: [{ plate_number: "ABC123", plate_type: "CARRO PARTICULAR" }],
    delivery_date: dayFromToday(3),
    has_declaration: false,
    status: "pending",
    status_changed_at: null,
    ...extra,
  };
}

export const MANY_PLATES = [
  { plate_number: "ABC123", plate_type: "CARRO PARTICULAR" },
  { plate_number: "XYZ98D", plate_type: "MOTO PARTICULAR" },
  { plate_number: "TAX123", plate_type: "CARRO PÚBLICO" },
  { plate_number: "R12345", plate_type: "REMOLQUE" },
  { plate_number: null, plate_type: "MOTO PARTICULAR" },
];
