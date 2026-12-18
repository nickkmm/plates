import { PackageCheckIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";

type OrderPanelActionsProps = {
  canEdit: boolean;
  /** production.deliver on an order ready to be delivered. */
  canDeliver: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDeliver: () => void;
  onDelete: () => void;
};

// The order panel's footer in read mode: each action only with its
// permission. The destructive one stands apart, on the left.
export function OrderPanelActions({ canEdit, canDeliver, canDelete, onEdit, onDeliver, onDelete }: OrderPanelActionsProps) {
  return (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      {canDelete && (
        <Button variant="ghost" onClick={onDelete} className="mr-auto text-danger hover:bg-danger-tint">
          <Trash2Icon aria-hidden="true" />
          Eliminar pedido
        </Button>
      )}
      {canEdit && (
        <Button variant="ghost" onClick={onEdit}>
          <PencilIcon aria-hidden="true" />
          Editar
        </Button>
      )}
      {canDeliver && (
        <Button variant="primary" onClick={onDeliver}>
          <PackageCheckIcon aria-hidden="true" />
          Entregar
        </Button>
      )}
    </div>
  );
}
