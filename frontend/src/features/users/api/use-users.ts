import { useQuery } from "@tanstack/react-query";
import { userKeys } from "@/features/users/api/user-keys";
import type { ManagedUser } from "@/features/users/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/users: every user, active or not, by id. The screen filters on
// the client (the API takes no filters).
export function useUsers() {
  return useQuery<ManagedUser[]>({
    queryKey: userKeys.lists(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/users", { signal })).items,
    retry: retryUnlessClientError,
  });
}
