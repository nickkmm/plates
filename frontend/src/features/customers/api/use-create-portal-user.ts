import { useMutation, useQueryClient } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import type { PortalUser, PortalUserCreate } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

type CreateVariables = { customerId: number; body: PortalUserCreate };

// POST /api/customers/{id}/users, then the list is fetched again. The body
// holds the temporary password, so the mutation is dropped from the cache as
// soon as nothing observes it (gcTime 0).
export function useCreatePortalUser() {
  const queryClient = useQueryClient();
  return useMutation<PortalUser, ApiError, CreateVariables>({
    mutationFn: async ({ customerId, body }) =>
      unwrap(await api.POST("/api/customers/{customer_id}/users", { params: { path: { customer_id: customerId } }, body })),
    onSuccess: (_user, { customerId }) => queryClient.invalidateQueries({ queryKey: customerKeys.portalUsers(customerId) }),
    gcTime: 0,
  });
}
