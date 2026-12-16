"use client";

import type { ReactNode } from "react";
import { createStrictContext } from "@/features/orders/context/create-strict-context";
import { type SaveActions, type SaveState, useSaveOrder } from "@/features/orders/hooks/use-save-order";

const PROVIDER = "OrderSaveProvider";
const [StateProvider, useState] = createStrictContext<SaveState>("useSaveState", PROVIDER);
const [SavingProvider, useIsSaving] = createStrictContext<boolean>("useSaving", PROVIDER);
const [ActionsProvider, useActions] = createStrictContext<SaveActions>("useSaveActions", PROVIDER);

// The save of the order being typed: its request, its dialogs and its banner,
// shared by the summary, the bottom bar and the shortcuts.
export function OrderSaveProvider({ children }: { children: ReactNode }) {
  const { state, actions } = useSaveOrder();
  return (
    <ActionsProvider value={actions}>
      <SavingProvider value={state.saving}>
        <StateProvider value={state}>{children}</StateProvider>
      </SavingProvider>
    </ActionsProvider>
  );
}

export const useSaveState = useState;
/** True while the request runs: the form can't be edited then. */
export const useSaving = useIsSaving;
export const useSaveActions = useActions;
