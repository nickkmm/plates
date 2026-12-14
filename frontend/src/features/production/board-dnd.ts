import {
  type Announcements,
  type KeyboardCoordinateGetter,
  KeyboardCode,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import { PRODUCTION_STATUS_LABELS } from "@/features/production/schemas";

// What a screen reader hears while a card is dragged, in Spanish. The ids are
// the card's order id and the column's status.
export function boardAnnouncements(orderNumber: (id: number) => string): Announcements {
  const card = (id: string | number) => `Pedido ${orderNumber(Number(id))}`;
  const column = (id: string | number) => PRODUCTION_STATUS_LABELS[String(id)] ?? String(id);
  return {
    onDragStart: ({ active }) => `${card(active.id)} tomado.`,
    onDragOver: ({ active, over }) =>
      over ? `${card(active.id)} sobre la columna ${column(over.id)}.` : `${card(active.id)} fuera de las columnas.`,
    onDragEnd: ({ active, over }) =>
      over ? `${card(active.id)} soltado en ${column(over.id)}.` : `${card(active.id)} soltado fuera de las columnas.`,
    onDragCancel: ({ active }) => `Movimiento cancelado. ${card(active.id)} vuelve a su columna.`,
  };
}

export const boardInstructions: ScreenReaderInstructions = {
  draggable:
    "Para mover el pedido, pulsa espacio o Enter. Con las flechas izquierda y derecha cambia de columna; pulsa espacio o Enter para soltarlo, o Escape para cancelar.",
};

// The keyboard moves a card one column at a time: the arrows jump to the
// middle of the column to the left or right of where the card is now.
export const columnKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  const step = event.code === KeyboardCode.Right ? 1 : event.code === KeyboardCode.Left ? -1 : 0;
  if (step === 0) return undefined;
  event.preventDefault();
  const columns = context.droppableContainers
    .getEnabled()
    .map((container) => context.droppableRects.get(container.id))
    .filter((rect) => rect !== undefined)
    .sort((a, b) => a.left - b.left);
  const width = context.collisionRect?.width ?? 0;
  const x = currentCoordinates.x + width / 2;
  const current = columns.findIndex((rect) => x >= rect.left && x <= rect.left + rect.width);
  const target = columns[(current === -1 ? 0 : current) + step];
  if (!target) return currentCoordinates;
  return { x: target.left + target.width / 2 - width / 2, y: currentCoordinates.y };
};
