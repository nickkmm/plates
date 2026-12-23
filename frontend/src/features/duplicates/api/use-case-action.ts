"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toastError, toastSuccess } from "@/components/toast";
import { caseKeys } from "@/features/duplicates/api/use-review-cases";
import type { CaseChanges, CaseCustomer, CaseOrder, ReviewCase } from "@/features/duplicates/cases";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

export type CaseAction = { reviewCase: ReviewCase } & (
  | { type: "accept" }
  | { type: "postpone" }
  | { type: "reopen" }
  | { type: "correct"; targetId: number; changes: CaseChanges }
  | { type: "merge"; kept: CaseCustomer; merged: CaseCustomer }
  | { type: "delete-order"; order: CaseOrder }
);

const DECISIONS = { accept: "accepted", postpone: "postponed", reopen: null } as const;

async function send(action: CaseAction): Promise<void> {
  const { key, fingerprint } = action.reviewCase;
  switch (action.type) {
    case "correct": {
      const body = { key, fingerprint, target_id: action.targetId, ...action.changes };
      unwrap(await api.POST("/api/review-cases/correction", { body }));
      return;
    }
    case "merge": {
      const params = { path: { customer_id: action.kept.id } };
      unwrap(await api.POST("/api/customers/{customer_id}/merge", { params, body: { merged_customer_id: action.merged.id } }));
      return;
    }
    case "delete-order":
      unwrap(await api.DELETE("/api/orders/{order_id}", { params: { path: { order_id: action.order.id } } }));
      return;
    default:
      unwrap(await api.PUT("/api/review-cases/decision", { body: { key, fingerprint, decision: DECISIONS[action.type] } }));
  }
}

function announce(action: CaseAction, onUndo: (reviewCase: ReviewCase) => void) {
  const undo = { onUndo: () => onUndo(action.reviewCase) };
  switch (action.type) {
    case "accept":
      return toastSuccess("Marcado como correcto", { undo });
    case "postpone":
      return toastSuccess("Quedó al final de la lista", { undo });
    case "reopen":
      return toastSuccess("De vuelta en la revisión");
    case "correct":
      return toastSuccess("Corrección guardada");
    case "merge":
      return toastSuccess(`${action.merged.name} ahora es ${action.kept.name}`);
    case "delete-order":
      return toastSuccess(`Pedido ${action.order.order_number} eliminado`);
  }
}

const REFRESH_STATUSES = [404, 409];

export function useCaseAction({ onUndo }: { onUndo: (reviewCase: ReviewCase) => void }) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, CaseAction, { shown: string[] }>({
    networkMode: "always",
    mutationFn: send,
    onMutate: () => ({ shown: caseKeys(queryClient) }),
    onSuccess: async (_data, action) => {
      await queryClient.invalidateQueries();
      announce(action, onUndo);
    },
    onError: async (error) => {
      if (!REFRESH_STATUSES.includes(error.status)) return;
      await queryClient.invalidateQueries();
      if (error.status === 404) toastError("Este caso ya no existe. Actualizamos la lista.");
    },
  });
}
