import { useQuery } from "@tanstack/react-query";
import { userKeys } from "@/features/users/api/user-keys";
import type { ManagedUser } from "@/features/users/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/users/{id}; a 404 is the panel's "not found" state.
export function useUser(id: number) {
  return useQuery<ManagedUser>({
    queryKey: userKeys.detail(id),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/users/{user_id}", { params: { path: { user_id: id } }, signal })),
    retry: retryUnlessClientError,
  });
}
