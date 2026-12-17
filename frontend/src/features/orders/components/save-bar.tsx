"use client";

import { useMemo } from "react";
import { SaveOrderButton } from "@/features/orders/components/save-order-button";
import { useDraftLines } from "@/features/orders/context/order-draft-context";
import { useTariffs } from "@/features/orders/hooks/use-tariffs";
import { draftTotals } from "@/features/orders/totals";
import { formatCurrency } from "@/lib/format";

// Where the summary isn't beside the form, the total and the save button stay
// at the bottom of the screen.
export function SaveBar() {
  const lines = useDraftLines();
  const tariffs = useTariffs();
  const { total } = useMemo(() => draftTotals(lines, tariffs), [lines, tariffs]);

  return (
    <div
      data-slot="save-bar"
      className="sticky bottom-0 z-30 -mx-4 -mb-4 flex items-center justify-between gap-4 border-t bg-card px-4 py-3 sm:-mx-6 sm:-mb-6 sm:px-6 lg:-mx-8 lg:-mb-8 lg:px-8 xl:hidden"
    >
      <p className="min-w-0 text-sm text-muted-foreground">
        Total
        <span className="block truncate text-lg font-semibold text-foreground tabular-nums">{formatCurrency(total)}</span>
      </p>
      <SaveOrderButton />
    </div>
  );
}
