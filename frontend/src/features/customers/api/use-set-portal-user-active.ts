import { useMutation, useQueryClient } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import type { PortalUser } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

type ActiveVariables = { customerId: number; userId: number; active: boolean };

// PATCH /api/customers/{id}/users/{user_id} turns a portal user on or off; the
// answer replaces that user in the cached list.
export function useSetPortalUserActive() {
  const queryClient = useQueryClient();
  return useMutation<PortalUser, ApiError, ActiveVariables>({
    mutationFn: async ({ customerId, userId, active }) =>
      unwrap(
        await api.PATCH("/api/customers/{customer_id}/users/{user_id}", {
          params: { path: { customer_id: customerId, user_id: userId } },
          body: { active },
        }),
      ),
    onSuccess: (user, { customerId }) =>
      queryClient.setQueryData<PortalUser[]>(customerKeys.portalUsers(customerId), (users) =>
        users?.map((item) => (item.id === user.id ? user : item)),
      ),
  });
}
