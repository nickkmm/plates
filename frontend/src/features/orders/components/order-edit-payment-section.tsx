import { EditChoiceField } from "@/features/orders/components/edit-choice-field";
import { EditTextField } from "@/features/orders/components/edit-text-field";
import { PanelSection } from "@/features/orders/components/panel-section";
import { RECEIPT_TYPES } from "@/features/orders/schemas";
import { PAYMENT_METHODS } from "@/lib/plate-values";

// The receipt and the payment of the order in the edit form.
export function OrderEditPaymentSection() {
  return (
    <PanelSection title="Pago">
      <div className="grid gap-4 sm:grid-cols-2">
        <EditChoiceField name="receipt_type" label="Tipo de comprobante" options={RECEIPT_TYPES} noneLabel="Sin comprobante" />
        <EditTextField name="receipt_number" label="N.º de comprobante" />
        <EditChoiceField name="payment_method" label="Forma de pago" options={PAYMENT_METHODS} noneLabel="Sin definir" />
        <EditTextField name="payment_date" label="Fecha de pago" type="date" />
      </div>
    </PanelSection>
  );
}
