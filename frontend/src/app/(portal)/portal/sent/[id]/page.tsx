import type { Metadata } from "next";
import { SentPedidoNotFound, SentPedidoScreen } from "@/features/portal";

export const metadata: Metadata = {
  title: "Pedido enviado",
};

export default async function SentPedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return /^\d{1,9}$/.test(id) ? <SentPedidoScreen pedidoId={Number(id)} /> : <SentPedidoNotFound />;
}
