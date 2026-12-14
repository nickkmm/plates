import { useMutation, useQueryClient } from "@tanstack/react-query";
import { userKeys } from "@/features/users/api/user-keys";
import type { ManagedUser, UserCreate } from "@/features/users/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

// POST /api/users. The list is fetched again, so the new user shows in it.
export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation<ManagedUser, ApiError, UserCreate>({
    mutationFn: async (body) => unwrap(await api.POST("/api/users", { body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.lists() }),
  });
}
