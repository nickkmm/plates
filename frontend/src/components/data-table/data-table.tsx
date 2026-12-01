"use client";

import {
  functionalUpdate,
  useTable,
  type ColumnVisibilityState,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { cn } from "cn";
import { useMemo, type ReactNode } from "react";
import { DataTableBody } from "./data-table-body";
import { DataTableColumnsMenu } from "./data-table-columns-menu";
import { DataTableHead } from "./data-table-head";
import { dataTableFeatures, type DataTableColumnDef } from "./features";
import { selectionColumn } from "./selection-column";
import { useControllableState } from "./use-controllable-state";

const NO_SORTING: SortingState = [];
const NO_SELECTION: RowSelectionState = {};
const ALL_VISIBLE: ColumnVisibilityState = {};

export type DataTableProps<TData extends RowData> = {
  columns: DataTableColumnDef<TData>[];
  data: TData[];
  /** The table's accessible name. */
  label: string;
  getRowId?: (row: TData, index: number) => string;
  onRowClick?: (row: TData) => void;
  loading?: boolean;
  loadingRows?: number;
  loadingLabel?: string;
  empty?: ReactNode;
  error?: ReactNode;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  enableRowSelection?: boolean;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: (selection: RowSelectionState) => void;
  onSelectedRowsChange?: (rows: TData[]) => void;
  selectAllLabel?: string;
  selectRowLabel?: string;
  enableColumnVisibility?: boolean;
  columnVisibility?: ColumnVisibilityState;
  onColumnVisibilityChange?: (visibility: ColumnVisibilityState) => void;
  columnsLabel?: string;
  className?: string;
};

// A presentational table: rows come in through `data`, never fetched here.
// It scrolls inside its own container (both ways) with a sticky header, so a
// wide table never makes the page scroll sideways.
export function DataTable<TData extends RowData>({
  columns,
  data,
  label,
  getRowId,
  onRowClick,
  loading = false,
  loadingRows = 5,
  loadingLabel = "Cargando",
  empty,
  error,
  enableRowSelection = false,
  onSelectedRowsChange,
  selectAllLabel = "Seleccionar todas las filas",
  selectRowLabel = "Seleccionar fila",
  enableColumnVisibility = false,
  columnsLabel = "Columnas",
  className,
  ...state
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useControllableState(state.sorting, state.onSortingChange, NO_SORTING);
  const [rowSelection, setRowSelection] = useControllableState(
    state.rowSelection,
    state.onRowSelectionChange,
    NO_SELECTION,
  );
  const [columnVisibility, setColumnVisibility] = useControllableState(
    state.columnVisibility,
    state.onColumnVisibilityChange,
    ALL_VISIBLE,
  );

  const allColumns = useMemo(
    () =>
      enableRowSelection
        ? [selectionColumn<TData>(selectAllLabel, selectRowLabel), ...columns]
        : columns,
    [enableRowSelection, selectAllLabel, selectRowLabel, columns],
  );

  const table = useTable({
    features: dataTableFeatures,
    columns: allColumns,
    data,
    getRowId,
    enableRowSelection,
    state: { sorting, rowSelection, columnVisibility },
    onSortingChange: (updater) => setSorting(functionalUpdate(updater, sorting)),
    onRowSelectionChange: (updater) => {
      const next = functionalUpdate(updater, rowSelection);
      setRowSelection(next);
      // Row ids are getRowId's, or the row index as TanStack's default.
      onSelectedRowsChange?.(
        data.filter((row, index) => next[getRowId ? getRowId(row, index) : String(index)]),
      );
    },
    onColumnVisibilityChange: (updater) =>
      setColumnVisibility(functionalUpdate(updater, columnVisibility)),
  });

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      {enableColumnVisibility && (
        <div className="flex justify-end">
          <DataTableColumnsMenu table={table} label={columnsLabel} />
        </div>
      )}
      <div
        role="group"
        aria-label={label}
        tabIndex={0}
        className="max-h-[70dvh] overflow-auto rounded-lg border bg-card outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <table aria-label={label} aria-busy={loading || undefined} className="w-full text-sm">
          <DataTableHead table={table} />
          <DataTableBody
            table={table}
            loading={loading}
            loadingRows={loadingRows}
            empty={empty}
            error={error}
            onRowClick={onRowClick}
          />
        </table>
      </div>
      <span role="status" className="sr-only">
        {loading ? loadingLabel : ""}
      </span>
    </div>
  );
}
