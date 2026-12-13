"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { PlateTypePrice } from "@/features/pricing/schemas";

export type PriceEditing = {
  /** The plate type whose price is being edited; one at a time. */
  editing: string | null;
  saving: boolean;
  fieldError: string | null;
  onEdit: (plateType: string) => void;
  onSave: (row: PlateTypePrice, value: number | null) => void;
  onCancel: () => void;
  onInput?: () => void;
  onCheck?: (value: number | null) => void;
  /** Keeps each row's edit button, to focus it again when its editor closes. */
  registerTrigger: (plateType: string, button: HTMLButtonElement | null) => void;
};

const PriceEditingContext = createContext<PriceEditing | null>(null);

// The edit state the Precio cells read. The table's columns stay the same
// objects, so a cell is never remounted (and its typed value never lost)
// when the state changes.
export function PriceEditingProvider({ value, children }: { value: PriceEditing; children: ReactNode }) {
  return <PriceEditingContext value={value}>{children}</PriceEditingContext>;
}

export function usePriceEditing(): PriceEditing {
  const context = useContext(PriceEditingContext);
  if (!context) throw new Error("usePriceEditing must be used inside PriceEditingProvider");
  return context;
}
