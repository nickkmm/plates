import {
  FlexRender,
  type ReactTable,
  type Row,
  type RowData,
} from "@tanstack/react-table";
import { cn } from "cn";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { SkeletonTableRows } from "@/components/skeleton-variants";
import type { DataTableFeatures } from "./features";

type DataTableBodyProps<TData extends RowData> = {
  table: ReactTable<DataTableFeatures, TData>;
  loading: boolean;
  loadingRows: number;
  empty?: ReactNode;
  error?: ReactNode;
  onRowClick?: (row: TData) => void;
};

// The rows, or one of the states that replaces them: error first, then the
// loading skeleton, then the empty slot.
export function DataTableBody<TData extends RowData>({
  table,
  loading,
  loadingRows,
  empty,
  error,
  onRowClick,
}: DataTableBodyProps<TData>) {
  const columnCount = table.getVisibleLeafColumns().length;
  const rows = table.getRowModel().rows;

  if (!error && loading) {
    return (
      <tbody aria-hidden="true">
        <SkeletonTableRows rows={loadingRows} columns={columnCount} />
      </tbody>
    );
  }

  if (error || rows.length === 0) {
    return (
      <tbody>
        <tr>
          <td colSpan={columnCount} className="p-0">
            {error ?? empty}
          </td>
        </tr>
      </tbody>
    );
  }

  return (
    <tbody>
      {rows.map((row) => (
        <DataTableRow key={row.id} row={row} onRowClick={onRowClick} />
      ))}
    </tbody>
  );
}

// A click on a control inside the row (a checkbox, a link) is that control's,
// not the row's.
function fromControl(event: MouseEvent<HTMLTableRowElement>) {
  const control = (event.target as Element).closest(
    "button, a, input, select, textarea, [role=checkbox]",
  );
  return control !== null && event.currentTarget.contains(control);
}

function DataTableRow<TData extends RowData>({
  row,
  onRowClick,
}: {
  row: Row<DataTableFeatures, TData>;
  onRowClick?: (row: TData) => void;
}) {
  const handleClick = (event: MouseEvent<HTMLTableRowElement>) => {
    if (!fromControl(event)) onRowClick?.(row.original);
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.key === "Enter" && event.target === event.currentTarget) {
      event.preventDefault();
      onRowClick?.(row.original);
    }
  };

  return (
    <tr
      data-state={row.getIsSelected() ? "selected" : undefined}
      tabIndex={onRowClick ? 0 : undefined}
      onClick={onRowClick ? handleClick : undefined}
      onKeyDown={onRowClick ? handleKeyDown : undefined}
      className={cn(
        "border-b transition-colors last:border-0 hover:bg-muted/50 data-[state=selected]:bg-muted",
        onRowClick &&
          "cursor-pointer outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
      )}
    >
      {row.getVisibleCells().map((cell) => (
        <td key={cell.id} className="h-11 px-3 py-2 align-middle whitespace-nowrap">
          <FlexRender cell={cell} />
        </td>
      ))}
    </tr>
  );
}
