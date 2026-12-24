import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";

type PedidoActionsProps = {
  pedidoId: number;
  canCapture: boolean;
  children: ReactNode;
};

export function PedidoActions({ pedidoId, canCapture, children }: PedidoActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canCapture && (
        <Link href={`/orders/new?customer_pedido_id=${pedidoId}`} className={buttonVariants({ variant: "primary" })}>
          Crear pedido
        </Link>
      )}
      {children}
    </div>
  );
}
