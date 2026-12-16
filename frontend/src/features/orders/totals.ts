import type { DraftLine } from "@/features/orders/draft-schema";
import { isCharged } from "@/features/orders/line-rules";

/** The current price of each plate type that has one. */
export type Tariffs = ReadonlyMap<string, number>;

/** What the Valor field shows: the tariff until someone types a price. */
export function shownPrice(line: DraftLine, tariffs: Tariffs): number | null {
  return line.price_edited ? line.unit_price : (tariffs.get(line.plate_type) ?? null);
}

/** What the save charges per plate: a blank price is saved with the tariff. */
export function chargedPrice(line: DraftLine, tariffs: Tariffs): number | null {
  return shownPrice(line, tariffs) ?? tariffs.get(line.plate_type) ?? null;
}

/** A whole number from 0, or null while the field holds anything else. */
export function parseQuantity(text: string): number | null {
  return /^\d+$/.test(text.trim()) ? Number(text) : null;
}

/** Price times quantity, or null for a line that isn't charged or has no price. */
export function lineAmount(line: DraftLine, tariffs: Tariffs): number | null {
  const price = isCharged(line.line_type) ? chargedPrice(line, tariffs) : null;
  return price === null ? null : price * (parseQuantity(line.quantity) ?? 0);
}

export type DraftTotals = {
  /** The sum of every line's quantity, as the orders list counts "Placas". */
  plateCount: number;
  total: number;
  /** Charged lines with neither a price nor a tariff: they are not in the total. */
  unpricedLines: number;
};

export function draftTotals(lines: readonly DraftLine[], tariffs: Tariffs): DraftTotals {
  const totals: DraftTotals = { plateCount: 0, total: 0, unpricedLines: 0 };
  for (const line of lines) {
    totals.plateCount += parseQuantity(line.quantity) ?? 0;
    const amount = lineAmount(line, tariffs);
    if (amount !== null) totals.total += amount;
    else if (isCharged(line.line_type)) totals.unpricedLines += 1;
  }
  return totals;
}
