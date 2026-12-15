import type { ReactNode } from "react";

export type DetailItem = { label: string; value: ReactNode };

/** What a missing value shows, everywhere in the order panel. */
export function Missing() {
  return <span className="text-muted-foreground">Sin dato</span>;
}

// Label and value rows with hairlines between them. A null, undefined or
// blank value shows "Sin dato".
export function DetailList({ items }: { items: DetailItem[] }) {
  return (
    <dl className="flex flex-col text-sm">
      {items.map(({ label, value }) => (
        <div key={label} className="grid grid-cols-[minmax(7rem,40%)_1fr] gap-3 border-b py-2 last:border-0">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words text-foreground">
            {value === null || value === undefined || value === "" ? <Missing /> : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// One section of the order panel: a heading and its content.
export function DetailSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
