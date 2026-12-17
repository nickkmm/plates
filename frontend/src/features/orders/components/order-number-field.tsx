"use client";

import { useOrderLookup } from "@/features/orders/api/use-order-lookup";
import { ExistingOrdersWarning } from "@/features/orders/components/existing-orders-warning";
import { TextField } from "@/features/orders/components/text-field";
import { useDraftActions, useDraftHeader } from "@/features/orders/context/order-draft-context";
import { useDraftField } from "@/features/orders/hooks/use-draft-field";
import { usePermission } from "@/lib/auth";

// N.º de pedido, with the warning when other orders already have it.
export function OrderNumberField() {
  const { order_number: value } = useDraftHeader();
  const { dispatch } = useDraftActions();
  const field = useDraftField("order_number");
  const orders = useOrderLookup("order_number", value.trim() || null);
  const canViewOrders = usePermission("records.view");
  const warningId = `${field.id}-warning`;

  return (
    <TextField
      {...field}
      label="N.º de pedido"
      value={value}
      onChange={(next) => dispatch({ type: "setHeader", field: "order_number", value: next })}
      required
      warning={{
        id: warningId,
        node: <ExistingOrdersWarning id={warningId} orders={orders} linked={canViewOrders} />,
      }}
    />
  );
}
