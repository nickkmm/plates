"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toastError, toastSuccess } from "@/components/toast";
import { refetchQueue } from "@/features/duplicates/api/use-duplicates";
import { type DuplicatePlate, plateName } from "@/features/duplicates/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

// Deshacer of *No es duplicado*: the plate goes back to the queue and opens.
export function useRestorePlate({ onRestored }: { onRestored: (id: number) => void }) {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, DuplicatePlate>({
    networkMode: "always",
    mutationFn: async ({ id }) =>
      unwrap(
        await api.PATCH("/api/plates/{plate_id}", {
          params: { path: { plate_id: id } },
          body: { is_possible_duplicate: true },
        }),
      ),
    onSuccess: async (_data, plate) => {
      await refetchQueue(queryClient);
      onRestored(plate.id);
      toastSuccess(`${plateName(plate)} de vuelta en la revisión`);
    },
    onError: (error, plate) =>
      toastError(error.status === 404 ? `${plateName(plate)} ya no existe.` : error.message),
  });
}
