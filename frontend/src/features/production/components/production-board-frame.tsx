"use client";

import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { BoardSkeleton } from "@/features/production/components/board-skeleton";
import { ProductionBoard } from "@/features/production/components/production-board";
import type { ProductionOrderSummary } from "@/features/production/schemas";

type ProductionBoardFrameProps = {
  orders: ProductionOrderSummary[] | undefined;
  loading: boolean;
  /** The load error's message, with a retry. */
  error: string | null;
  onRetry: () => void;
  today: string;
  permissions: ReadonlySet<string>;
  wall: boolean;
  filtered: boolean;
  onForward: (order: ProductionOrderSummary) => void;
  onBack: (order: ProductionOrderSummary) => void;
};

// The board's place on the page, whatever its state: the skeleton while the
// first load runs, the error with Reintentar, then the columns. A failed
// refresh keeps the last orders on screen.
export function ProductionBoardFrame({ orders, loading, error, onRetry, wall, ...board }: ProductionBoardFrameProps) {
  if (loading) return <BoardSkeleton />;
  if (!orders) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          message={`No pudimos cargar los pedidos. ${error ?? ""}`.trim()}
          action={
            <Button variant="ghost" onClick={onRetry}>
              Reintentar
            </Button>
          }
        />
      </div>
    );
  }
  return <ProductionBoard orders={orders} wall={wall} readOnly={wall} {...board} />;
}
