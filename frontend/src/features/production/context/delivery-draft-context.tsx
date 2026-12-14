"use client";

import { createContext, type ReactNode, useContext, useMemo, useState } from "react";

export type DeliveryDraft = {
  /** A non-blank name and a signature: Confirmar entrega may be pressed. */
  canConfirm: boolean;
  setName: (name: string) => void;
  setSigned: (signed: boolean) => void;
};

const DeliveryDraftContext = createContext<DeliveryDraft | null>(null);

// What the delivery form has so far, read by the footer, which sits in
// another SidePanel slot. Client state only: the order stays in TanStack Query.
export function DeliveryDraftProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState("");
  const [signed, setSigned] = useState(false);
  const canConfirm = name.trim() !== "" && signed;
  const value = useMemo(() => ({ canConfirm, setName, setSigned }), [canConfirm]);
  return <DeliveryDraftContext value={value}>{children}</DeliveryDraftContext>;
}

export function useDeliveryDraft(): DeliveryDraft {
  const context = useContext(DeliveryDraftContext);
  if (!context) throw new Error("useDeliveryDraft must be used inside DeliveryDraftProvider");
  return context;
}
