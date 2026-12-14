import { useMutation, useQueryClient } from "@tanstack/react-query";
import { priceKeys } from "@/features/pricing/api/price-keys";
import type { PlateTypePrice } from "@/features/pricing/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

type UpdateVariables = { plateType: string; unitPrice: number };

// PUT /api/plate-type-prices/{plate_type}. The answer is the stored row: it
// replaces that row in the list cache, so the list is not fetched again.
export function useUpdatePrice() {
  const queryClient = useQueryClient();
  return useMutation<PlateTypePrice, ApiError, UpdateVariables>({
    mutationFn: async ({ plateType, unitPrice }) =>
      unwrap(
        await api.PUT("/api/plate-type-prices/{plate_type}", {
          params: { path: { plate_type: plateType } },
          body: { unit_price: unitPrice },
        }),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData<PlateTypePrice[]>(priceKeys.list(), (rows) =>
        rows?.map((row) => (row.plate_type === saved.plate_type ? saved : row)),
      );
    },
  });
}
