import { useQuery } from "@tanstack/react-query";
import type { CustomerRef } from "@/features/customers";
import { orderKeys } from "@/features/orders/api/order-keys";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

const NO_COMPANIES: CustomerRef[] = [];

export function useOrderCompanies(): CustomerRef[] {
  const { data } = useQuery({
    queryKey: orderKeys.companies(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/orders/companies", { signal })).items,
    retry: retryUnlessClientError,
  });
  return data ?? NO_COMPANIES;
}
