import { cn } from "cn";
import { EqualNotIcon } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { PlateNumber } from "@/features/duplicates/components/plate-number";
import { type CollidingPlate, comparePlates, MISSING } from "@/features/duplicates/schemas";

const CELL = "px-2 py-2.5 text-left align-top font-normal break-words sm:px-4";

function Value({ children }: { children: string }) {
  return <td className={cn(CELL, children === MISSING ? "text-muted-foreground" : "text-foreground")}>{children}</td>;
}

// The flagged plate and one match side by side, one row per field. A row that
// differs says "Diferente" beside its label, on a tint.
export function PlateComparison({ plate, match }: { plate: CollidingPlate; match: CollidingPlate }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <table className="w-full table-fixed text-sm">
        <caption className="sr-only">La placa marcada y su coincidencia</caption>
        <colgroup>
          <col className="w-[28%] sm:w-1/4" />
          <col />
          <col />
        </colgroup>
        <thead>
          <tr className="border-b">
            <td className={CELL} />
            <th scope="col" className={CELL}>
              <span className="flex flex-col items-start gap-2 text-muted-foreground">
                Placa marcada
                <PlateNumber plate={plate} large />
                {plate.is_voided && <StatusBadge tone="neutral" label="Anulada" />}
              </span>
            </th>
            <th scope="col" className={CELL}>
              <span className="flex flex-col items-start gap-2 text-muted-foreground">
                Coincidencia
                <PlateNumber plate={match} large />
              </span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {comparePlates(plate, match).map((fact) => (
            <tr key={fact.key} data-differs={fact.differs} className={fact.differs ? "bg-warning-tint" : undefined}>
              <th scope="row" className={cn(CELL, "text-muted-foreground", fact.differs && "text-foreground")}>
                {fact.label}
                {fact.differs && " "}
                {fact.differs && (
                  <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-warning">
                    <EqualNotIcon aria-hidden="true" className="size-3.5 shrink-0" />
                    Diferente
                  </span>
                )}
              </th>
              <Value>{fact.value}</Value>
              <Value>{fact.match}</Value>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
