"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toastSuccess } from "@/components/toast";
import {
  type DeclarationUpdate,
  patchDeclaration,
  refetchOnConflict,
  storeUpdated,
} from "@/features/declarations/api/patch-declaration";
import type { CustomerChoice, Declaration } from "@/features/declarations/schemas";
import type { ApiError } from "@/lib/api/errors";

export type ReviewVariables =
  | { id: number; status: "approved"; note: string; reassignCardIds: number[]; customerChoices: CustomerChoice[] }
  | { id: number; status: "rejected"; note: string };

// Approve or reject a pending declaration. The API can't undo a review, so
// the toast has no Deshacer. A blank approve note is left out.
export function useReviewDeclaration() {
  const queryClient = useQueryClient();
  return useMutation<Declaration, ApiError, ReviewVariables>({
    mutationFn: (variables) => {
      if (variables.status === "rejected") {
        return patchDeclaration(variables.id, { status: "rejected", note: variables.note });
      }
      const note = variables.note.trim();
      // The API reads a missing note as none; the generated type lists it as required.
      const body = {
        status: "approved",
        ...(note ? { note } : {}),
        reassign_card_ids: variables.reassignCardIds,
        ...(variables.customerChoices.length > 0 ? { customer_choices: variables.customerChoices } : {}),
      };
      return patchDeclaration(variables.id, body as DeclarationUpdate);
    },
    onSuccess: (declaration, variables) => {
      storeUpdated(queryClient, declaration);
      toastSuccess(`Declaración #${variables.id} ${variables.status === "approved" ? "aprobada" : "rechazada"}`);
    },
    onError: (error, variables) => refetchOnConflict(queryClient, variables.id, error),
  });
}
