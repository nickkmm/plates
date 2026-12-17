import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { declarationKeys } from "@/features/declarations/api/declaration-keys";
import type { DeclarationFilters, DeclarationList } from "@/features/declarations/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export const REFRESH_INTERVAL_MS = 30_000;

async function fetchDeclarations(filters: DeclarationFilters, signal: AbortSignal): Promise<DeclarationList> {
  const query = {
    stage: filters.stage,
    reason: filters.reason === "all" ? undefined : filters.reason,
    q: filters.q || undefined,
  };
  return unwrap(await api.GET("/api/declarations", { params: { query }, signal }));
}

function listQuery(filters: DeclarationFilters) {
  return {
    queryKey: declarationKeys.list(filters),
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchDeclarations(filters, signal),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: true,
    retry: retryUnlessClientError,
  };
}

// GET /api/declarations: the rows of one stage, reason and search, with the
// counts of every stage. Refetched every 30 s and on window focus, so a list
// left open at the counter is current.
export function useDeclarations(filters: DeclarationFilters, { enabled = true } = {}) {
  return useQuery<DeclarationList>({ ...listQuery(filters), enabled });
}

// The same request and cache entry as the default tab, read as its count.
export function useStageCount(filters: DeclarationFilters, enabled: boolean) {
  return useQuery<DeclarationList, Error, number>({
    ...listQuery(filters),
    enabled,
    select: (data) => data.counts.to_review,
  });
}
