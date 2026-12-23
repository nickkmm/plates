"use client";

import { useMemo } from "react";
import { createDataTableColumnHelper, DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { orderCustomerText, orderListSummary, type OrderSummary } from "@/features/orders/schemas";
import { PRODUCTION_STATUS_LABELS, STATUS_TONES } from "@/features/production";
import { formatCurrency, formatDate } from "@/lib/format";

type OrdersTableProps = {
  orders: OrderSummary[];
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
  /** A filter is on: the empty state offers to clear it. */
  filtered?: boolean;
  onClearFilters?: () => void;
  onOpen: (order: OrderSummary) => void;
};

const helper = createDataTableColumnHelper<OrderSummary>();

// A numeric column: right-aligned header and cells, not sortable (the list
// comes newest first from the API).
function numeric(text: string) {
  return { header: () => <span className="block text-right">{text}</span>, enableSorting: false, meta: { label: text } };
}

// The orders list, newest first: a click or Enter on a row opens the order.
export function OrdersTable({ orders, loading = false, error = null, onRetry, filtered = false, onClearFilters, onOpen }: OrdersTableProps) {
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("order_date", { header: "Fecha", cell: ({ row }) => formatDate(row.original.order_date) }),
        helper.accessor("order_number", {
          header: "N.º de pedido",
          cell: ({ row }) => (
            <span className="font-semibold text-info tabular-nums underline-offset-4 hover:underline">{row.original.order_number}</span>
          ),
        }),
        helper.accessor("customer", {
          header: "Cliente",
          cell: ({ row }) => (
            <span className="flex items-center gap-2">
              <span className="max-w-72 truncate" title={orderCustomerText(row.original)}>
                {orderCustomerText(row.original)}
              </span>
              {row.original.is_possible_duplicate && <StatusBadge tone="warning" label="Posible duplicado" />}
            </span>
          ),
        }),
        helper.accessor((row) => row.cities.join(", "), {
          id: "cities",
          header: "Ciudad",
          cell: ({ getValue }) => getValue() || <span className="text-muted-foreground">Sin ciudad</span>,
        }),
        helper.accessor("plate_count", {
          ...numeric("Placas"),
          cell: ({ row }) => <span className="block text-right tabular-nums">{row.original.plate_count}</span>,
        }),
        helper.accessor("total", {
          ...numeric("Total"),
          cell: ({ row }) => <span className="block text-right tabular-nums">{formatCurrency(row.original.total)}</span>,
        }),
        helper.accessor((row) => row.payment_method ?? "", { id: "payment_method", header: "Forma de pago" }),
        helper.accessor("production_status", {
          header: "Estado",
          cell: ({ row }) => (
            <StatusBadge
              tone={STATUS_TONES[row.original.production_status] ?? "neutral"}
              label={PRODUCTION_STATUS_LABELS[row.original.production_status] ?? row.original.production_status}
            />
          ),
        }),
      ]),
    [],
  );

  const showCount = !loading && !error && orders.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        label="Pedidos"
        columns={columns}
        data={orders}
        getRowId={(row) => String(row.id)}
        onRowClick={onOpen}
        loading={loading}
        loadingRows={8}
        loadingLabel="Cargando pedidos"
        error={
          error && (
            <EmptyState
              message={`No pudimos cargar los pedidos. ${error}`}
              action={
                <Button variant="ghost" onClick={onRetry}>
                  Reintentar
                </Button>
              }
            />
          )
        }
        empty={
          filtered ? (
            <EmptyState
              message="Ningún pedido coincide con los filtros"
              action={
                <Button variant="ghost" onClick={onClearFilters}>
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <EmptyState message="Todavía no hay pedidos" />
          )
        }
      />
      {/* Mounted while empty, so a screen reader hears the count change. */}
      <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
        {showCount && orderListSummary(orders.length)}
      </p>
    </div>
  );
}
