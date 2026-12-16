"use client";

import { useQueryStates } from "nuqs";
import { useCallback, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { useMoveOrder } from "@/features/production/api/use-move-order";
import { useProductionOrders } from "@/features/production/api/use-production-orders";
import { ProductionBoardFrame } from "@/features/production/components/production-board-frame";
import { ProductionDialogs } from "@/features/production/components/production-dialogs";
import { ProductionFilters } from "@/features/production/components/production-filters";
import { OrderDetailPanel } from "@/features/production/components/order-detail-panel";
import { ProductionHeaderActions } from "@/features/production/components/production-header-actions";
import { ProductionTable } from "@/features/production/components/production-table";
import { WallDisplay } from "@/features/production/components/wall-display";
import { useBoardActions, useBoardState } from "@/features/production/context/production-board-context";
import { useDebouncedText } from "@/features/production/hooks/use-debounced-text";
import type { ProductionOrderSummary } from "@/features/production/schemas";
import { linkedFilterLabel, PRODUCTION_URL_STATE, statusAndDateFilters } from "@/features/production/url-state";
import { useSession } from "@/lib/auth";
import { todayInBogota } from "@/lib/dates";

// /production: the board or the list, its filters in the URL, and the wall
// display over the shell, and the order panel (?order=<id>) over the board or
// the list. A ready card opens the delivery panel instead of posting an
// advance; voiding a delivery asks first.
export function ProductionContent() {
  const [params, setParams] = useQueryStates(PRODUCTION_URL_STATE);
  const commitSearch = useCallback((text: string) => void setParams({ q: text.trim() || null }), [setParams]);
  const commitCustomer = useCallback((text: string) => void setParams({ customer: text.trim() || null }), [setParams]);
  const [search, setSearch] = useDebouncedText(params.q, commitSearch);
  const [customer, setCustomer] = useDebouncedText(params.customer, commitCustomer);
  const { filtersOpen } = useBoardState();
  const { setFiltersOpen, setDeliveringId, setVoidingOrder } = useBoardActions();
  const { permissions } = useSession();
  const move = useMoveOrder();

  const wall = params.display === "wall";
  const range = params.from && params.to ? { from: params.from, to: params.to } : null;
  const linkedFilter = linkedFilterLabel(params);
  const filtered = params.q !== "" || params.customer !== "" || range !== null || linkedFilter !== null;
  const today = todayInBogota();
  const list = useProductionOrders(
    { q: params.q, customer: params.customer, ...statusAndDateFilters(params, range, today) },
    { background: wall },
  );

  // The last opened order stays mounted while the panel closes.
  const [shownOrder, setShownOrder] = useState(params.order);
  if (params.order !== null && params.order !== shownOrder) setShownOrder(params.order);

  const clearFilters = () => {
    setSearch("");
    setCustomer("");
    void setParams({ q: null, customer: null, from: null, to: null, status: null, overdue: null });
  };
  const forward = (order: ProductionOrderSummary) =>
    order.status === "ready" ? setDeliveringId(order.id) : move.mutate({ order, type: "advance" });
  const back = (order: ProductionOrderSummary) =>
    order.status === "delivered" ? setVoidingOrder(order) : move.mutate({ order, type: "undo" });

  const frame = (wallMode: boolean) => (
    <ProductionBoardFrame
      orders={list.data}
      loading={list.isPending}
      error={list.error?.message ?? null}
      onRetry={() => void list.refetch()}
      today={today}
      permissions={permissions}
      wall={wallMode}
      filtered={filtered}
      onForward={forward}
      onBack={back}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Producción"
        actions={
          <ProductionHeaderActions
            view={params.view}
            onViewChange={(view) => void setParams({ view: view === "board" ? null : view })}
            onWallDisplay={() => void setParams({ display: "wall" })}
          />
        }
      />
      <ProductionFilters
        search={search}
        onSearchChange={setSearch}
        customer={customer}
        onCustomerChange={setCustomer}
        range={range}
        onRangeChange={(next) => void setParams({ from: next.from, to: next.to })}
        linkedFilter={linkedFilter}
        onRemoveLinkedFilter={() => void setParams({ status: null, overdue: null })}
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        onClear={clearFilters}
      />
      {params.view === "list" ? (
        <ProductionTable
          orders={list.data ?? []}
          today={today}
          loading={list.isPending}
          error={list.error?.message ?? null}
          onRetry={() => void list.refetch()}
          filtered={filtered}
          onClearFilters={clearFilters}
          onOpen={(order) => void setParams({ order: order.id })}
        />
      ) : (
        !wall && frame(false)
      )}
      {wall && <WallDisplay onExit={() => void setParams({ display: null })}>{frame(true)}</WallDisplay>}
      {!wall && shownOrder !== null && (
        <OrderDetailPanel
          key={shownOrder}
          orderId={shownOrder}
          open={params.order !== null}
          onClose={() => void setParams({ order: null })}
        />
      )}
      <ProductionDialogs />
    </div>
  );
}
