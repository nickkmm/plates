import { useQuery } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import type { PortalUser } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/customers/{id}/users: the customer's portal users.
export function usePortalUsers(customerId: number) {
  return useQuery<PortalUser[], ApiError>({
    queryKey: customerKeys.portalUsers(customerId),
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/api/customers/{customer_id}/users", { params: { path: { customer_id: customerId } }, signal }),
      ).items,
    retry: retryUnlessClientError,
  });
}
