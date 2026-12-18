import { ConfirmDialog } from "@/components/confirm-dialog";
import type { DuplicatePlate } from "@/features/duplicates/schemas";
import { formatPlate } from "@/lib/format";

type DeletePlateDialogProps = {
  plate: DuplicatePlate;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  saving: boolean;
};

// Names the plate and the order it is deleted from.
export function DeletePlateDialog({ plate, open, onOpenChange, onConfirm, saving }: DeletePlateDialogProps) {
  const { plate_number: number, order } = plate;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !saving && onOpenChange(next)}
      title={number ? `¿Eliminar la placa ${formatPlate(number)}?` : "¿Eliminar la placa sin número?"}
      description={`Se elimina del pedido ${order.order_number} de ${order.customer}. No se puede deshacer.`}
      confirmLabel="Eliminar placa"
      onConfirm={onConfirm}
      loading={saving}
    />
  );
}
