import { useMemo } from "react";
import { createDataTableColumnHelper, DataTable } from "@/components/data-table";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { permissionCountText, type RoleSummary } from "@/features/roles/schemas";

type RolesTableProps = {
  roles: RoleSummary[];
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
  /** Opens the create panel; the empty state offers it. */
  onCreate?: () => void;
  onOpen: (role: RoleSummary) => void;
};

const helper = createDataTableColumnHelper<RoleSummary>();

const columns = helper.columns([
  helper.accessor("label", {
    header: "Rol",
    cell: ({ row }) => (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium wrap-anywhere">{row.original.label}</span>
        {row.original.is_system && <StatusBadge tone="neutral" label="Del sistema" sign={false} className="text-muted-foreground" />}
      </span>
    ),
  }),
  helper.accessor((row) => permissionCountText(row), { id: "permissions", header: "Permisos" }),
  helper.accessor("user_count", {
    header: () => <span className="block text-right">Usuarios</span>,
    meta: { label: "Usuarios" },
    cell: ({ getValue }) => <span className="block text-right tabular-nums">{getValue()}</span>,
  }),
]);

// The roles in the API's order (system roles first, then by label): a click
// or Enter on a row opens the role. The internal name is never shown.
export function RolesTable({ roles, loading = false, error = null, onRetry, onCreate, onOpen }: RolesTableProps) {
  const showCount = !loading && !error && roles.length > 0;
  const empty = useMemo(
    () => (
      <EmptyState
        message="Sin roles todavía"
        action={
          onCreate && (
            <Button variant="ghost" onClick={onCreate}>
              Nuevo rol
            </Button>
          )
        }
      />
    ),
    [onCreate],
  );

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        label="Roles"
        columns={columns}
        data={roles}
        getRowId={(row) => row.name}
        onRowClick={onOpen}
        loading={loading}
        loadingLabel="Cargando roles"
        error={
          error && (
            <EmptyState
              message={`No pudimos cargar los roles. ${error}`}
              action={
                <Button variant="ghost" onClick={onRetry}>
                  Reintentar
                </Button>
              }
            />
          )
        }
        empty={empty}
      />
      {/* Mounted while empty, so a screen reader hears the count change. */}
      <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
        {showCount && (roles.length === 1 ? "1 rol" : `${roles.length} roles`)}
      </p>
    </div>
  );
}
