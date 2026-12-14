import { useMutation, useQueryClient } from "@tanstack/react-query";
import { roleKeys } from "@/features/roles/api/role-keys";
import type { RoleChanges, RoleDetail } from "@/features/roles/schemas";
import { userKeys } from "@/features/users";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

type UpdateVariables = { name: string; changes: RoleChanges };

// PATCH /api/roles/{name} with only the changed keys. The answer is the
// stored role: it becomes the detail, and both role lists are refetched.
export function useUpdateRole() {
  const queryClient = useQueryClient();
  return useMutation<RoleDetail, ApiError, UpdateVariables>({
    mutationFn: async ({ name, changes }) =>
      unwrap(
        await api.PATCH("/api/roles/{name}", {
          params: { path: { name } },
          body: changes as components["schemas"]["RoleUpdate"],
        }),
      ),
    onSuccess: (role, { name }) => {
      queryClient.setQueryData(roleKeys.detail(name), role);
      void queryClient.invalidateQueries({ queryKey: roleKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: userKeys.roles() });
    },
  });
}
