import type { ReactNode } from "react";

export type Fact = { label: string; value: ReactNode };

const MISSING = "Sin dato";

// Label and value pairs, side by side from sm up. An empty value reads
// "Sin dato".
export function FactList({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-[minmax(9rem,max-content)_1fr] sm:gap-y-2">
      {facts.map((fact) => (
        <div key={fact.label} className="contents">
          <dt className="pt-1 text-muted-foreground sm:pt-0">{fact.label}</dt>
          <dd className="min-w-0 break-words text-foreground">
            {fact.value === null || fact.value === undefined || fact.value === "" ? (
              <span className="text-muted-foreground">{MISSING}</span>
            ) : (
              fact.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
