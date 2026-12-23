"use client";

import { FileSearchIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { useCallback, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useOrderCompanies } from "@/features/orders/api/use-order-companies";
import { useOrders } from "@/features/orders/api/use-orders";
import { OrderFilters } from "@/features/orders/components/order-filters";
import { OrderPanel } from "@/features/orders/components/order-panel";
import { OrdersTable } from "@/features/orders/components/orders-table";
import { PlateLookupPanel } from "@/features/orders/components/plate-lookup-panel";
import { useDebouncedText } from "@/features/orders/hooks/use-debounced-text";
import { hasOrderFilters, orderExportHref } from "@/features/orders/schemas";
import { ORDERS_URL_STATE } from "@/features/orders/url-state";

const CLEARED = { q: null, from: null, to: null, customer: null, company: null, payment_method: null, status: null };

// /orders: every filter, the open order (?order=) and the open *Buscar por
// archivo* panel (?lookup=1) live in the URL, so a reload or a shared link
// restores them. The search and the customer reach
// the URL after a pause in typing.
export function OrdersView() {
  const [params, setParams] = useQueryStates(ORDERS_URL_STATE);
  const filters = {
    q: params.q,
    from: params.from,
    to: params.to,
    customer: params.customer,
    company: params.company,
    paymentMethod: params.payment_method,
    status: params.status,
  };
  const commitSearch = useCallback((text: string) => void setParams({ q: text.trim() || null }), [setParams]);
  const commitCustomer = useCallback((text: string) => void setParams({ customer: text.trim() || null }), [setParams]);
  const [search, setSearch] = useDebouncedText(params.q, commitSearch);
  const [customer, setCustomer] = useDebouncedText(params.customer, commitCustomer);
  const [filtersOpen, setFiltersOpen] = useState(
    params.customer !== "" || params.company !== null || params.from !== null || params.payment_method !== null || params.status !== null,
  );
  const list = useOrders(filters);
  const companies = useOrderCompanies();

  // The last opened order stays mounted while the panel closes.
  const [shownId, setShownId] = useState(params.order);
  if (params.order !== null && params.order !== shownId) setShownId(params.order);
  // The lookup panel stays mounted once opened: an order opened from its
  // result takes its place, one sheet at a time, and closing it brings the
  // result back.
  const [lookupShown, setLookupShown] = useState(params.lookup === true);
  if (params.lookup === true && !lookupShown) setLookupShown(true);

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
          <Button variant="ghost" onClick={() => void setParams({ lookup: true })}>
            <FileSearchIcon aria-hidden="true" />
            Buscar por archivo
          </Button>
        }
      />
      <OrderFilters
        search={search}
        onSearchChange={setSearch}
        customer={customer}
        onCustomerChange={setCustomer}
        companies={companies}
        company={params.company}
        onCompanyChange={(company) => void setParams({ company })}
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
      {lookupShown && (
        <PlateLookupPanel
          open={params.lookup === true && params.order === null}
          onClose={() => void setParams({ lookup: null })}
          onOpenOrder={(orderId) => void setParams({ order: orderId })}
        />
      )}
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
