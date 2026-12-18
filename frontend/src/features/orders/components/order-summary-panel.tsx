"use client";

import { useMemo } from "react";
import { DiscardDraftButton } from "@/features/orders/components/discard-draft-button";
import { OrderSummary } from "@/features/orders/components/order-summary";
import { ReadyOrdersSection } from "@/features/orders/components/ready-orders-section";
import { SaveOrderButton } from "@/features/orders/components/save-order-button";
import { useOrderDraft } from "@/features/orders/context/order-draft-context";
import { useTariffs } from "@/features/orders/hooks/use-tariffs";
import { draftTotals } from "@/features/orders/totals";
import { Can } from "@/lib/auth";

// The right column: sticky beside the form on wide screens, after it on
// narrow ones, where the bottom bar holds the save button.
export function OrderSummaryPanel() {
  const { customer, header, lines } = useOrderDraft();
  const tariffs = useTariffs();
  const totals = useMemo(() => draftTotals(lines, tariffs), [lines, tariffs]);

  return (
    <aside
      aria-label="Resumen del pedido"
      className="flex flex-col gap-4 rounded-lg border bg-card p-4 xl:sticky xl:top-20"
    >
      <h2 className="text-lg font-semibold text-foreground">Resumen</h2>
      <OrderSummary
        customer={customer.name.trim()}
        paymentMethod={header.payment_method}
        lines={lines}
        tariffs={tariffs}
        totals={totals}
      />
      <Can permission="production.view">
        <Can permission="production.deliver">
          <ReadyOrdersSection />
        </Can>
      </Can>
      <div className="flex flex-col gap-2">
        <SaveOrderButton showShortcut className="hidden xl:inline-flex" />
        <DiscardDraftButton />
      </div>
    </aside>
  );
}
