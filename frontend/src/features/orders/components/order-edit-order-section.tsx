import { EditCheckField } from "@/features/orders/components/edit-check-field";
import { EditSuggestField } from "@/features/orders/components/edit-suggest-field";
import { EditTextField } from "@/features/orders/components/edit-text-field";
import { PanelSection } from "@/features/orders/components/panel-section";

type OrderEditOrderSectionProps = {
  /** Today in Bogota: the order date can't be later. */
  today: string;
  /** Customer names that match what was typed in Solicitado por. */
  requesters: readonly string[];
};

// The order's own fields in the edit form: date, number, who asked for it
// and whether the whole order is voided.
export function OrderEditOrderSection({ today, requesters }: OrderEditOrderSectionProps) {
  return (
    <PanelSection title="Pedido">
      <div className="grid gap-4 sm:grid-cols-2">
        <EditTextField name="order_date" label="Fecha" type="date" max={today} required />
        <EditTextField name="order_number" label="N.º de pedido" required />
        <div className="sm:col-span-2">
          <EditSuggestField
            name="requested_by"
            label="Solicitado por"
            suggestions={requesters}
            listLabel="Clientes"
            hint="Cambia el cliente del pedido; no edita los datos del cliente."
            required
          />
        </div>
        <div className="sm:col-span-2">
          <EditCheckField name="is_voided" label="Orden anulada" control="switch" hint="Anula todas las placas del pedido." />
        </div>
      </div>
    </PanelSection>
  );
}
