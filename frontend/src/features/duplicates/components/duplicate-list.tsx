"use client";

import type { KeyboardEvent } from "react";
import { DuplicateRow } from "@/features/duplicates/components/duplicate-row";
import { type DuplicatePlate, waitingText } from "@/features/duplicates/schemas";

type DuplicateListProps = {
  items: readonly DuplicatePlate[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  /** Enter on a row: open it and focus the pane. */
  onOpen: (id: number) => void;
};

// The compact list of the split pane: how many plates wait and one row per
// plate. Up and Down open the previous or next row; Enter moves to the pane.
export function DuplicateList({ items, selectedId, onSelect, onOpen }: DuplicateListProps) {
  function move(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const row = (event.target as Element).closest<HTMLElement>("[data-plate-id]");
    if (!row) return;
    const index = items.findIndex((item) => item.id === Number(row.dataset.plateId));
    const next = items[index + (event.key === "ArrowDown" ? 1 : -1)];
    event.preventDefault();
    if (!next) return;
    onSelect(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-plate-id="${next.id}"]`)?.focus();
  }

  return (
    <div className="flex flex-col gap-2">
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {waitingText(items.length)}
      </p>
      <ul aria-label="Posibles duplicados" className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card" onKeyDown={move}>
        {items.map((item) => (
          <li key={item.id}>
            <DuplicateRow
              plate={item}
              selected={item.id === selectedId}
              onSelect={() => onSelect(item.id)}
              onOpen={() => onOpen(item.id)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
