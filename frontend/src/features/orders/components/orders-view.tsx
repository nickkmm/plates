"use client";

import { FileSearchIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { useCallback, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useOrders } from "@/features/orders/api/use-orders";
import { OrderFilters } from "@/features/orders/components/order-filters";
import { OrderPanel } from "@/features/orders/components/order-panel";
import { OrdersTable } from "@/features/orders/components/orders-table";
import { useDebouncedText } from "@/features/orders/hooks/use-debounced-text";
import { hasOrderFilters, orderExportHref } from "@/features/orders/schemas";
import { ORDERS_URL_STATE } from "@/features/orders/url-state";

const CLEARED = { q: null, from: null, to: null, customer: null, payment_method: null, status: null };

// /orders: every filter and the open order (?order=) live in the URL, so a
// reload or a shared link restores them. The search and the customer reach
// the URL after a pause in typing.
export function OrdersView() {
  const [params, setParams] = useQueryStates(ORDERS_URL_STATE);
  const filters = {
    q: params.q,
    from: params.from,
    to: params.to,
    customer: params.customer,
    paymentMethod: params.payment_method,
    status: params.status,
  };
  const commitSearch = useCallback((text: string) => void setParams({ q: text.trim() || null }), [setParams]);
  const commitCustomer = useCallback((text: string) => void setParams({ customer: text.trim() || null }), [setParams]);
  const [search, setSearch] = useDebouncedText(params.q, commitSearch);
  const [customer, setCustomer] = useDebouncedText(params.customer, commitCustomer);
  const [filtersOpen, setFiltersOpen] = useState(
    params.customer !== "" || params.from !== null || params.payment_method !== null || params.status !== null,
  );
  const list = useOrders(filters);

  // The last opened order stays mounted while the panel closes.
  const [shownId, setShownId] = useState(params.order);
  if (params.order !== null && params.order !== shownId) setShownId(params.order);

  const clearFilters = () => {
    setSearch("");
    setCustomer("");
    void setParams(CLEARED);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pedidos"
        actions={
          <Button variant="ghost" asChild>
            {/* The Flask search by file: a full page load, never next/link. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/records/search-pdf">
              <FileSearchIcon aria-hidden="true" />
              Buscar por archivo
            </a>
          </Button>
        }
      />
      <OrderFilters
        search={search}
        onSearchChange={setSearch}
        customer={customer}
        onCustomerChange={setCustomer}
        range={params.from && params.to ? { from: params.from, to: params.to } : null}
        onRangeChange={(range) => void setParams({ from: range.from, to: range.to })}
        paymentMethod={params.payment_method}
        onPaymentMethodChange={(value) => void setParams({ payment_method: value })}
        status={params.status}
        onStatusChange={(value) => void setParams({ status: value })}
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        exportHref={orderExportHref(filters)}
        onClear={clearFilters}
      />
      <OrdersTable
        orders={list.data ?? []}
        loading={list.isPending}
        error={list.error?.message ?? null}
        onRetry={() => void list.refetch()}
        filtered={hasOrderFilters(filters)}
        onClearFilters={clearFilters}
        onOpen={(row) => void setParams({ order: row.id })}
      />
      {shownId !== null && (
        <OrderPanel
          key={shownId}
          orderId={shownId}
          open={params.order !== null}
          onClose={() => void setParams({ order: null })}
        />
      )}
    </div>
  );
}
