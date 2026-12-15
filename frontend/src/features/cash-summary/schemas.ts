import type { DateRangePreset } from "@/components/date-range-picker";
import { thisMonthRange, thisWeekRange, todayRange, yesterdayRange, type DateRange } from "@/lib/dates";
import type { components } from "@/lib/api/schema";

export type CashSummary = components["schemas"]["CashSummaryOut"];
export type CashSummaryDay = components["schemas"]["CashSummaryDayOut"];
export type CashSummaryRow = components["schemas"]["CashSummaryRowOut"];
export type PaymentMethodTotal = components["schemas"]["PaymentMethodTotalOut"];
export type MissingPrice = components["schemas"]["MissingPriceOut"];
export type MissingPriceOrder = components["schemas"]["MissingPriceOrderOut"];

/** The range in the URL: blank means today, as in the API. */
export type CashSummaryRangeParams = { from: string; to: string };

export const TOTAL_HELP = "No incluye placas anuladas";

// The range presets, in the order the screen shows them. Hoy is the default:
// choosing it clears the URL instead of writing today's date.
export const RANGE_PRESETS: readonly DateRangePreset[] = [
  { label: "Hoy", range: todayRange },
  { label: "Ayer", range: yesterdayRange },
  { label: "Esta semana", range: thisWeekRange },
  { label: "Este mes", range: thisMonthRange },
];

/** The days the screen asks for: a blank end is today. */
export function effectiveRange({ from, to }: CashSummaryRangeParams, today: string): DateRange {
  return { from: from || today, to: to || today };
}

/** The label of the first preset equal to the range, or null for a custom one. */
export function activePreset(range: DateRange, today: string): string | null {
  const match = RANGE_PRESETS.find((preset) => {
    const candidate = preset.range(today);
    return candidate.from === range.from && candidate.to === range.to;
  });
  return match?.label ?? null;
}

/** "1 placa sin precio no está en el total.", with a real plural. */
export function missingPriceText(count: number): string {
  return count === 1
    ? "1 placa sin precio no está en el total."
    : `${count} placas sin precio no están en el total.`;
}

/** The PDF's file name, the same as the API's attachment. */
export function pdfFileName({ from, to }: DateRange): string {
  return `cuadre_${from}_${to}.pdf`;
}
