import { createDataTableColumnHelper, DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import type { BlankPreparation } from "@/features/inventory/schemas";
import { formatDate, formatDateTime } from "@/lib/format";

type BlankPreparationsTableProps = {
  preparations: BlankPreparation[];
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
  /** Opens the form; the empty state offers it. */
  onRegister?: () => void;
};

function Muted({ text }: { text: string }) {
  return <span className="text-muted-foreground">{text}</span>;
}

const helper = createDataTableColumnHelper<BlankPreparation>();

const COLUMNS = helper.columns([
  helper.accessor((row) => row.prep_date ?? "", {
    id: "prep_date",
    header: "Fecha",
    enableSorting: false,
    cell: ({ row }) => (row.original.prep_date ? formatDate(row.original.prep_date) : <Muted text="Sin fecha" />),
  }),
  helper.accessor("category", { header: "Categoría", enableSorting: false }),
  helper.accessor("quantity", {
    header: () => <span className="block text-right">Cantidad</span>,
    meta: { label: "Cantidad" },
    enableSorting: false,
    cell: ({ getValue }) => <span className="block text-right tabular-nums">{getValue()}</span>,
  }),
  helper.accessor((row) => row.prepared_by ?? "", {
    id: "prepared_by",
    header: "Alistado por",
    enableSorting: false,
    cell: ({ row }) => row.original.prepared_by ?? <Muted text="Sin nombre" />,
  }),
  helper.accessor("created_at", {
    header: "Registrado",
    enableSorting: false,
    cell: ({ getValue }) => <span className="tabular-nums">{formatDateTime(getValue())}</span>,
  }),
]);

// The newest Alistamientos, as the API orders them (newest first). Narrow
// screens scroll the table inside its frame.
export function BlankPreparationsTable({
  preparations,
  loading = false,
  error = null,
  onRetry,
  onRegister,
}: BlankPreparationsTableProps) {
  return (
    <DataTable
      label="Alistamientos recientes"
      columns={COLUMNS}
      data={preparations}
      getRowId={(row) => String(row.id)}
      loading={loading}
      loadingLabel="Cargando alistamientos"
      error={
        error && (
          <EmptyState
            message={`No pudimos cargar el inventario. ${error}`}
            action={
              <Button variant="ghost" onClick={onRetry}>
                Reintentar
              </Button>
            }
          />
        )
      }
      empty={
        <EmptyState
          message="Sin alistamientos todavía"
          action={
            onRegister && (
              <Button variant="ghost" onClick={onRegister}>
                Registrar alistamiento
              </Button>
            )
          }
        />
      }
    />
  );
}
