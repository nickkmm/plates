import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { customerKeys, type Customer } from "@/features/customers";
import { assignsOrderNumber } from "@/features/orders/api/use-order-settings";
import { useDraftActions, useDraftErrors, useDraftNotices } from "@/features/orders/context/order-draft-context";
import { useSaving } from "@/features/orders/context/order-save-context";
import { fieldId } from "@/features/orders/field-id";
import { validateDraft } from "@/features/orders/validate-draft";
import { todayInBogota } from "@/lib/dates";

/** Checks one field with the rules of the save, when focus leaves it. */
export function useCheckField(): (key: string) => void {
  const { dispatch, getDraft } = useDraftActions();
  const queryClient = useQueryClient();
  return useCallback(
    (key) => {
      const draft = getDraft();
      const { customer } = draft;
      const stored =
        customer.kind === "existing" ? queryClient.getQueryData<Customer>(customerKeys.detail(customer.id)) : undefined;
      const errors = validateDraft(draft, {
        today: todayInBogota(),
        stored: stored ?? null,
        assignsNumber: assignsOrderNumber(queryClient),
      });
      dispatch({ type: "setError", key, message: errors[key] });
    },
    [dispatch, getDraft, queryClient],
  );
}

/** What every field of the form shares: its id, message, notice, blur check and whether a save blocks it. */
export function useDraftField(key: string) {
  const errors = useDraftErrors();
  const notices = useDraftNotices();
  const check = useCheckField();
  const disabled = useSaving();
  return { id: fieldId(key), error: errors[key], notice: notices[key], onBlur: () => check(key), disabled };
}
