import { queryOptions, useQuery } from "@tanstack/react-query";
import { declarationKeys } from "@/features/declarations/api/declaration-keys";
import type { DeclarationFormOptions } from "@/features/declarations/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

function isUnavailable(error: ApiError | null): boolean {
  return error?.code === "unavailable";
}

// GET /api/public/declaration-form: the options, the data policy and a fresh
// form token.
export const declarationFormQuery = queryOptions<DeclarationFormOptions, ApiError>({
  queryKey: declarationKeys.publicForm(),
  queryFn: async ({ signal }) => unwrap(await api.GET("/api/public/declaration-form", { signal })),
});

// A form that is off (503 unavailable) is not asked for again.
export function useDeclarationFormOptions() {
  return useQuery({
    ...declarationFormQuery,
    retry: (failureCount, error) => !isUnavailable(error) && retryUnlessClientError(failureCount, error),
    refetchOnWindowFocus: (query) => !isUnavailable(query.state.error),
    refetchOnReconnect: (query) => !isUnavailable(query.state.error),
  });
}
