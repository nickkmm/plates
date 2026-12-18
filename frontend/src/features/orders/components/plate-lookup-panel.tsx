"use client";

import { SidePanel } from "@/components/side-panel";
import { usePlateLookup } from "@/features/orders/api/use-plate-lookup";
import { PlateLookupBody } from "@/features/orders/components/plate-lookup-body";
import { FILE_TOO_BIG, asApiError } from "@/features/orders/hooks/use-prefill";

type PlateLookupPanelProps = { open: boolean; onClose: () => void; onOpenOrder: (orderId: number) => void };

// Why the file couldn't be looked up: the API's own message (a 401 never
// gets here: the client refreshes the session or goes to the login page).
function lookupError(error: Error | null): string | null {
  if (!error) return null;
  const apiError = asApiError(error);
  return apiError.status === 413 ? FILE_TOO_BIG : apiError.message;
}

// "Buscar por archivo" over /orders: a pedido file is checked against the
// saved orders, and nothing is saved. It stays mounted while an order opened
// from its result is shown, so closing that order brings the result back.
export function PlateLookupPanel({ open, onClose, onOpenOrder }: PlateLookupPanelProps) {
  const lookup = usePlateLookup();
  const result = lookup.data && lookup.variables ? { fileName: lookup.variables.name, items: lookup.data } : null;

  return (
    <SidePanel open={open} onOpenChange={(next) => !next && onClose()} title="Buscar por archivo">
      <PlateLookupBody
        reading={lookup.isPending}
        error={lookupError(lookup.error)}
        result={result}
        onFile={(file) => lookup.mutate(file)}
        onOpenOrder={onOpenOrder}
      />
    </SidePanel>
  );
}
