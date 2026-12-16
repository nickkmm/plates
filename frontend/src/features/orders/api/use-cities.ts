import { useQuery } from "@tanstack/react-query";
import { orderKeys } from "@/features/orders/api/order-keys";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

const NO_CITIES: string[] = [];

// GET /api/orders/cities, most used first. They are only suggestions: while
// they load, or if they fail, the city field is a plain text field.
export function useCities(): string[] {
  const { data } = useQuery({
    queryKey: orderKeys.cities(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/orders/cities", { signal })).items,
    retry: retryUnlessClientError,
  });
  return data ?? NO_CITIES;
}
