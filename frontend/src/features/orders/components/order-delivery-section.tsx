import { FieldList } from "@/features/orders/components/field-list";
import { PanelSection } from "@/features/orders/components/panel-section";
import type { OrderDelivery } from "@/features/orders/schemas";
import { formatDateTime } from "@/lib/format";

// The handover of a delivered order: who received it, when, who delivered
// it, and the recipient's signature when there is one.
export function OrderDeliverySection({ orderId, delivery }: { orderId: number; delivery: OrderDelivery }) {
  if (delivery.legacy) {
    return (
      <PanelSection title="Entrega">
        <p className="text-sm text-muted-foreground">Se entregó sin firma, antes de la entrega con firma digital.</p>
      </PanelSection>
    );
  }
  const received = [delivery.received_by_name, delivery.received_by_document && `(${delivery.received_by_document})`]
    .filter(Boolean)
    .join(" ");

  return (
    <PanelSection title="Entrega">
      <FieldList
        fields={[
          { label: "Recibió", value: received },
          { label: "Fecha y hora", value: delivery.delivered_at && formatDateTime(delivery.delivered_at) },
          { label: "Entregó", value: delivery.delivered_by },
        ]}
      />
      {delivery.has_signature && (
        // The signature is an authenticated API image: a plain img sends the cookie.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/production-orders/${orderId}/delivery/signature`}
          alt={`Firma de ${delivery.received_by_name ?? "quien recibió"}`}
          className="h-32 w-full max-w-sm rounded-lg border bg-white object-contain"
        />
      )}
    </PanelSection>
  );
}
