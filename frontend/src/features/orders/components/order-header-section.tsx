"use client";

import { ChoiceField } from "@/features/orders/components/choice-field";
import { FormSection } from "@/features/orders/components/form-section";
import { OrderNumberField } from "@/features/orders/components/order-number-field";
import { TextField } from "@/features/orders/components/text-field";
import { useDraftActions, useDraftHeader } from "@/features/orders/context/order-draft-context";
import type { DraftHeader } from "@/features/orders/draft-schema";
import { useDraftField } from "@/features/orders/hooks/use-draft-field";
import { useToday } from "@/features/orders/hooks/use-today";
import { RECEIPT_TYPES } from "@/features/orders/schemas";
import { PAYMENT_METHODS } from "@/lib/plate-values";

// Keeps the browser's date field to 4-digit years, the only ones the API reads.
const LAST_DATE = "9999-12-31";

function useHeaderField(field: keyof DraftHeader) {
  const header = useDraftHeader();
  const { dispatch } = useDraftActions();
  return {
    ...useDraftField(field),
    value: header[field] ?? "",
    onChange: (value: string) => dispatch({ type: "setHeader", field, value }),
  };
}

function HeaderTextField({ field, label }: { field: keyof DraftHeader; label: string }) {
  return <TextField {...useHeaderField(field)} label={label} />;
}

function HeaderDateField({ field, label }: { field: keyof DraftHeader; label: string }) {
  return <TextField {...useHeaderField(field)} type="date" max={LAST_DATE} label={label} />;
}

// The order's own data: every header field of /ingest, the required ones first.
export function OrderHeaderSection() {
  const header = useDraftHeader();
  const today = useToday();
  const date = useHeaderField("order_date");
  const payment = useHeaderField("payment_method");
  const receipt = useHeaderField("receipt_type");

  return (
    <FormSection title="Pedido">
      <div className="grid items-start gap-4 sm:grid-cols-2 md:grid-cols-3">
        <OrderNumberField />
        <TextField {...date} value={header.order_date ?? today} type="date" max={today} label="Fecha" required />
        <ChoiceField {...payment} value={header.payment_method} options={PAYMENT_METHODS} label="Forma de pago" required />
        <ChoiceField
          {...receipt}
          value={header.receipt_type}
          options={RECEIPT_TYPES}
          noneLabel="Sin comprobante"
          label="Tipo de comprobante"
        />
        <HeaderTextField field="receipt_number" label="N.º de comprobante" />
        <HeaderTextField field="tracking_number" label="Guía" />
        <HeaderTextField field="client_order_number" label="Referencia del cliente" />
        <HeaderDateField field="delivery_date" label="Fecha de entrega" />
        <HeaderDateField field="payment_date" label="Fecha de pago" />
        <HeaderTextField field="dispatched_by" label="Responsable del despacho" />
        <HeaderTextField field="received_by" label="Quien recibe" />
      </div>
      <HeaderTextField field="notes" label="Observaciones" />
    </FormSection>
  );
}