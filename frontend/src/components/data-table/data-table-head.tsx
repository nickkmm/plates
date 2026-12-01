import {
  FlexRender,
  type Header,
  type ReactTable,
  type RowData,
} from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react";
import type { DataTableFeatures } from "./features";

const ARIA_SORT = { asc: "ascending", desc: "descending", none: "none" } as const;

// The sticky header row. A sortable column's header is a button, and the
// cell carries aria-sort so screen readers announce the order.
export function DataTableHead<TData extends RowData>({
  table,
}: {
  table: ReactTable<DataTableFeatures, TData>;
}) {
  return (
    <thead className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)]">
      {table.getHeaderGroups().map((group) => (
        <tr key={group.id}>
          {group.headers.map((header) => (
            <HeaderCell key={header.id} header={header} />
          ))}
        </tr>
      ))}
    </thead>
  );
}

function HeaderCell<TData extends RowData>({
  header,
}: {
  header: Header<DataTableFeatures, TData, unknown>;
}) {
  const column = header.column;
  const canSort = column.getCanSort();
  const sorted = column.getIsSorted();
  const content = header.isPlaceholder ? null : <FlexRender header={header} />;
  const Icon = sorted === "asc" ? ArrowUpIcon : sorted === "desc" ? ArrowDownIcon : ArrowUpDownIcon;

  return (
    <th
      scope="col"
      aria-sort={canSort ? ARIA_SORT[sorted || "none"] : undefined}
      className="h-11 px-3 text-left align-middle font-semibold whitespace-nowrap text-foreground"
    >
      {canSort ? (
        <button
          type="button"
          onClick={column.getToggleSortingHandler()}
          className="-mx-2 inline-flex h-11 items-center gap-1.5 rounded-md px-2 outline-none hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring"
        >
          {content}
          <Icon
            aria-hidden="true"
            className={sorted ? "size-4" : "size-4 text-muted-foreground"}
          />
        </button>
      ) : (
        content
      )}
    </th>
  );
}
