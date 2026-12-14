import { useMutation, useQueryClient } from "@tanstack/react-query";
import { inventoryKeys } from "@/features/inventory/api/inventory-keys";
import type { BlankPreparation, BlankPreparationCreate } from "@/features/inventory/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

// POST /api/blank-preparations. The answer is only the stored row: the stock
// it changed is fetched again, so the cards and the list refresh together.
export function useCreateBlankPreparation() {
  const queryClient = useQueryClient();
  return useMutation<BlankPreparation, ApiError, BlankPreparationCreate>({
    mutationFn: async (body) => unwrap(await api.POST("/api/blank-preparations", { body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inventoryKeys.all }),
  });
}
