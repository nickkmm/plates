"use client";

import { useState } from "react";
import { DetailList } from "@/features/production/components/detail-list";
import type { ProductionDelivery } from "@/features/production/schemas";
import { formatDateTime } from "@/lib/format";

type OrderDeliveryDetailsProps = { orderId: number; delivery: ProductionDelivery };

// Who received a delivered order, with the signature on a white surface so
// the ink reads in dark mode too. An order delivered before the signature
// existed says so instead, and a signature that fails to load says so in its place.
export function OrderDeliveryDetails({ orderId, delivery }: OrderDeliveryDetailsProps) {
  const [failed, setFailed] = useState(false);
  if (delivery.legacy) {
    return <p className="text-sm text-muted-foreground">Entregado sin firma (antes de la firma digital)</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <DetailList
        items={[
          { label: "Recibió", value: delivery.received_by_name },
          { label: "Documento", value: delivery.received_by_document },
          { label: "Fecha", value: delivery.delivered_at && formatDateTime(delivery.delivered_at) },
          { label: "Entregó", value: delivery.delivered_by },
        ]}
      />
      {delivery.has_signature && failed && (
        <p className="flex h-32 w-full max-w-sm items-center justify-center rounded-md border bg-muted p-2 text-center text-sm text-muted-foreground">
          No pudimos cargar la firma
        </p>
      )}
      {delivery.has_signature && !failed && (
        // eslint-disable-next-line @next/next/no-img-element -- a cookie-authenticated /api file, not a static asset next/image could optimize
        <img
          src={`/api/production-orders/${orderId}/delivery/signature`}
          alt="Firma de quien recibió"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-32 w-full max-w-sm rounded-md border bg-white object-contain p-2"
        />
      )}
    </div>
  );
}
