import { useQuery } from "@tanstack/react-query";
import { roleKeys } from "@/features/roles/api/role-keys";
import type { RoleSummary } from "@/features/roles/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/roles: every role with its label, system flag and counts, system
// roles first, then by label.
export function useRoleList() {
  return useQuery<RoleSummary[]>({
    queryKey: roleKeys.lists(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/roles", { signal })).items,
    retry: retryUnlessClientError,
  });
}
