import { useMutation } from "@tanstack/react-query";
import type { Order, OrderCreate } from "@/features/orders/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

// POST /api/orders. Its refusals are ApiErrors: `fields` on a 400, the orders
// or plates in `details` on a 409.
export function useCreateOrder() {
  return useMutation<Order, Error, OrderCreate>({
    mutationFn: async (body) => unwrap(await api.POST("/api/orders", { body })),
  });
}
