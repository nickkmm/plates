"use client";

import { useEffect } from "react";
import { orderCommandSource } from "@/features/orders/commands";
import { registerCommands } from "@/features/shell";

// Adds the orders to the Ctrl+K palette while mounted; the app layout mounts
// it once, so every Next page can find an order.
export function OrderCommandSource() {
  useEffect(() => registerCommands(orderCommandSource), []);
  return null;
}
