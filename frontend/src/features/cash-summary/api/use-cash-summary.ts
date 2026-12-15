import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { cashSummaryKeys } from "@/features/cash-summary/api/cash-summary-keys";
import type { CashSummary } from "@/features/cash-summary/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";
import type { DateRange } from "@/lib/dates";

// GET /api/cash-summary: the totals of [from, to]. The previous range stays
// on screen while the next one loads; a bad range is a 400 ApiError.
export function useCashSummary(range: DateRange) {
  return useQuery<CashSummary>({
    queryKey: cashSummaryKeys.summary(range),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/cash-summary", { params: { query: range }, signal })),
    placeholderData: keepPreviousData,
    retry: retryUnlessClientError,
  });
}
