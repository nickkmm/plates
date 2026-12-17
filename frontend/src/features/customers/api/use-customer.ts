import { queryOptions, useQuery } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import type { Customer } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// The query of one customer, also for a caller that has to wait for it (the
// point of sale's save).
export function customerQuery(id: number) {
  return queryOptions<Customer>({
    queryKey: customerKeys.detail(id),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/customers/{customer_id}", { params: { path: { customer_id: id } }, signal })),
    retry: retryUnlessClientError,
  });
}

// GET /api/customers/{id}; a 404 is the panel's "not found" state.
export function useCustomer(id: number) {
  return useQuery(customerQuery(id));
}
