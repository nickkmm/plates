"use client";

import { useState } from "react";
import { PedidoColumns } from "@/features/portal/components/pedido-columns";
import { ResendDialog } from "@/features/portal/components/resend-dialog";
import { PortalPedidoProvider } from "@/features/portal/context/portal-pedido-context";
import type { PortalPedidoDetail } from "@/features/portal/schemas";

export function ReturnedEditor({ pedido }: { pedido: PortalPedidoDetail }) {
  const [sending, setSending] = useState(false);

  return (
    <PortalPedidoProvider target={pedido.id}>
      <PedidoColumns lines={pedido.lines} sendLabel="Reenviar a INGSE" onSend={() => setSending(true)} />
      <ResendDialog open={sending} onOpenChange={setSending} pedido={pedido} />
    </PortalPedidoProvider>
  );
}
