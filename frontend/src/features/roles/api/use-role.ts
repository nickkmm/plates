import { useQuery } from "@tanstack/react-query";
import { roleKeys } from "@/features/roles/api/role-keys";
import type { RoleDetail } from "@/features/roles/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/roles/{name}; a 404 is the panel's "not found" state. A closing
// panel stops asking, so a deleted role is never fetched again.
export function useRole(name: string, enabled = true) {
  return useQuery<RoleDetail>({
    queryKey: roleKeys.detail(name),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/roles/{name}", { params: { path: { name } }, signal })),
    retry: retryUnlessClientError,
    enabled,
  });
}
