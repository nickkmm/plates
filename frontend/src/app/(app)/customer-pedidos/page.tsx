import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/customer-pedidos/loading";
import { CustomerPedidosScreen } from "@/features/customer-pedidos";
import { StatusMessage } from "@/features/shell";

export const metadata: Metadata = {
  title: "Pedidos de clientes",
};

export default function CustomerPedidosPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CustomerPedidosScreen
        noPermission={
          <StatusMessage
            title="Sin permiso para esta pantalla"
            message="Tu usuario no puede revisar los pedidos de clientes. Pide a un administrador que te dé acceso."
          />
        }
      />
    </Suspense>
  );
}
