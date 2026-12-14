import { useId } from "react";
import { Button } from "@/components/ui/button";
import { deleteBlockedReason, type RoleDetail } from "@/features/roles/schemas";

type DeleteRoleSectionProps = { role: RoleDetail; onDelete: () => void };

// "Eliminar rol" at the bottom of the edit panel. A system role or one that
// users hold can't be deleted: the button is off and says why, in place.
export function DeleteRoleSection({ role, onDelete }: DeleteRoleSectionProps) {
  const reasonId = `${useId()}-reason`;
  const reason = deleteBlockedReason(role);

  return (
    <div className="flex flex-col items-start gap-2 border-t pt-6">
      <Button
        variant="destructive"
        disabled={reason !== null}
        aria-describedby={reason ? reasonId : undefined}
        onClick={onDelete}
      >
        Eliminar rol
      </Button>
      {reason && (
        <p id={reasonId} className="text-sm leading-normal text-muted-foreground">
          {reason}
        </p>
      )}
    </div>
  );
}
