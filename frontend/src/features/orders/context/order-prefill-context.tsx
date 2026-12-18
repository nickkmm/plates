"use client";

import type { ReactNode } from "react";
import { createStrictContext } from "@/features/orders/context/create-strict-context";
import { type PrefillActions, type PrefillState, usePrefill } from "@/features/orders/hooks/use-prefill";

const PROVIDER = "OrderPrefillProvider";
const [StateProvider, useState] = createStrictContext<PrefillState>("usePrefillState", PROVIDER);
const [ReadingProvider, useIsReading] = createStrictContext<boolean>("useReading", PROVIDER);
const [ActionsProvider, useActions] = createStrictContext<PrefillActions>("usePrefillActions", PROVIDER);

// Filling the order from a pedido file or a declaration: the reading, the
// question before replacing what was typed, and the error of the file.
export function OrderPrefillProvider({ children }: { children: ReactNode }) {
  const { state, actions } = usePrefill();
  return (
    <ActionsProvider value={actions}>
      <ReadingProvider value={state.reading !== null}>
        <StateProvider value={state}>{children}</StateProvider>
      </ReadingProvider>
    </ActionsProvider>
  );
}

export const usePrefillState = useState;
/** True while a file or a declaration is read: the save waits. */
export const useReading = useIsReading;
export const usePrefillActions = useActions;
