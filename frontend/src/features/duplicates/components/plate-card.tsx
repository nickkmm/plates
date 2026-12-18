import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import { PlateNumber } from "@/features/duplicates/components/plate-number";
import { type CollidingPlate, MISSING, plateFacts } from "@/features/duplicates/schemas";

// One plate alone with its fields: the flagged one without a match, or the
// match beside the edit form.
export function PlateCard({ title, plate }: { title: string; plate: CollidingPlate }) {
  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <div className="flex flex-col items-start gap-2">
        <h2 className="text-sm text-muted-foreground">{title}</h2>
        <PlateNumber plate={plate} large />
        {plate.is_voided && <StatusBadge tone="neutral" label="Anulada" />}
      </div>
      <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        {plateFacts(plate).map((fact) => (
          <div key={fact.key} className="contents">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className={cn("break-words", fact.value === MISSING ? "text-muted-foreground" : "text-foreground")}>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
