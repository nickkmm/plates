import { Button } from "@/components/ui/button";
import { useDeliveryDraft } from "@/features/production/context/delivery-draft-context";

type DeliveryFormFooterProps = {
  formId: string;
  onCancel: () => void;
  pending?: boolean;
  /** False when the order is no longer ready: nothing to deliver. */
  ready?: boolean;
};

// The side panel's footer for DeliveryForm: its submit button sits outside
// the form and points at it. It is enabled only with a name and a signature.
export function DeliveryFormFooter({ formId, onCancel, pending = false, ready = true }: DeliveryFormFooterProps) {
  const { canConfirm } = useDeliveryDraft();
  return (
    <>
      <Button variant="ghost" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" form={formId} variant="primary" loading={pending} disabled={!canConfirm || !ready}>
        {pending ? "Entregando..." : "Confirmar entrega"}
      </Button>
    </>
  );
}
