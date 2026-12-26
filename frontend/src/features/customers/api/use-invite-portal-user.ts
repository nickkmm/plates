import { useMutation, useQueryClient } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import type { PortalInvitation } from "@/features/customers/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

type NewInvitation = { customerId: number; email: string };
type RepeatedInvitation = { customerId: number; userId: number };

export function useInvitePortalUser() {
  const queryClient = useQueryClient();
  return useMutation<PortalInvitation, ApiError, NewInvitation>({
    mutationFn: async ({ customerId, email }) =>
      unwrap(
        await api.POST("/api/customers/{customer_id}/invitations", {
          params: { path: { customer_id: customerId } },
          body: { email },
        }),
      ),
    onSuccess: (_invitation, { customerId }) =>
      queryClient.invalidateQueries({ queryKey: customerKeys.portalUsers(customerId) }),
    gcTime: 0,
  });
}

export function useInvitePortalUserAgain() {
  const queryClient = useQueryClient();
  return useMutation<PortalInvitation, ApiError, RepeatedInvitation>({
    mutationFn: async ({ customerId, userId }) =>
      unwrap(
        await api.POST("/api/customers/{customer_id}/users/{user_id}/invitation", {
          params: { path: { customer_id: customerId, user_id: userId } },
        }),
      ),
    onSettled: (_invitation, _error, { customerId }) =>
      queryClient.invalidateQueries({ queryKey: customerKeys.portalUsers(customerId) }),
    gcTime: 0,
  });
}
