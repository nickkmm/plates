"use client";

import { useOrderLookup } from "@/features/orders/api/use-order-lookup";
import { useAssignsOrderNumber } from "@/features/orders/api/use-order-settings";
import { ExistingOrdersWarning } from "@/features/orders/components/existing-orders-warning";
import { TextField } from "@/features/orders/components/text-field";
import { useDraftActions, useDraftHeader, useDraftSource } from "@/features/orders/context/order-draft-context";
import { useDraftField } from "@/features/orders/hooks/use-draft-field";
import { usePermission } from "@/lib/auth";

const LABEL = "N.º de pedido";

function TypedOrderNumberField() {
  const { order_number: value } = useDraftHeader();
  const { dispatch } = useDraftActions();
  const field = useDraftField("order_number");
  const orders = useOrderLookup("order_number", value.trim() || null);
  const canViewOrders = usePermission("records.view");
  const warningId = `${field.id}-warning`;

  return (
    <TextField
      {...field}
      label={LABEL}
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

function AssignedOrderNumberField() {
  const { order_number: documentNumber } = useDraftHeader();
  const isFromFile = useDraftSource().kind === "file";
  const { id, error, disabled } = useDraftField("order_number");

  return (
    <TextField
      id={id}
      error={error}
      disabled={disabled}
      label={LABEL}
      value="Se asigna al guardar"
      hint={isFromFile && documentNumber ? `Número en el documento: ${documentNumber}` : undefined}
      readOnly
    />
  );
}

export function OrderNumberField() {
  return useAssignsOrderNumber() ? <AssignedOrderNumberField /> : <TypedOrderNumberField />;
}
