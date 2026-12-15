import { StatusBadge } from "@/components/status-badge";
import { FieldList } from "@/features/orders/components/field-list";
import { type Order, receiptText } from "@/features/orders/schemas";
import { PRODUCTION_STATUS_LABELS, PRODUCTION_STATUS_TONES } from "@/features/production";
import { formatDate } from "@/lib/format";

// The order's date, its production state and the point-of-sale fields it has.
export function OrderHeaderSection({ order }: { order: Order }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-foreground tabular-nums">{formatDate(order.order_date)}</span>
        <StatusBadge
          tone={PRODUCTION_STATUS_TONES[order.production_status] ?? "neutral"}
          label={PRODUCTION_STATUS_LABELS[order.production_status] ?? order.production_status}
        />
        {order.is_voided && <StatusBadge tone="danger" label="Anulado" />}
      </div>
      <FieldList
        fields={[
          { label: "Solicitado por", value: order.requested_by },
          { label: "Tipo y número de recibo", value: receiptText(order) },
          { label: "Forma de pago", value: order.payment_method },
          { label: "Fecha de pago", value: order.payment_date && formatDate(order.payment_date) },
          { label: "Guía", value: order.tracking_number },
          { label: "Referencia del cliente", value: order.client_order_number },
          { label: "Fecha de entrega", value: order.delivery_date && formatDate(order.delivery_date) },
          { label: "Despachado por", value: order.dispatched_by },
          { label: "Recibido por", value: order.received_by },
          { label: "Notas", value: order.notes },
        ]}
      />
    </div>
  );
}
