"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";
import { type CaseAction, useCaseAction } from "@/features/duplicates/api/use-case-action";
import { caseKeys, useReviewCases } from "@/features/duplicates/api/use-review-cases";
import { nextCaseKey } from "@/features/duplicates/cases";
import type { FocusTarget } from "@/features/duplicates/hooks/use-review-focus";
import { DUPLICATES_URL_STATE } from "@/features/duplicates/url-state";

export function useCaseReview(focusNext: (target: FocusTarget | null) => void) {
  const queryClient = useQueryClient();
  const [{ case: openKey }, setParams] = useQueryStates(DUPLICATES_URL_STATE);
  const list = useReviewCases();
  const action = useCaseAction({ onUndo: (reviewCase) => run({ type: "reopen", reviewCase }) });

  function open(key: string | null) {
    action.reset();
    void setParams({ case: key, plate: null });
  }

  function moveFrom(key: string, next: string | null) {
    let isStillOpen = false;
    void setParams((current) => {
      isStillOpen = current.case === key;
      return isStillOpen ? { case: next, plate: null } : {};
    });
    if (isStillOpen) focusNext(next === null ? { to: "screen" } : { to: "row", id: next });
  }

  function settle({ type, reviewCase: { key } }: CaseAction, shown: readonly string[]) {
    const left = caseKeys(queryClient);
    if (type === "reopen") {
      focusNext({ to: "row", id: key });
      void setParams({ case: key, plate: null });
      return;
    }
    const staysOpen = type !== "accept" && type !== "postpone" && left.includes(key);
    if (staysOpen) focusNext({ to: "pane" });
    else moveFrom(key, nextCaseKey(shown, key, left));
  }

  function run(next: CaseAction) {
    const shown = caseKeys(queryClient);
    action.mutate(next, {
      onSuccess: () => settle(next, shown),
      onError: (error) => {
        if (next.type === "reopen") return;
        if (error.status === 404) settle(next, shown);
        else focusNext({ to: "pane" });
      },
    });
  }

  const items = list.data?.items ?? [];
  const acting = action.variables?.reviewCase;
  const isActingOnOpen = acting !== undefined && acting.key === openKey;
  return {
    list,
    items,
    openKey,
    reviewCase: items.find((item) => item.key === openKey) ?? (action.isPending && isActingOnOpen ? acting : undefined),
    error: action.error && action.error.status !== 404 && isActingOnOpen ? action.error : null,
    saving: action.isPending,
    act: run,
    clearError: action.reset,
    select: (key: string) => {
      focusNext(null);
      open(key);
    },
    enter: (key: string) => {
      focusNext({ to: "pane" });
      open(key);
    },
    close: () => {
      focusNext(openKey !== null && items.some((item) => item.key === openKey) ? { to: "row", id: openKey } : { to: "screen" });
      open(null);
    },
  };
}
