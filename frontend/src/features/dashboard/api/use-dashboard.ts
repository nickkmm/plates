"use client";

import { useQuery } from "@tanstack/react-query";
import { dashboardKeys } from "@/features/dashboard/api/dashboard-keys";
import type { Dashboard } from "@/features/dashboard/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

const REFRESH_MS = 60_000;

// GET /api/dashboard, the only request of Inicio: again every minute and when
// the window regains focus. A failed refresh keeps the last data.
export function useDashboard() {
  return useQuery<Dashboard, ApiError>({
    queryKey: dashboardKeys.all,
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/dashboard", { signal })),
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: "always",
    retry: retryUnlessClientError,
  });
}
