"use client";

import { DownloadIcon, SlidersHorizontalIcon } from "lucide-react";
import { useId } from "react";
import { DateRangePicker, type DateRangePreset } from "@/components/date-range-picker";
import { FilterBar } from "@/components/filter-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CustomerRef } from "@/features/customers";
import { OrderSelectFilter } from "@/features/orders/components/order-select-filter";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/plate-values";
import { PRODUCTION_STATUSES, PRODUCTION_STATUS_LABELS } from "@/features/production";
import { type DateRange, thisMonthRange, thisWeekRange, todayRange } from "@/lib/dates";

type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

const PRESETS: DateRangePreset[] = [
  { label: "Hoy", range: todayRange },
  { label: "Esta semana", range: thisWeekRange },
  { label: "Este mes", range: thisMonthRange },
];

const PAYMENT_OPTIONS = PAYMENT_METHODS.map((value) => ({ value, label: value }));
const STATUS_OPTIONS = PRODUCTION_STATUSES.map((value) => ({ value, label: PRODUCTION_STATUS_LABELS[value] }));

type OrderFiltersProps = {
  search: string;
  onSearchChange: (value: string) => void;
  customer: string;
  onCustomerChange: (value: string) => void;
  companies: readonly CustomerRef[];
  company: number | null;
  onCompanyChange: (id: number | null) => void;
  /** The order-date range, or null. */
  range: DateRange | null;
  onRangeChange: (range: DateRange) => void;
  paymentMethod: PaymentMethod | null;
  onPaymentMethodChange: (value: PaymentMethod | null) => void;
  status: ProductionStatus | null;
  onStatusChange: (value: ProductionStatus | null) => void;
  /** The customer, date, payment and status fields are shown. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The Excel download of what the filters keep. */
  exportHref: string;
  onClear: () => void;
};

// The search, always shown, "Filtros", which shows the other fields, and the
// Excel export. Every value comes from the screen, which keeps it in the URL.
export function OrderFilters(props: OrderFiltersProps) {
  const { search, customer, company, range, paymentMethod, status, open } = props;
  const panelId = useId();
  const customerId = useId();
  const active = search !== "" || customer !== "" || company !== null || range !== null || paymentMethod !== null || status !== null;

  return (
    <div className="flex flex-col gap-3">
      <FilterBar
        search={search}
        onSearchChange={props.onSearchChange}
        searchLabel="Buscar por N.º de pedido o placa"
        searchPlaceholder="Buscar por N.º de pedido o placa"
        hasActiveFilters={active}
        onClear={props.onClear}
      >
        <Button variant="ghost" aria-expanded={open} aria-controls={panelId} onClick={() => props.onOpenChange(!open)}>
          <SlidersHorizontalIcon aria-hidden="true" />
          Filtros
        </Button>
        <Button variant="ghost" asChild>
          <a href={props.exportHref} download="pedidos.xlsx">
            <DownloadIcon aria-hidden="true" />
            Exportar a Excel
          </a>
        </Button>
      </FilterBar>
      {open && (
        <div id={panelId} className="flex flex-wrap items-end gap-3">
          <div className="flex w-full flex-col gap-2 sm:w-56">
            <Label htmlFor={customerId}>Cliente</Label>
            <Input id={customerId} value={customer} onChange={(event) => props.onCustomerChange(event.target.value)} className="h-11" />
          </div>
          {props.companies.length > 0 && (
            <OrderSelectFilter
              label="Empresa"
              allLabel="Todas"
              options={props.companies.map(({ id, name }) => ({ value: String(id), label: name }))}
              value={company === null ? null : String(company)}
              onChange={(id) => props.onCompanyChange(id === null ? null : Number(id))}
            />
          )}
          <div className="flex w-full flex-col gap-2 sm:w-64">
            <span className="text-sm leading-none font-medium" aria-hidden="true">
              Fecha
            </span>
            <DateRangePicker value={range} onChange={props.onRangeChange} presets={PRESETS} label="Fecha" placeholder="Cualquier fecha" />
          </div>
          <OrderSelectFilter
            label="Forma de pago"
            allLabel="Todas"
            options={PAYMENT_OPTIONS}
            value={paymentMethod}
            onChange={props.onPaymentMethodChange}
          />
          <OrderSelectFilter
            label="Estado"
            allLabel="Todos"
            options={STATUS_OPTIONS}
            value={status}
            onChange={props.onStatusChange}
          />
        </div>
      )}
    </div>
  );
}
