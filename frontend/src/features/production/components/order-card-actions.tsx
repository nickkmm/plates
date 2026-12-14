"use client";

import { EllipsisVerticalIcon, Undo2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ADVANCE_LABELS, PRODUCTION_STATUS_LABELS } from "@/features/production/schemas";
import { previousStatus } from "@/features/production/steps";

type OrderCardActionsProps = {
  orderNumber: string;
  status: string;
  /** Shows the forward button: "Entregar" on a ready order. */
  canForward: boolean;
  /** Shows the menu with "Devolver a <estado anterior>". */
  canBack: boolean;
  onForward: () => void;
  onBack: () => void;
};

// The steps of one card: the next one as a button, the step back in a menu,
// so it has a keyboard path besides dragging.
export function OrderCardActions({ orderNumber, status, canForward, canBack, onForward, onBack }: OrderCardActionsProps) {
  const previous = previousStatus(status);
  if (!canForward && !canBack) return null;
  return (
    <div className="flex items-center justify-between gap-2 border-t pt-2">
      {canForward ? (
        <Button size="sm" variant={status === "ready" ? "primary" : "default"} onClick={onForward}>
          {ADVANCE_LABELS[status]}
        </Button>
      ) : (
        <span />
      )}
      {canBack && previous && (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="border-transparent" aria-label={`Ver acciones del pedido ${orderNumber}`}>
                  <EllipsisVerticalIcon aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Ver acciones del pedido {orderNumber}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-auto">
            <DropdownMenuItem className="min-h-11" onSelect={onBack}>
              <Undo2Icon aria-hidden="true" />
              Devolver a {PRODUCTION_STATUS_LABELS[previous]}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
