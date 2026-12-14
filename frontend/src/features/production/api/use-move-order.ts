"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toastError, toastSuccess } from "@/components/toast";
import { productionKeys } from "@/features/production/api/production-keys";
import { PRODUCTION_STATUS_LABELS, type ProductionOrderSummary } from "@/features/production/schemas";
import { nextStatus, previousStatus } from "@/features/production/steps";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

export type MoveType = "advance" | "undo";

export type MoveVariables = {
  order: Pick<ProductionOrderSummary, "id" | "order_number" | "status">;
  type: MoveType;
  /** The toast offers Deshacer (the opposite step); false after voiding a delivery. */
  undoable?: boolean;
};

type Snapshot = [readonly unknown[], ProductionOrderSummary[] | undefined][];

function targetOf({ order, type }: MoveVariables): string | null {
  return type === "advance" ? nextStatus(order.status) : previousStatus(order.status);
}

// POST /api/production-orders/{id}/events with the status the user saw. The
// card moves at once in every cached list and moves back if the API refuses;
// a 409 (someone else moved it) refetches the lists.
export function useMoveOrder() {
  const queryClient = useQueryClient();
  // The toast's Deshacer runs this same mutation once the toast is clicked.
  const mutateRef = useRef<(variables: MoveVariables) => void>(() => {});

  const mutation = useMutation<unknown, ApiError, MoveVariables, Snapshot>({
    mutationFn: async ({ order, type }) =>
      unwrap(
        await api.POST("/api/production-orders/{order_id}/events", {
          params: { path: { order_id: order.id } },
          body: { type, expected_status: order.status },
        }),
      ),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: productionKeys.lists() });
      const snapshot = queryClient.getQueriesData<ProductionOrderSummary[]>({ queryKey: productionKeys.lists() });
      const target = targetOf(variables);
      if (target) {
        queryClient.setQueriesData<ProductionOrderSummary[]>({ queryKey: productionKeys.lists() }, (orders) =>
          orders?.map((order) => (order.id === variables.order.id ? { ...order, status: target } : order)),
        );
      }
      return snapshot;
    },
    onError: (error, _variables, snapshot) => {
      snapshot?.forEach(([key, data]) => queryClient.setQueryData(key, data));
      toastError(error.message);
      if (error.status === 409) void queryClient.invalidateQueries({ queryKey: productionKeys.lists() });
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: productionKeys.all });
      const target = targetOf(variables) ?? variables.order.status;
      const moved = { ...variables.order, status: target };
      const opposite: MoveType = variables.type === "advance" ? "undo" : "advance";
      toastSuccess(
        `Pedido ${variables.order.order_number} pasó a ${PRODUCTION_STATUS_LABELS[target] ?? target}`,
        variables.undoable === false ? undefined : { undo: { onUndo: () => mutateRef.current({ order: moved, type: opposite }) } },
      );
    },
  });
  const { mutate } = mutation;
  useEffect(() => {
    mutateRef.current = mutate;
  }, [mutate]);
  return mutation;
}
