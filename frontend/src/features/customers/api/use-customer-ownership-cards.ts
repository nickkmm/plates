import { useQuery } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import { retryUnlessClientError } from "@/features/customers/api/retry";
import type { OwnershipCard } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

// GET /api/customers/{id}/ownership-cards, ordered by id.
export function useCustomerOwnershipCards(id: number) {
  return useQuery<OwnershipCard[]>({
    queryKey: customerKeys.ownershipCards(id),
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/customers/{customer_id}/ownership-cards", {
          params: { path: { customer_id: id } },
          signal,
        }),
      ).items,
    retry: retryUnlessClientError,
  });
}
