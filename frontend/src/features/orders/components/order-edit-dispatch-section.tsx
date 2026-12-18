import { EditTextField } from "@/features/orders/components/edit-text-field";
import { PanelSection } from "@/features/orders/components/panel-section";

// How the order leaves the workshop, and the notes, in the edit form.
export function OrderEditDispatchSection() {
  return (
    <PanelSection title="Despacho">
      <div className="grid gap-4 sm:grid-cols-2">
        <EditTextField name="tracking_number" label="Guía" />
        <EditTextField name="client_order_number" label="Referencia del cliente" />
        <EditTextField name="delivery_date" label="Fecha de entrega" type="date" />
        <EditTextField name="dispatched_by" label="Responsable de despacho" />
        <div className="sm:col-span-2">
          <EditTextField name="received_by" label="Quien recibe" />
        </div>
        <div className="sm:col-span-2">
          <EditTextField name="notes" label="Observaciones" />
        </div>
      </div>
    </PanelSection>
  );
}
