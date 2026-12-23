"use client";

import type { KeyboardEvent } from "react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { PedidoListSkeleton } from "@/features/customer-pedidos/components/pedido-list-skeleton";
import { PedidoRow } from "@/features/customer-pedidos/components/pedido-row";
import { type CustomerPedidoSummary, EMPTY_MESSAGES, type Tab } from "@/features/customer-pedidos/schemas";

type PedidoListProps = {
  tab: Tab;
  items: readonly CustomerPedidoSummary[] | undefined;
  selectedId: number | null;
  error: string | null;
  onRetry: () => void;
  onSelect: (id: number) => void;
  onOpen: (id: number) => void;
};

export function PedidoList({ tab, items, selectedId, error, onRetry, onSelect, onOpen }: PedidoListProps) {
  if (!items) {
    if (!error) return <PedidoListSkeleton />;
    return (
      <EmptyState
        message={error}
        action={
          <Button variant="ghost" onClick={onRetry}>
            Reintentar
          </Button>
        }
      />
    );
  }
  if (items.length === 0) return <EmptyState message={EMPTY_MESSAGES[tab]} />;

  function move(event: KeyboardEvent<HTMLUListElement>) {
    if (!items || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    const row = (event.target as Element).closest<HTMLElement>("[data-pedido-id]");
    if (!row) return;
    event.preventDefault();
    const index = items.findIndex((item) => item.id === Number(row.dataset.pedidoId));
    const next = items[index + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    event.currentTarget.querySelector<HTMLElement>(`[data-pedido-id="${next.id}"]`)?.focus();
    onSelect(next.id);
  }

  return (
    <ul aria-label="Pedidos de clientes" className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card" onKeyDown={move}>
      {items.map((item) => (
        <li key={item.id}>
          <PedidoRow
            pedido={item}
            selected={item.id === selectedId}
            onSelect={() => onSelect(item.id)}
            onOpen={() => onOpen(item.id)}
          />
        </li>
      ))}
    </ul>
  );
}
