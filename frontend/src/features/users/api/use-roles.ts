import { useQuery } from "@tanstack/react-query";
import { userKeys } from "@/features/users/api/user-keys";
import type { Role } from "@/features/users/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/roles: every role's name and label, system roles first, then by
// label. The checkboxes, the role filter and the list's labels read it.
export function useRoles() {
  return useQuery<Role[]>({
    queryKey: userKeys.roles(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/roles", { signal })).items,
    retry: retryUnlessClientError,
  });
}
