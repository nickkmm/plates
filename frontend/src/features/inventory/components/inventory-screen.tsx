"use client";

import { InventoryNoPermission } from "@/features/inventory/components/inventory-no-permission";
import { InventoryView } from "@/features/inventory/components/inventory-view";
import { usePermission } from "@/lib/auth";

// The screen is for inventory.manage, as the Flask one was; the API enforces
// it again. The shell renders pages only once the session is known.
export function InventoryScreen() {
  const allowed = usePermission("inventory.manage");
  return allowed ? <InventoryView /> : <InventoryNoPermission />;
}
