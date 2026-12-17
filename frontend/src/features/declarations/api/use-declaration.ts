import { useQuery } from "@tanstack/react-query";
import { declarationKeys } from "@/features/declarations/api/declaration-keys";
import type { Declaration } from "@/features/declarations/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

// GET /api/declarations/{id}; a 404 is the detail's "not found" state.
export function useDeclaration(id: number) {
  return useQuery<Declaration>({
    queryKey: declarationKeys.detail(id),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/declarations/{declaration_id}", { params: { path: { declaration_id: id } }, signal })),
    retry: retryUnlessClientError,
  });
}
