import { useMutation, useQueryClient } from "@tanstack/react-query";
import { roleKeys } from "@/features/roles/api/role-keys";
import type { RoleCreate, RoleDetail } from "@/features/roles/schemas";
import { userKeys } from "@/features/users";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

// POST /api/roles. Both role lists (this screen's and /users') are fetched again.
export function useCreateRole() {
  const queryClient = useQueryClient();
  return useMutation<RoleDetail, ApiError, RoleCreate>({
    mutationFn: async (body) => unwrap(await api.POST("/api/roles", { body })),
    onSuccess: (role) => {
      queryClient.setQueryData(roleKeys.detail(role.name), role);
      void queryClient.invalidateQueries({ queryKey: roleKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: userKeys.roles() });
    },
  });
}
