import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { customerKeys } from "@/features/customers/api/customer-keys";
import type { CustomerSummary } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

// GET /api/customers?q=, by name or document; rejects when it fails, so the
// combobox can say so instead of showing no results.
export function useCustomerSearch(): (query: string) => Promise<CustomerSummary[]> {
  const queryClient = useQueryClient();
  return useCallback(
    (query) =>
      queryClient.fetchQuery({
        queryKey: customerKeys.list({ q: query.trim(), type: "" }),
        queryFn: async ({ signal }) =>
          unwrap(await api.GET("/api/customers", { params: { query: { q: query.trim() || undefined } }, signal })).items,
        retry: false,
      }),
    [queryClient],
  );
}
