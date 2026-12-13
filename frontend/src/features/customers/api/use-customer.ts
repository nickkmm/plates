import { useQuery } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import { retryUnlessClientError } from "@/features/customers/api/retry";
import type { Customer } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

// GET /api/customers/{id}; a 404 is the panel's "not found" state.
export function useCustomer(id: number) {
  return useQuery<Customer>({
    queryKey: customerKeys.detail(id),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/customers/{customer_id}", { params: { path: { customer_id: id } }, signal })),
    retry: retryUnlessClientError,
  });
}
