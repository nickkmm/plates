"use client";

import type { KeyboardEvent } from "react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { DeclarationListSkeleton } from "@/features/declarations/components/declaration-list-skeleton";
import { DeclarationRow } from "@/features/declarations/components/declaration-row";
import type { DeclarationSummary } from "@/features/declarations/schemas";

type DeclarationListProps = {
  items: readonly DeclarationSummary[];
  selectedId: number | null;
  loading: boolean;
  /** The ApiError message. */
  error: string | null;
  onRetry: () => void;
  /** A search or a reason is on. */
  filtered: boolean;
  onClearFilters: () => void;
  onSelect: (id: number) => void;
  /** Enter on a row: open it and focus the detail. */
  onOpen: (id: number) => void;
};

// The compact list of the split pane: one row per declaration, no headers.
// Up and Down open the previous or next row; Enter moves to the detail.
export function DeclarationList({ items, selectedId, loading, error, onRetry, filtered, onClearFilters, onSelect, onOpen }: DeclarationListProps) {
  if (loading) return <DeclarationListSkeleton />;
  if (error) {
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
  if (items.length === 0) {
    return filtered ? (
      <EmptyState
        message="Sin declaraciones que coincidan con la búsqueda"
        action={
          <Button variant="ghost" onClick={onClearFilters}>
            Limpiar filtros
          </Button>
        }
      />
    ) : (
      <EmptyState message="Sin declaraciones en esta etapa" />
    );
  }

  function move(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const row = (event.target as Element).closest<HTMLElement>("[data-declaration-id]");
    if (!row) return;
    const index = items.findIndex((item) => item.id === Number(row.dataset.declarationId));
    const next = items[index + (event.key === "ArrowDown" ? 1 : -1)];
    event.preventDefault();
    if (!next) return;
    onSelect(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-declaration-id="${next.id}"]`)?.focus();
  }

  return (
    <ul aria-label="Declaraciones" className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card" onKeyDown={move}>
      {items.map((item) => (
        <li key={item.id}>
          <DeclarationRow
            declaration={item}
            selected={item.id === selectedId}
            onSelect={() => onSelect(item.id)}
            onOpen={() => onOpen(item.id)}
          />
        </li>
      ))}
    </ul>
  );
}
