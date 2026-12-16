import type { Metadata } from "next";
import { OrderNewScreen } from "@/features/orders";

export const metadata: Metadata = {
  title: "Nuevo pedido",
};

export default function OrderNewPage() {
  return <OrderNewScreen />;
}
