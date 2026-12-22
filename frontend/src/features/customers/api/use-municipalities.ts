import { useQuery } from "@tanstack/react-query";
import { customerKeys } from "@/features/customers/api/customer-keys";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { retryUnlessClientError } from "@/lib/api/retry";

const NO_MUNICIPALITIES: string[] = [];

export function useMunicipalities(): string[] {
  const { data } = useQuery({
    queryKey: customerKeys.municipalities(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/customers/municipalities", { signal })).items,
    staleTime: Infinity,
    retry: retryUnlessClientError,
  });
  return data ?? NO_MUNICIPALITIES;
}
