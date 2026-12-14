"use client";

import { PricesNoPermission } from "@/features/pricing/components/prices-no-permission";
import { PricesView } from "@/features/pricing/components/prices-view";
import { usePermission } from "@/lib/auth";

// The screen is for pricing.manage, as the Flask one was; the API enforces it
// again. The shell renders pages only once the session is known.
export function PricesScreen() {
  const allowed = usePermission("pricing.manage");
  return allowed ? <PricesView /> : <PricesNoPermission />;
}
