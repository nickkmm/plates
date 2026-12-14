"use client";

import { useMemo } from "react";
import { createDataTableColumnHelper, DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge, type StatusTone } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { CardPlates } from "@/features/production/components/card-plates";
import { DeclarationIndicator } from "@/features/production/components/declaration-indicator";
import { DeliveryDateBadge } from "@/features/production/components/delivery-date-badge";
import { PRODUCTION_STATUS_LABELS, type ProductionOrderSummary } from "@/features/production/schemas";

export const STATUS_TONES: Record<string, StatusTone> = {
  pending: "neutral",
  in_progress: "info",
  ready: "warning",
  delivered: "success",
};

type ProductionTableProps = {
  orders: ProductionOrderSummary[];
  today: string;
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
  /** A filter is on: the empty state offers to clear it. */
  filtered?: boolean;
  onClearFilters?: () => void;
  onOpen: (order: ProductionOrderSummary) => void;
};

const helper = createDataTableColumnHelper<ProductionOrderSummary>();

// The board as a list, for searching: a click or Enter on a row opens the
// order's detail.
export function ProductionTable({ orders, today, loading = false, error = null, onRetry, filtered = false, onClearFilters, onOpen }: ProductionTableProps) {
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("order_number", {
          header: "N.º de pedido",
          cell: ({ row }) => <span className="font-semibold tabular-nums">{row.original.order_number}</span>,
        }),
        helper.accessor("customer", { header: "Cliente" }),
        helper.accessor((row) => row.plates.length, {
          id: "plates",
          header: "Placas",
          cell: ({ row }) => <CardPlates plates={row.original.plates} />,
        }),
        helper.accessor((row) => row.delivery_date ?? "", {
          id: "delivery_date",
          header: "Entrega",
          cell: ({ row }) => <DeliveryDateBadge date={row.original.delivery_date} today={today} />,
        }),
        helper.accessor("has_declaration", {
          header: "Declaración",
          cell: ({ row }) => (row.original.has_declaration ? <DeclarationIndicator /> : null),
        }),
        helper.accessor("status", {
          header: "Estado",
          cell: ({ row }) => (
            <StatusBadge
              tone={STATUS_TONES[row.original.status] ?? "neutral"}
              label={PRODUCTION_STATUS_LABELS[row.original.status] ?? row.original.status}
            />
          ),
        }),
      ]),
    [today],
  );

  return (
    <DataTable
      label="Pedidos en producción"
      columns={columns}
      data={orders}
      getRowId={(row) => String(row.id)}
      onRowClick={onOpen}
      loading={loading}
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
          <EmptyState message="Sin pedidos en producción" />
        )
      }
    />
  );
}
