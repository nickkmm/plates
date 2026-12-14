import { useMutation, useQueryClient } from "@tanstack/react-query";
import { userKeys } from "@/features/users/api/user-keys";
import type { ManagedUser, UserChanges } from "@/features/users/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

type UpdateVariables = { id: number; changes: UserChanges };

// PATCH /api/users/{id} with only the changed keys. The answer is the stored
// user: it becomes the detail, and the lists are refetched.
export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation<ManagedUser, ApiError, UpdateVariables>({
    mutationFn: async ({ id, changes }) =>
      unwrap(
        await api.PATCH("/api/users/{user_id}", {
          params: { path: { user_id: id } },
          body: changes as components["schemas"]["UserUpdate"],
        }),
      ),
    onSuccess: (user, { id }) => {
      queryClient.setQueryData(userKeys.detail(id), user);
      void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
    },
  });
}
