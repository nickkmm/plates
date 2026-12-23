"use client";

import type { KeyboardEvent } from "react";
import { CaseRow } from "@/features/duplicates/components/case-row";
import { DuplicateRow } from "@/features/duplicates/components/duplicate-row";
import { casesText, type ReviewCase } from "@/features/duplicates/cases";
import type { DuplicatePlate } from "@/features/duplicates/schemas";

type ReviewListProps = {
  plates: readonly DuplicatePlate[];
  cases: readonly ReviewCase[];
  openPlate: number | null;
  openCase: string | null;
  onSelectPlate: (id: number) => void;
  onOpenPlate: (id: number) => void;
  onSelectCase: (key: string) => void;
  onOpenCase: (key: string) => void;
};

const ROW = "[data-plate-id], [data-case-key]";

export function ReviewList({ plates, cases, openPlate, openCase, onSelectPlate, onOpenPlate, onSelectCase, onOpenCase }: ReviewListProps) {
  function move(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const row = (event.target as Element).closest<HTMLElement>(ROW);
    if (!row) return;
    event.preventDefault();
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(ROW)];
    const next = rows[rows.indexOf(row) + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    if (next.dataset.caseKey) onSelectCase(next.dataset.caseKey);
    else onSelectPlate(Number(next.dataset.plateId));
    next.focus();
  }

  return (
    <div className="flex flex-col gap-2">
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {casesText(plates.length + cases.length)}
      </p>
      <ul aria-label="Casos por revisar" className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card" onKeyDown={move}>
        {plates.map((plate) => (
          <li key={plate.id}>
            <DuplicateRow plate={plate} selected={plate.id === openPlate} onSelect={() => onSelectPlate(plate.id)} onOpen={() => onOpenPlate(plate.id)} />
          </li>
        ))}
        {cases.map((item) => (
          <li key={item.key}>
            <CaseRow reviewCase={item} selected={item.key === openCase} onSelect={() => onSelectCase(item.key)} onOpen={() => onOpenCase(item.key)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
