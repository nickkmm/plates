"use client";

import { useDraggable } from "@dnd-kit/core";
import { GripVerticalIcon } from "lucide-react";
import type { KeyboardEventHandler, PointerEventHandler, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OrderCard } from "@/features/production/components/order-card";
import type { ProductionOrderSummary } from "@/features/production/schemas";
import { cn } from "@/lib/utils";

type DraggableOrderCardProps = {
  order: ProductionOrderSummary;
  today: string;
  /** False for a card the user may not move: no handle and no drag. */
  draggable: boolean;
  actions?: ReactNode;
};

// A card in its column. A mouse or pen drags it from anywhere on the card
// (after 8 px, so its link and buttons still click); touch and the keyboard
// use the handle, so a finger elsewhere still scrolls the board.
export function DraggableOrderCard({ order, today, draggable, actions }: DraggableOrderCardProps) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: order.id,
    disabled: !draggable,
    attributes: { roleDescription: "tarjeta movible" },
  });

  const handle = draggable ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          onKeyDown={listeners?.onKeyDown as KeyboardEventHandler | undefined}
          aria-label={`Mover pedido ${order.order_number}`}
          className="-mt-1 -mr-1 flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:outline-3 focus-visible:outline-ring"
        >
          <GripVerticalIcon aria-hidden="true" className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent>Mover pedido {order.order_number}</TooltipContent>
    </Tooltip>
  ) : undefined;

  return (
    <li ref={setNodeRef} onPointerDown={draggable ? (listeners?.onPointerDown as PointerEventHandler | undefined) : undefined} className={cn(isDragging && "opacity-40")}>
      <OrderCard order={order} today={today} handle={handle} actions={actions} />
    </li>
  );
}
