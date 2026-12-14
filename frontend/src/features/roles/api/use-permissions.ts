import { useQuery } from "@tanstack/react-query";
import { roleKeys } from "@/features/roles/api/role-keys";
import type { Permission } from "@/features/roles/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/permissions: the catalog by code and label, in display order.
export function usePermissions() {
  return useQuery<Permission[]>({
    queryKey: roleKeys.permissions(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/permissions", { signal })).items,
    retry: retryUnlessClientError,
    staleTime: Infinity,
  });
}
