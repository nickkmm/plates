import { StatusBadge } from "@/components/status-badge";
import { DetailList } from "@/features/production/components/detail-list";
import { STATUS_TONES } from "@/features/production/components/production-table";
import { PRODUCTION_STATUS_LABELS, type ProductionOrder } from "@/features/production/schemas";
import { formatDate } from "@/lib/format";

export type OrderSummaryData = Pick<
  ProductionOrder,
  | "status"
  | "order_date"
  | "customer"
  | "delivery_date"
  | "client_order_number"
  | "tracking_number"
  | "notes"
  | "received_by"
  | "plates"
>;

// The order's status and data: the top of the order panel. Any voided plate
// marks the order "Pedido anulado", as the old Flask detail did.
export function OrderDetailSummary({ order }: { order: OrderSummaryData }) {
  const voided = order.plates.some((plate) => plate.is_voided);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge
          tone={STATUS_TONES[order.status] ?? "neutral"}
          label={PRODUCTION_STATUS_LABELS[order.status] ?? order.status}
        />
        {voided && <StatusBadge tone="danger" label="Pedido anulado" />}
      </div>
      <DetailList
        items={[
          { label: "Fecha", value: formatDate(order.order_date) },
          { label: "Cliente", value: order.customer },
          { label: "Fecha de entrega", value: order.delivery_date && formatDate(order.delivery_date) },
          { label: "Referencia del cliente", value: order.client_order_number },
          { label: "Guía", value: order.tracking_number },
          { label: "Observaciones", value: order.notes },
          { label: "Recoge", value: order.received_by },
        ]}
      />
    </div>
  );
}
