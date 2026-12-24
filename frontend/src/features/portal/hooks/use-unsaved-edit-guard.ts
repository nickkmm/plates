import { toastError } from "@/components/toast";
import { usePortalPedidoState } from "@/features/portal/context/portal-pedido-context";
import { focusSaveButton, sameDraft } from "@/features/portal/schemas";
import { formatPlate } from "@/lib/format";

export function useUnsavedEditGuard(): () => boolean {
  const { editing } = usePortalPedidoState();

  return () => {
    if (!editing || sameDraft(editing.draft, editing.stored)) return false;
    const editorOnScreen = focusSaveButton(editing.lineId);
    if (!editorOnScreen) return false;
    toastError(`Primero guarda o cancela los cambios de la placa ${formatPlate(editing.stored.plate_number)}.`);
    return true;
  };
}
