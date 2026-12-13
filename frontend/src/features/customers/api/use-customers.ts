import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import { retryUnlessClientError } from "@/features/customers/api/retry";
import type { CustomerFilters, CustomerSummary } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

// GET /api/customers: every match, ordered by name. The previous list stays
// on screen while the next search loads.
export function useCustomers(filters: CustomerFilters) {
  return useQuery<CustomerSummary[]>({
    queryKey: customerKeys.list(filters),
    queryFn: async ({ signal }) => {
      const query = { q: filters.q || undefined, type: filters.type || undefined };
      return unwrap(await api.GET("/api/customers", { params: { query }, signal })).items;
    },
    placeholderData: keepPreviousData,
    retry: retryUnlessClientError,
  });
}
