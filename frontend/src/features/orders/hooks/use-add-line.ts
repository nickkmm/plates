import { useCallback } from "react";
import { flushSync } from "react-dom";
import { useDraftActions } from "@/features/orders/context/order-draft-context";
import { focusField } from "@/features/orders/field-id";
import { lineKey } from "@/features/orders/validate-draft";

/** Adds a line and puts the cursor in its plate field, ready to type. */
export function useAddLine(): () => void {
  const { dispatch, getDraft } = useDraftActions();
  return useCallback(() => {
    const id = getDraft().next_line_id;
    flushSync(() => dispatch({ type: "addLine" }));
    focusField(lineKey(id, "plate_number"));
  }, [dispatch, getDraft]);
}

/** Removes a line and moves the focus to the one that takes its place, or the one before. */
export function useRemoveLine(): (id: number) => void {
  const { dispatch, getDraft } = useDraftActions();
  return useCallback(
    (id) => {
      const index = getDraft().lines.findIndex((line) => line.id === id);
      flushSync(() => dispatch({ type: "removeLine", id }));
      const { lines } = getDraft();
      const next = lines[Math.min(index, lines.length - 1)];
      // A line without a plate field takes the focus on its type.
      if (!focusField(lineKey(next.id, "plate_number"))) focusField(lineKey(next.id, "line_type"));
    },
    [dispatch, getDraft],
  );
}
