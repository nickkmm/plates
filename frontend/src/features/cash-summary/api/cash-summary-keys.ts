import type { DateRange } from "@/lib/dates";

// Query keys for the cash summary (docs/FRONTEND.md, "Rules", 6).
export const cashSummaryKeys = {
  all: ["cash-summary"] as const,
  summaries: () => [...cashSummaryKeys.all, "summary"] as const,
  summary: (range: DateRange) => [...cashSummaryKeys.summaries(), range] as const,
};
