"use client";

import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import type { ProductionOrderSummary } from "@/features/production/schemas";

type BoardOrder = Pick<ProductionOrderSummary, "id" | "order_number" | "status">;

export type BoardState = {
  /** The customer and delivery-date filters are shown. */
  filtersOpen: boolean;
  /** The order whose DeliveryPanel is open. */
  deliveringId: number | null;
  /** The delivered order whose undo waits for the ConfirmDialog. */
  voidingOrder: BoardOrder | null;
};

export type BoardActions = {
  setFiltersOpen: (open: boolean) => void;
  setDeliveringId: (id: number | null) => void;
  setVoidingOrder: (order: BoardOrder | null) => void;
};

export type BoardDrag = {
  /** The card being dragged, or null. */
  activeId: number | null;
  setActiveId: (id: number | null) => void;
};

const BoardStateContext = createContext<BoardState | null>(null);
const BoardActionsContext = createContext<BoardActions | null>(null);
const BoardDragContext = createContext<BoardDrag | null>(null);

// The board's client-only state: the filters panel, the selected order (the
// delivery being signed, or the delivery about to be voided) and the card
// being dragged. Orders stay in TanStack Query and the filters in the URL.
// State, its setters and the drag are three contexts, so a drag doesn't
// re-render what only reads the selection.
export function ProductionBoardProvider({
  defaultFiltersOpen = false,
  children,
}: {
  defaultFiltersOpen?: boolean;
  children: ReactNode;
}) {
  const [filtersOpen, setFiltersOpen] = useState(defaultFiltersOpen);
  const [deliveringId, setDeliveringId] = useState<number | null>(null);
  const [voidingOrder, setVoidingOrder] = useState<BoardOrder | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);

  const state = useMemo(() => ({ filtersOpen, deliveringId, voidingOrder }), [filtersOpen, deliveringId, voidingOrder]);
  const actions = useMemo(() => ({ setFiltersOpen, setDeliveringId, setVoidingOrder }), []);
  const drag = useMemo(() => ({ activeId, setActiveId }), [activeId]);

  return (
    <BoardActionsContext value={actions}>
      <BoardStateContext value={state}>
        <BoardDragContext value={drag}>{children}</BoardDragContext>
      </BoardStateContext>
    </BoardActionsContext>
  );
}

export function useBoardState(): BoardState {
  const context = useContext(BoardStateContext);
  if (!context) throw new Error("useBoardState must be used inside ProductionBoardProvider");
  return context;
}

export function useBoardActions(): BoardActions {
  const context = useContext(BoardActionsContext);
  if (!context) throw new Error("useBoardActions must be used inside ProductionBoardProvider");
  return context;
}

export function useBoardDrag(): BoardDrag {
  const context = useContext(BoardDragContext);
  if (!context) throw new Error("useBoardDrag must be used inside ProductionBoardProvider");
  return context;
}
