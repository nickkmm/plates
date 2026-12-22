import { useQuery } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

const NO_CITIES: readonly string[] = [];

export function usePortalCities(): readonly string[] {
  const { data } = useQuery<string[], ApiError>({
    queryKey: portalKeys.cities(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/portal/cities", { signal })).items,
    staleTime: Infinity,
    retry: retryUnlessClientError,
  });
  return data ?? NO_CITIES;
}
