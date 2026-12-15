import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/orders/loading";
import { OrdersScreen } from "@/features/orders";

export const metadata: Metadata = {
  title: "Pedidos",
};

// The screen reads its filters and open order from the URL on the client, so
// it renders inside Suspense.
export default function OrdersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <OrdersScreen />
    </Suspense>
  );
}
