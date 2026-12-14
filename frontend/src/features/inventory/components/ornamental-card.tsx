import { useId } from "react";
import { platesMadeLabel } from "@/features/inventory/schemas";

// ORNAMENTAL plates use no Lámina: only a count of the plates made. The
// dashed frame sets it apart from the material cards.
export function OrnamentalCard({ count }: { count: number }) {
  const titleId = useId();

  return (
    <article aria-labelledby={titleId} className="flex flex-col gap-4 rounded-lg border border-dashed bg-card p-4">
      <h2 id={titleId} className="text-sm font-semibold text-foreground">
        ORNAMENTAL
      </h2>
      <div className="flex flex-col gap-1">
        <p className="text-4xl leading-none font-semibold text-foreground tabular-nums">{count}</p>
        <p className="text-sm text-muted-foreground">{platesMadeLabel(count)}</p>
      </div>
    </article>
  );
}
