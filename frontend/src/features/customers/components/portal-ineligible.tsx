import { Button } from "@/components/ui/button";
import type { PortalIneligibility } from "@/features/customers/schemas";

type PortalIneligibleProps = {
  reason: PortalIneligibility;
  /** Moves focus to the form field that fixes the reason. */
  onEditField: (field: PortalIneligibility["field"]) => void;
};

// In place of Crear usuario while the stored customer can't have portal users.
export function PortalIneligible({ reason, onEditField }: PortalIneligibleProps) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border bg-muted/50 p-4">
      <p className="text-sm leading-normal text-foreground">{reason.message}</p>
      <Button variant="ghost" size="sm" onClick={() => onEditField(reason.field)}>
        {reason.field === "type" ? "Editar tipo" : "Completar documento"}
      </Button>
    </div>
  );
}
