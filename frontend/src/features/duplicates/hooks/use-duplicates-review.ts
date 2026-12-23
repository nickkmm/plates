"use client";

import { useQueryStates } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { useDuplicates } from "@/features/duplicates/api/use-duplicates";
import { usePlateAction } from "@/features/duplicates/api/use-plate-action";
import { useRestorePlate } from "@/features/duplicates/api/use-restore-plate";
import { useReviewFocus } from "@/features/duplicates/hooks/use-review-focus";
import type { DuplicatePlate } from "@/features/duplicates/schemas";
import { DUPLICATES_URL_STATE } from "@/features/duplicates/url-state";

// The state of the review: the queue, the open plate (in the URL), its edit
// and its actions, and where the focus goes as the open plate changes.
export function useDuplicatesReview() {
  const [{ plate: openId }, setParams] = useQueryStates(DUPLICATES_URL_STATE);
  const list = useDuplicates();
  const { screenRef, paneRef, focusNext } = useReviewFocus();
  // The plate as it was when its edit started: a background refetch changes
  // neither the form nor whether it is open.
  const [edited, setEdited] = useState<DuplicatePlate | null>(null);

  // What is open when an answer arrives; undefined once the screen is left.
  const openRef = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    openRef.current = openId;
    return () => {
      openRef.current = undefined;
    };
  }, [openId]);

  const open = (id: number | null) => {
    setEdited(null);
    void setParams({ plate: id, case: null });
  };

  const restore = useRestorePlate({
    onRestored: (id) => {
      if (openRef.current === undefined) return;
      focusNext({ to: "row", id });
      open(id);
    },
  });
  const action = usePlateAction({
    onLeft: (id, next) => {
      // Another plate was opened meanwhile: stay on it.
      if (openRef.current !== id) return;
      focusNext(next === null ? { to: "screen" } : { to: "row", id: next });
      open(next);
    },
    onUndo: restore.mutate,
  });

  const acting = action.variables?.plate;
  const editing = edited !== null && edited.id === openId;
  const items = list.data?.items ?? [];
  const plate =
    (editing ? edited : items.find((item) => item.id === openId)) ??
    // Already out of the list, until the next one opens.
    (action.isPending && acting?.id === openId ? acting : undefined);
  const error = action.error && action.error.status !== 404 && acting?.id === openId ? action.error : null;

  // The button that was pressed is disabled while saving and loses the focus.
  useEffect(() => {
    if (error && document.activeElement === document.body) paneRef.current?.focus({ preventScroll: true });
  }, [error, paneRef]);

  return {
    list,
    items,
    openId,
    plate,
    editing,
    error,
    saving: action.isPending || restore.isPending,
    act: action.mutate,
    startEdit: () => {
      action.reset();
      setEdited(plate ?? null);
    },
    cancelEdit: () => {
      action.reset();
      setEdited(null);
    },
    select: (id: number) => {
      focusNext(null);
      open(id);
    },
    /** Enter on a row: open it and move the focus to the pane. */
    enter: (id: number) => {
      if (id === openId) {
        paneRef.current?.focus({ preventScroll: true });
        return;
      }
      focusNext({ to: "pane" });
      open(id);
    },
    /** Back to the list, with the focus on the row that was open. */
    close: () => {
      focusNext(openId !== null && items.some((item) => item.id === openId) ? { to: "row", id: openId } : { to: "screen" });
      open(null);
    },
    screenRef,
    paneRef,
    focusNext,
  };
}
