"use client";

import { useState } from "react";
import { useOpenPedido } from "@/features/portal/api/use-open-pedido";
import { EditorSkeleton } from "@/features/portal/components/editor-skeleton";
import { LoadFailed } from "@/features/portal/components/load-failed";
import { PedidoColumns } from "@/features/portal/components/pedido-columns";
import { PedidoImport } from "@/features/portal/components/pedido-import";
import { SUBMIT_BAR_SPACE } from "@/features/portal/components/submit-bar";
import { SubmitDialog } from "@/features/portal/components/submit-dialog";
import { plateCount } from "@/features/portal/schemas";

const MSG_LOAD_FAILED = "No pudimos cargar tu pedido. Revisa tu conexión e inténtalo de nuevo.";

export function PedidoEditor() {
  const pedido = useOpenPedido();
  const [sending, setSending] = useState(false);

  if (pedido.isPending) return <EditorSkeleton />;
  if (!pedido.data) return <LoadFailed message={MSG_LOAD_FAILED} onRetry={() => pedido.refetch()} />;

  const lines = pedido.data.lines;
  const count = plateCount(lines);

  return (
    <div className={lines.length > 0 ? SUBMIT_BAR_SPACE : undefined}>
      <PedidoColumns
        lines={lines}
        sendLabel="Enviar a INGSE"
        onSend={() => setSending(true)}
        importer={<PedidoImport storedPlates={count} />}
      />
      <SubmitDialog open={sending} onOpenChange={setSending} count={count} />
    </div>
  );
}
