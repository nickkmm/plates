"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toastError, toastSuccess } from "@/components/toast";
import { queuedIds, refetchQueue } from "@/features/duplicates/api/use-duplicates";
import { type DuplicatePlate, nextPlateId, type PlateEdit, plateName } from "@/features/duplicates/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

export type PlateAction =
  | { type: "resolve"; plate: DuplicatePlate }
  | { type: "edit"; plate: DuplicatePlate; body: PlateEdit }
  | { type: "delete"; plate: DuplicatePlate };

type Options = {
  /** The plate left the queue and the list is fresh: open `next`, null when none is left. */
  onLeft: (id: number, next: number | null) => void;
  /** Deshacer on the toast of *No es duplicado*. */
  onUndo: (plate: DuplicatePlate) => void;
};

async function send(action: PlateAction): Promise<void> {
  const params = { path: { plate_id: action.plate.id } };
  if (action.type === "delete") {
    unwrap(await api.DELETE("/api/plates/{plate_id}", { params }));
    return;
  }
  const body = action.type === "edit" ? action.body : { is_possible_duplicate: false };
  unwrap(await api.PATCH("/api/plates/{plate_id}", { params, body }));
}

// The three actions on the open plate. It stays pending until the list is
// fresh and the next plate is chosen, so nothing can be sent twice.
export function usePlateAction({ onLeft, onUndo }: Options) {
  const queryClient = useQueryClient();

  async function leave(id: number, shown: readonly number[]) {
    onLeft(id, nextPlateId(shown, id, await refetchQueue(queryClient, id)));
  }

  return useMutation<void, ApiError, PlateAction, { shown: number[] }>({
    // Offline, fail with the network message instead of waiting in silence.
    networkMode: "always",
    mutationFn: send,
    onMutate: () => ({ shown: queuedIds(queryClient) }),
    onSuccess: async (_data, { type, plate }, { shown }) => {
      await leave(plate.id, shown);
      const name = plateName(plate);
      if (type === "delete") toastSuccess(`${name} eliminada`);
      else if (type === "edit") toastSuccess(`${name} actualizada`);
      else toastSuccess(`${name} marcada como no duplicada`, { undo: { onUndo: () => onUndo(plate) } });
    },
    onError: async (error, { plate }, context) => {
      if (error.status !== 404) return;
      await leave(plate.id, context?.shown ?? []);
      toastError(`${plateName(plate)} ya no existe. Actualizamos la lista.`);
    },
  });
}
