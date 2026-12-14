import { useMutation, useQueryClient } from "@tanstack/react-query";
import { roleKeys } from "@/features/roles/api/role-keys";
import { userKeys } from "@/features/users";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

// DELETE /api/roles/{name}: 204 with no body. The detail leaves the cache and
// both role lists are refetched.
export function useDeleteRole() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: async (name) => {
      unwrap(await api.DELETE("/api/roles/{name}", { params: { path: { name } } }));
    },
    onSuccess: (_, name) => {
      queryClient.removeQueries({ queryKey: roleKeys.detail(name) });
      void queryClient.invalidateQueries({ queryKey: roleKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: userKeys.roles() });
    },
  });
}
