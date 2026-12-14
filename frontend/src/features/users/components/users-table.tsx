import { useMemo } from "react";
import { createDataTableColumnHelper, DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { type ManagedUser, roleLabelsText } from "@/features/users/schemas";
import { formatDate } from "@/lib/format";

type UsersTableProps = {
  users: ManagedUser[];
  /** Each internal role name's label, from GET /api/roles. */
  roleLabels: ReadonlyMap<string, string>;
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
  /** A search or a filter is on: the empty state offers to clear it. */
  filtered?: boolean;
  onClearFilters?: () => void;
  /** Opens the create panel; the empty state offers it. */
  onCreate?: () => void;
  onOpen: (user: ManagedUser) => void;
};

const helper = createDataTableColumnHelper<ManagedUser>();

// The users list in the API's order (by id): a click or Enter on a row opens the user.
export function UsersTable({
  users,
  roleLabels,
  loading = false,
  error = null,
  onRetry,
  filtered = false,
  onClearFilters,
  onCreate,
  onOpen,
}: UsersTableProps) {
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("username", {
          header: "Usuario",
          cell: ({ getValue }) => <span className="font-medium wrap-anywhere">{getValue()}</span>,
        }),
        helper.accessor((row) => roleLabelsText(row.roles, roleLabels), {
          id: "roles",
          header: "Roles",
          cell: ({ getValue }) => {
            const text = getValue();
            return text === "Sin roles" ? <span className="text-muted-foreground">{text}</span> : text;
          },
        }),
        helper.accessor((row) => (row.active ? "Activo" : "Inactivo"), {
          id: "active",
          header: "Estado",
          cell: ({ row }) =>
            row.original.active ? (
              <StatusBadge tone="success" label="Activo" />
            ) : (
              <StatusBadge tone="neutral" label="Inactivo" />
            ),
        }),
        helper.accessor((row) => row.created_at ?? "", {
          id: "created_at",
          header: () => <span className="block text-right">Creado</span>,
          meta: { label: "Creado" },
          cell: ({ row }) => (
            <span className="block text-right tabular-nums">
              {row.original.created_at ? (
                formatDate(row.original.created_at)
              ) : (
                <span className="text-muted-foreground">Sin fecha</span>
              )}
            </span>
          ),
        }),
      ]),
    [roleLabels],
  );

  const showCount = !loading && !error && users.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        label="Usuarios"
        columns={columns}
        data={users}
        getRowId={(row) => String(row.id)}
        onRowClick={onOpen}
        loading={loading}
        loadingLabel="Cargando usuarios"
        error={
          error && (
            <EmptyState
              message={`No pudimos cargar los usuarios. ${error}`}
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
              message="Sin usuarios que coincidan con los filtros"
              action={
                <Button variant="ghost" onClick={onClearFilters}>
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <EmptyState
              message="Sin usuarios todavía"
              action={
                onCreate && (
                  <Button variant="ghost" onClick={onCreate}>
                    Nuevo usuario
                  </Button>
                )
              }
            />
          )
        }
      />
      {/* Mounted while empty, so a screen reader hears the count change. */}
      <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
        {showCount && (users.length === 1 ? "1 usuario" : `${users.length} usuarios`)}
      </p>
    </div>
  );
}
