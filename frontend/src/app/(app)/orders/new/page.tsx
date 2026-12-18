import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/orders/new/loading";
import { OrderNewScreen } from "@/features/orders";

export const metadata: Metadata = {
  title: "Nuevo pedido",
};

// The screen reads ?declaration_id= on the client, so it renders inside Suspense.
export default function OrderNewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <OrderNewScreen />
    </Suspense>
  );
}
