import type { ReactNode } from "react";

export type Field = { label: string; value: ReactNode };

// Label and value pairs; a field with no value is left out.
export function FieldList({ fields }: { fields: Field[] }) {
  const shown = fields.filter((field) => field.value !== null && field.value !== undefined && field.value !== "");
  if (shown.length === 0) return null;
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
      {shown.map((field) => (
        <div key={field.label} className="contents">
          <dt className="text-muted-foreground">{field.label}</dt>
          <dd className="min-w-0 break-words text-foreground">{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}
