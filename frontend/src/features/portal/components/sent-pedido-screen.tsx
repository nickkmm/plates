"use client";

import { useSentPedido } from "@/features/portal/api/use-sent-pedido";
import { BackToSent } from "@/features/portal/components/back-to-sent";
import { LoadFailed } from "@/features/portal/components/load-failed";
import { SentPedidoDetail } from "@/features/portal/components/sent-pedido-detail";
import { SentPedidoNotFound } from "@/features/portal/components/sent-pedido-not-found";
import { SentPedidoSkeleton } from "@/features/portal/components/sent-pedido-skeleton";
import { isGone } from "@/features/portal/schemas";

const MSG_LOAD_FAILED = "No pudimos cargar el pedido. Revisa tu conexión e inténtalo de nuevo.";

export function SentPedidoScreen({ pedidoId }: { pedidoId: number }) {
  const pedido = useSentPedido(pedidoId);
  if (pedido.error && isGone(pedido.error)) return <SentPedidoNotFound />;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-2 lg:max-w-[1080px]">
      <BackToSent />
      {pedido.data ? (
        <SentPedidoDetail pedido={pedido.data} />
      ) : pedido.isPending ? (
        <SentPedidoSkeleton />
      ) : (
        <LoadFailed message={MSG_LOAD_FAILED} onRetry={() => pedido.refetch()} />
      )}
    </div>
  );
}
