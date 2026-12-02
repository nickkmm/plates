"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FilterBarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  searchLabel?: string;
  searchPlaceholder?: string;
  /** Shows the clear button. */
  hasActiveFilters?: boolean;
  onClear: () => void;
  clearLabel?: string;
  /** The screen's own filter controls. */
  children?: ReactNode;
};

// The persistent bar above a list. It holds no state: the screen passes every
// value and handler, so it can keep them in the URL.
export function FilterBar({
  search,
  onSearchChange,
  searchLabel = "Buscar",
  searchPlaceholder,
  hasActiveFilters = false,
  onClear,
  clearLabel = "Limpiar filtros",
  children,
}: FilterBarProps) {
  const id = useId();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full sm:w-72">
        <Label htmlFor={id} className="sr-only">
          {searchLabel}
        </Label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={id}
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder ?? searchLabel}
          className="h-11 pl-9"
        />
      </div>
      {children}
      {hasActiveFilters && (
        <Button variant="ghost" onClick={onClear}>
          <XIcon aria-hidden="true" />
          {clearLabel}
        </Button>
      )}
    </div>
  );
}
