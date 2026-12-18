import { type QueryClient, useQuery } from "@tanstack/react-query";
import { duplicateKeys } from "@/features/duplicates/api/duplicate-keys";
import type { DuplicatePlateList } from "@/features/duplicates/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

export const REFRESH_INTERVAL_MS = 30_000;

// GET /api/plates?possible_duplicate=true: every flagged plate with its
// matches, in the API's order. Refetched every 30 s and on window focus.
export function useDuplicates() {
  return useQuery<DuplicatePlateList>({
    queryKey: duplicateKeys.list(),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/plates", { params: { query: { possible_duplicate: "true" } }, signal })),
    refetchInterval: REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: true,
    retry: retryUnlessClientError,
  });
}

/** The ids of the list on screen. */
export function queuedIds(queryClient: QueryClient): number[] {
  return queryClient.getQueryData<DuplicatePlateList>(duplicateKeys.list())?.items.map((item) => item.id) ?? [];
}

/**
 * Refetch the list and answer its ids. `left` is the plate that just left the
 * queue: it goes even when the refetch fails.
 */
export async function refetchQueue(queryClient: QueryClient, left?: number): Promise<number[]> {
  await queryClient.refetchQueries({ queryKey: duplicateKeys.list() });
  if (left !== undefined && queuedIds(queryClient).includes(left)) {
    queryClient.setQueryData<DuplicatePlateList>(
      duplicateKeys.list(),
      (list) => list && { ...list, items: list.items.filter((item) => item.id !== left) },
    );
  }
  return queuedIds(queryClient);
}
