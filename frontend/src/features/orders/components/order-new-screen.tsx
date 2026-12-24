"use client";

import { OrderForm } from "@/features/orders/components/order-form";
import { OrderNewNoPermission } from "@/features/orders/components/order-new-no-permission";
import { OrderSettingsGate } from "@/features/orders/components/order-settings-gate";
import { OrderDraftProvider } from "@/features/orders/context/order-draft-context";
import { OrderPrefillProvider } from "@/features/orders/context/order-prefill-context";
import { OrderSaveProvider } from "@/features/orders/context/order-save-context";
import { usePermission, useSession } from "@/lib/auth";

// The point of sale, for orders.capture; the API enforces it again. The shell
// renders pages only once the session is known. The key starts a new draft if
// another user signs in.
export function OrderNewScreen() {
  const { user } = useSession();
  const allowed = usePermission("orders.capture");
  if (!user || !allowed) return <OrderNewNoPermission />;

  return (
    <OrderSettingsGate>
      <OrderDraftProvider key={user.id} userId={user.id}>
        <OrderSaveProvider>
          <OrderPrefillProvider>
            <OrderForm />
          </OrderPrefillProvider>
        </OrderSaveProvider>
      </OrderDraftProvider>
    </OrderSettingsGate>
  );
}
