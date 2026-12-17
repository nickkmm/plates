"use client";

import { useId } from "react";
import { FilterBar } from "@/components/filter-bar";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { type Reason, REASONS, REASON_LABELS } from "@/features/declarations/schemas";

type DeclarationsFiltersProps = {
  search: string;
  onSearchChange: (value: string) => void;
  reason: Reason;
  onReasonChange: (reason: Reason) => void;
  onClear: () => void;
};

// The search (declarant, plate, licence or owner of any card) and the
// reason. The screen keeps both in the URL.
export function DeclarationsFilters({ search, onSearchChange, reason, onReasonChange, onClear }: DeclarationsFiltersProps) {
  const reasonId = useId();
  return (
    <FilterBar
      search={search}
      onSearchChange={onSearchChange}
      searchLabel="Buscar por nombre, documento, placa o licencia"
      searchPlaceholder="Buscar por nombre, documento, placa o licencia"
      hasActiveFilters={search !== "" || reason !== "all"}
      onClear={onClear}
    >
      <div className="flex items-center gap-2">
        <Label htmlFor={reasonId}>Motivo</Label>
        <Select value={reason} onValueChange={(value) => onReasonChange(value as Reason)}>
          <SelectTrigger id={reasonId} className="w-40 data-[size=default]:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REASONS.map((value) => (
              <SelectItem key={value} value={value}>
                {REASON_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </FilterBar>
  );
}
