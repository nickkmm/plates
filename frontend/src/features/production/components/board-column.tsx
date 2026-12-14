"use client";

import { useDroppable } from "@dnd-kit/core";
import type { ReactNode } from "react";
import { PRODUCTION_STATUS_LABELS } from "@/features/production/schemas";
import { cn } from "@/lib/utils";

type BoardColumnProps = {
  status: string;
  /** The cards it holds after filtering. */
  count: number;
  /** The one line shown while it holds no card. */
  emptyMessage: string;
  wall?: boolean;
  children?: ReactNode;
};

function countLabel(count: number): string {
  return count === 1 ? "1 pedido" : `${count} pedidos`;
}

// One state of the board: its name, how many cards it holds and the cards.
// It is a drop target while a card is dragged.
export function BoardColumn({ status, count, emptyMessage, wall = false, children }: BoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const headingId = `column-${status}`;
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      data-status={status}
      className={cn(
        "flex w-[85vw] max-w-80 shrink-0 snap-start flex-col gap-3 rounded-xl border bg-muted/40 p-3 sm:w-72 lg:w-auto lg:max-w-none lg:min-w-0 lg:flex-1",
        isOver && "border-ring bg-muted",
        wall && "max-w-none",
      )}
    >
      <header className="flex items-center justify-between gap-2 px-1">
        <h2 id={headingId} className={cn("font-semibold text-foreground", wall ? "text-2xl" : "text-sm")}>
          {PRODUCTION_STATUS_LABELS[status]}
        </h2>
        <span
          className={cn(
            "rounded-full bg-card px-2 py-0.5 font-semibold text-foreground tabular-nums ring-1 ring-border",
            wall ? "text-xl" : "text-xs",
          )}
        >
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{countLabel(count)}</span>
        </span>
      </header>
      {count === 0 ? (
        <p className={cn("px-1 py-6 text-center text-muted-foreground", wall ? "text-lg" : "text-sm")}>{emptyMessage}</p>
      ) : (
        <ul className="flex flex-col gap-2">{children}</ul>
      )}
    </section>
  );
}
