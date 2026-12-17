"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toastSuccess } from "@/components/toast";
import { patchDeclaration, refetchOnConflict, storeUpdated } from "@/features/declarations/api/patch-declaration";
import type { Declaration } from "@/features/declarations/schemas";
import type { ApiError } from "@/lib/api/errors";

export type NotarizedVariables = { id: number; notarized: boolean };

// Mark (true) or undo (false) the notarized copy. Marking it offers
// Deshacer, which sends the undo.
export function useSetNotarized() {
  const queryClient = useQueryClient();
  // The toast's Deshacer runs this same mutation once the toast is clicked.
  const mutateRef = useRef<(variables: NotarizedVariables) => void>(() => {});
  const mutation = useMutation<Declaration, ApiError, NotarizedVariables>({
    mutationFn: ({ id, notarized }) => patchDeclaration(id, { notarized }),
    onSuccess: (declaration, { id, notarized }) => {
      storeUpdated(queryClient, declaration);
      if (notarized) {
        toastSuccess("Autenticación marcada como recibida", {
          undo: { onUndo: () => mutateRef.current({ id, notarized: false }) },
        });
      } else {
        toastSuccess("Autenticación desmarcada");
      }
    },
    onError: (error, { id }) => refetchOnConflict(queryClient, id, error),
  });
  const { mutate } = mutation;
  useEffect(() => {
    mutateRef.current = mutate;
  }, [mutate]);
  return mutation;
}
