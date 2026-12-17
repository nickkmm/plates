"use client";

import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from "react";

type ReviewDraft = {
  /** The optional approve note. */
  note: string;
  /** The ids of the cards ticked to move to the declared owner. */
  reassignIds: ReadonlySet<number>;
};

type ReviewDraftActions = {
  setNote: (note: string) => void;
  setReassign: (cardId: number, checked: boolean) => void;
};

const DraftContext = createContext<ReviewDraft | null>(null);
const ActionsContext = createContext<ReviewDraftActions | null>(null);

// What the reviewer has typed or ticked on the open declaration: the review
// bar reads the note, each card its reassign box, and approving reads both.
// Mounted per declaration, so opening another one starts clean; a failed
// review keeps it.
export function ReviewDraftProvider({ children }: { children: ReactNode }) {
  const [note, setNote] = useState("");
  const [reassignIds, setReassignIds] = useState<ReadonlySet<number>>(() => new Set());
  const setReassign = useCallback((cardId: number, checked: boolean) => {
    setReassignIds((ids) => {
      const next = new Set(ids);
      if (checked) next.add(cardId);
      else next.delete(cardId);
      return next;
    });
  }, []);
  const draft = useMemo(() => ({ note, reassignIds }), [note, reassignIds]);
  const actions = useMemo(() => ({ setNote, setReassign }), [setReassign]);
  return (
    <ActionsContext.Provider value={actions}>
      <DraftContext.Provider value={draft}>{children}</DraftContext.Provider>
    </ActionsContext.Provider>
  );
}

export function useReviewDraft(): ReviewDraft {
  const draft = useContext(DraftContext);
  if (!draft) throw new Error("useReviewDraft must be used inside ReviewDraftProvider");
  return draft;
}

export function useReviewDraftActions(): ReviewDraftActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error("useReviewDraftActions must be used inside ReviewDraftProvider");
  return actions;
}
