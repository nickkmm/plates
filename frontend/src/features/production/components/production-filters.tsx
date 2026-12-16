"use client";

import { SlidersHorizontalIcon, XIcon } from "lucide-react";
import { useId } from "react";
import { DateRangePicker, type DateRangePreset } from "@/components/date-range-picker";
import { FilterBar } from "@/components/filter-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type DateRange, thisWeekRange, todayRange } from "@/lib/dates";

const PRESETS: DateRangePreset[] = [
  { label: "Hoy", range: todayRange },
  { label: "Esta semana", range: thisWeekRange },
];

type ProductionFiltersProps = {
  search: string;
  onSearchChange: (value: string) => void;
  customer: string;
  onCustomerChange: (value: string) => void;
  /** The delivery-date range, or null. */
  range: DateRange | null;
  onRangeChange: (range: DateRange) => void;
  /** The status or overdue filter a link to the board set, in words, or null. */
  linkedFilter: string | null;
  onRemoveLinkedFilter: () => void;
  /** The customer and delivery-date fields are shown. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClear: () => void;
};

// The search, always shown, and "Filtros", which shows the customer and the
// delivery date. A status or overdue filter has no control of its own: it
// shows as text with a button to remove it. Every value comes from the screen,
// which keeps it in the URL.
export function ProductionFilters({
  search,
  onSearchChange,
  customer,
  onCustomerChange,
  range,
  onRangeChange,
  linkedFilter,
  onRemoveLinkedFilter,
  open,
  onOpenChange,
  onClear,
}: ProductionFiltersProps) {
  const panelId = useId();
  const customerId = useId();
  const active = search !== "" || customer !== "" || range !== null || linkedFilter !== null;

  return (
    <div className="flex flex-col gap-3">
      <FilterBar
        search={search}
        onSearchChange={onSearchChange}
        searchLabel="Buscar por N.º de pedido o placa"
        searchPlaceholder="Buscar por N.º de pedido o placa"
        hasActiveFilters={active}
        onClear={onClear}
      >
        <Button variant="ghost" aria-expanded={open} aria-controls={panelId} onClick={() => onOpenChange(!open)}>
          <SlidersHorizontalIcon aria-hidden="true" />
          Filtros
        </Button>
        {linkedFilter && (
          <div className="flex h-11 items-center rounded-md border bg-card pl-3 text-sm font-medium">
            {linkedFilter}
            <Button
              variant="ghost"
              size="icon"
              className="border-transparent"
              aria-label={`Quitar filtro ${linkedFilter}`}
              onClick={onRemoveLinkedFilter}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </div>
        )}
      </FilterBar>
      {open && (
        <div id={panelId} className="flex flex-wrap items-end gap-3">
          <div className="flex w-full flex-col gap-2 sm:w-64">
            <Label htmlFor={customerId}>Cliente</Label>
            <Input id={customerId} value={customer} onChange={(event) => onCustomerChange(event.target.value)} className="h-11" />
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-64">
            <span className="text-sm leading-none font-medium" aria-hidden="true">
              Fecha de entrega
            </span>
            <DateRangePicker value={range} onChange={onRangeChange} presets={PRESETS} label="Fecha de entrega" placeholder="Cualquier fecha" />
          </div>
        </div>
      )}
    </div>
  );
}
