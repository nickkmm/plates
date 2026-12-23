import { useMemo } from "react";
import { createDataTableColumnHelper, DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { type CustomerSummary, lacksData } from "@/features/customers/schemas";

type CustomersTableProps = {
  customers: CustomerSummary[];
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
  /** A search or a type filter is on: the empty state offers to clear it. */
  filtered?: boolean;
  onClearFilters?: () => void;
  onOpen: (customer: CustomerSummary) => void;
};

const helper = createDataTableColumnHelper<CustomerSummary>();

// The customers list: a click or Enter on a row opens the customer.
export function CustomersTable({
  customers,
  loading = false,
  error = null,
  onRetry,
  filtered = false,
  onClearFilters,
  onOpen,
}: CustomersTableProps) {
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("name", {
          header: "Nombre",
          cell: ({ row }) => (
            <span className="flex items-center gap-2">
              <span className="font-medium">{row.original.name}</span>
              {row.original.parent && <span className="text-muted-foreground">· {row.original.parent.name}</span>}
              {lacksData(row.original) && <StatusBadge tone="warning" label="Sin datos" />}
            </span>
          ),
        }),
        helper.accessor((row) => row.type ?? "", { id: "type", header: "Tipo" }),
        helper.accessor((row) => row.document_type ?? "", { id: "document_type", header: "Tipo doc." }),
        helper.accessor((row) => row.document_number ?? "", { id: "document_number", header: "N° documento" }),
        helper.accessor((row) => row.phone ?? "", { id: "phone", header: "Teléfono" }),
        helper.accessor((row) => row.municipality ?? "", { id: "municipality", header: "Municipio" }),
      ]),
    [],
  );

  const showCount = !loading && !error && customers.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        label="Clientes"
        columns={columns}
        data={customers}
        getRowId={(row) => String(row.id)}
        onRowClick={onOpen}
        loading={loading}
        loadingLabel="Cargando clientes"
        error={
          error && (
            <EmptyState
              message={`No pudimos cargar los clientes. ${error}`}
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
              message="Sin clientes que coincidan con la búsqueda"
              action={
                <Button variant="ghost" onClick={onClearFilters}>
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <EmptyState message="Sin clientes todavía" />
          )
        }
      />
      {/* Mounted while empty, so a screen reader hears the count change. */}
      <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
        {showCount && (customers.length === 1 ? "1 cliente" : `${customers.length} clientes`)}
      </p>
    </div>
  );
}
