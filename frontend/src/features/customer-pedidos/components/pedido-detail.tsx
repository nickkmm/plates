import type { ReactNode, Ref } from "react";
import { FormBanner } from "@/components/form-banner";
import { AttendedOrder } from "@/features/customer-pedidos/components/attended-order";
import { PedidoFacts } from "@/features/customer-pedidos/components/pedido-facts";
import { PedidoHeader } from "@/features/customer-pedidos/components/pedido-header";
import { PedidoLines } from "@/features/customer-pedidos/components/pedido-lines";
import { ReturnNote } from "@/features/customer-pedidos/components/return-note";
import type { CustomerPedido } from "@/features/customer-pedidos/schemas";

type PedidoDetailProps = {
  pedido: CustomerPedido;
  headingRef?: Ref<HTMLHeadingElement>;
  banner: string | null;
  actions: ReactNode;
  canOpenOrders: boolean;
  canOpenCustomers: boolean;
};

export function PedidoDetail({ pedido, headingRef, banner, actions, canOpenOrders, canOpenCustomers }: PedidoDetailProps) {
  return (
    <article className="flex flex-col gap-4">
      <PedidoHeader number={pedido.number} state={pedido.state} headingRef={headingRef} />
      {banner && <FormBanner message={banner} />}
      {actions}
      {pedido.order && <AttendedOrder order={pedido.order} linked={canOpenOrders} />}
      {pedido.return_note && <ReturnNote note={pedido.return_note} current={pedido.state === "returned"} />}
      <PedidoFacts pedido={pedido} canOpenCustomers={canOpenCustomers} />
      <PedidoLines pedido={pedido} canOpenOrders={canOpenOrders} />
    </article>
  );
}
