import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/inventory/loading";
import { InventoryScreen } from "@/features/inventory";

export const metadata: Metadata = {
  title: "Inventario",
};

// The screen reads the open form (?registrar=1) from the URL on the client,
// so it renders inside Suspense.
export default function InventoryPage() {
  return (
    <Suspense fallback={<Loading />}>
      <InventoryScreen />
    </Suspense>
  );
}
