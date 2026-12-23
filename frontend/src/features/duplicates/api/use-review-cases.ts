import { type QueryClient, useQuery } from "@tanstack/react-query";
import { duplicateKeys } from "@/features/duplicates/api/duplicate-keys";
import { REFRESH_INTERVAL_MS } from "@/features/duplicates/api/use-duplicates";
import type { ReviewCaseList } from "@/features/duplicates/cases";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

const NO_CITIES: string[] = [];

export function useReviewCases() {
  return useQuery<ReviewCaseList>({
    queryKey: duplicateKeys.cases(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/review-cases", { signal })),
    refetchInterval: REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: true,
    retry: retryUnlessClientError,
  });
}

export function caseKeys(queryClient: QueryClient): string[] {
  return queryClient.getQueryData<ReviewCaseList>(duplicateKeys.cases())?.items.map((item) => item.key) ?? [];
}

export function useReviewCities(): string[] {
  const { data } = useQuery({
    queryKey: duplicateKeys.cities(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/review-cases/cities", { signal })).items,
    staleTime: Infinity,
    retry: retryUnlessClientError,
  });
  return data ?? NO_CITIES;
}
