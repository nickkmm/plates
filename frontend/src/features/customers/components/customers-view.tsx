"use client";

import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useCallback, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { useCustomers } from "@/features/customers/api/use-customers";
import { CustomerFilters } from "@/features/customers/components/customer-filters";
import { CustomerPanel } from "@/features/customers/components/customer-panel";
import { CustomersTable } from "@/features/customers/components/customers-table";
import { useDebouncedSearch } from "@/features/customers/hooks/use-debounced-search";

const URL_STATE = {
  q: parseAsString.withDefault(""),
  type: parseAsString.withDefault(""),
  customer: parseAsInteger,
};

// /customers: the search (?q=), the type filter (?type=) and the open
// customer (?customer=) live in the URL, so a reload or a shared link
// restores them.
export function CustomersView() {
  const [{ q, type, customer }, setParams] = useQueryStates(URL_STATE);
  const commitSearch = useCallback((text: string) => void setParams({ q: text.trim() || null }), [setParams]);
  const [search, setSearch] = useDebouncedSearch(q, commitSearch);
  const list = useCustomers({ q, type });

  // The last opened customer stays mounted while the panel closes.
  const [shownId, setShownId] = useState(customer);
  if (customer !== null && customer !== shownId) setShownId(customer);

  const clearFilters = () => {
    setSearch("");
    void setParams({ q: null, type: null });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Clientes" />
      <CustomerFilters
        search={search}
        onSearchChange={setSearch}
        type={type}
        onTypeChange={(next) => void setParams({ type: next || null })}
        onClear={clearFilters}
      />
      <CustomersTable
        customers={list.data ?? []}
        loading={list.isPending}
        error={list.error?.message ?? null}
        onRetry={() => void list.refetch()}
        filtered={q !== "" || type !== ""}
        onClearFilters={clearFilters}
        onOpen={(row) => void setParams({ customer: row.id })}
      />
      {shownId !== null && (
        <CustomerPanel
          key={shownId}
          customerId={shownId}
          open={customer !== null}
          onClose={() => void setParams({ customer: null })}
        />
      )}
    </div>
  );
}
