"use client";

import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BoardColumn } from "@/features/production/components/board-column";
import { DraggableOrderCard } from "@/features/production/components/draggable-order-card";
import { OrderCard } from "@/features/production/components/order-card";
import { OrderCardActions } from "@/features/production/components/order-card-actions";
import { useBoardDrag } from "@/features/production/context/production-board-context";
import { boardAnnouncements, boardInstructions, columnKeyboardCoordinates } from "@/features/production/board-dnd";
import { PRODUCTION_STATUSES, type ProductionOrderSummary } from "@/features/production/schemas";
import { canMoveBack, canMoveForward, nextStatus, previousStatus } from "@/features/production/steps";
import { cn } from "@/lib/utils";

const EMPTY_MESSAGES: Record<string, string> = {
  pending: "Sin pedidos por realizar",
  in_progress: "Sin pedidos en realización",
  ready: "Sin pedidos listos para entregar",
  delivered: "Sin entregas hoy",
};

type ProductionBoardProps = {
  orders: ProductionOrderSummary[];
  today: string;
  permissions: ReadonlySet<string>;
  /** No buttons, no menu and no drag (production.view only, or the wall display). */
  readOnly?: boolean;
  wall?: boolean;
  /** A filter is on: an empty column says nothing matches. */
  filtered?: boolean;
  onForward: (order: ProductionOrderSummary) => void;
  onBack: (order: ProductionOrderSummary) => void;
};

// The four columns, in step order. A card dropped on the next column makes
// the forward step, on the previous one the step back; any other drop puts
// it back where it was.
export function ProductionBoard({ orders, today, permissions, readOnly = false, wall = false, filtered = false, onForward, onBack }: ProductionBoardProps) {
  const { activeId, setActiveId } = useBoardDrag();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates }),
  );
  const byId = new Map(orders.map((order) => [order.id, order]));
  const active = activeId === null ? undefined : byId.get(activeId);
  const forward = (order: ProductionOrderSummary) => !readOnly && canMoveForward(order.status, permissions);
  const back = (order: ProductionOrderSummary) => !readOnly && canMoveBack(order.status, permissions);

  function drop({ active: dragged, over }: DragEndEvent) {
    setActiveId(null);
    const order = byId.get(Number(dragged.id));
    if (!order || !over) return;
    if (over.id === nextStatus(order.status) && forward(order)) onForward(order);
    else if (over.id === previousStatus(order.status) && back(order)) onBack(order);
  }

  return (
    <TooltipProvider>
      <DndContext
        sensors={sensors}
        accessibility={{
          announcements: boardAnnouncements((id) => byId.get(id)?.order_number ?? String(id)),
          screenReaderInstructions: boardInstructions,
        }}
        onDragStart={({ active: dragged }) => setActiveId(Number(dragged.id))}
        onDragCancel={() => setActiveId(null)}
        onDragEnd={drop}
      >
        <div
          className={cn(
            "relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:snap-none lg:overflow-visible lg:px-0",
            wall && "gap-4",
          )}
        >
          {PRODUCTION_STATUSES.map((status) => {
            const cards = orders.filter((order) => order.status === status);
            return (
              <BoardColumn
                key={status}
                status={status}
                count={cards.length}
                emptyMessage={filtered ? "Ningún pedido coincide con los filtros" : EMPTY_MESSAGES[status]}
                wall={wall}
              >
                {cards.map((order) =>
                  wall ? (
                    <li key={order.id}>
                      <OrderCard order={order} today={today} size="wall" />
                    </li>
                  ) : (
                    <DraggableOrderCard
                      key={order.id}
                      order={order}
                      today={today}
                      draggable={forward(order) || back(order)}
                      actions={
                        <OrderCardActions
                          orderNumber={order.order_number}
                          status={order.status}
                          canForward={forward(order)}
                          canBack={back(order)}
                          onForward={() => onForward(order)}
                          onBack={() => onBack(order)}
                        />
                      }
                    />
                  ),
                )}
              </BoardColumn>
            );
          })}
        </div>
        <DragOverlay dropAnimation={null}>{active && <OrderCard order={active} today={today} lifted />}</DragOverlay>
      </DndContext>
    </TooltipProvider>
  );
}
