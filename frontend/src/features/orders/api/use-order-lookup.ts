import { useQuery } from "@tanstack/react-query";
import { orderKeys } from "@/features/orders/api/order-keys";
import { useDebouncedValue } from "@/features/orders/hooks/use-debounced-value";
import type { OrderSummary } from "@/features/orders/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

const LOOKUP_DELAY_MS = 400;
const NO_ORDERS: OrderSummary[] = [];

// The orders that already hold a plate or an order number, while it is typed.
// Only the answer for the value on screen is given, and a failed lookup gives
// none: the save checks again.
export function useOrderLookup(by: "plate_number" | "order_number", value: string | null): OrderSummary[] {
  const settled = useDebouncedValue(value, LOOKUP_DELAY_MS);
  const current = value !== null && value === settled;
  const { data } = useQuery<OrderSummary[]>({
    queryKey: orderKeys.list({ [by]: value ?? "" }),
    queryFn: async ({ signal }) =>
      unwrap(await api.GET("/api/orders", { params: { query: { [by]: value } }, signal })).items,
    enabled: current,
    retry: false,
    staleTime: 10_000,
  });
  return (current && data) || NO_ORDERS;
}
