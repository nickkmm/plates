"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useOpenPedido } from "@/features/portal/api/use-open-pedido";
import type { EditLineHandle } from "@/features/portal/components/edit-line-form";
import { EditorSkeleton } from "@/features/portal/components/editor-skeleton";
import { NewLineForm } from "@/features/portal/components/new-line-form";
import { PedidoImport } from "@/features/portal/components/pedido-import";
import { PedidoPanel } from "@/features/portal/components/pedido-panel";
import { SubmitDialog } from "@/features/portal/components/submit-dialog";
import { plateCount } from "@/features/portal/schemas";
import { cn } from "@/lib/utils";

const MSG_LOAD_FAILED = "No pudimos cargar tu pedido. Revisa tu conexión e inténtalo de nuevo.";

export function PedidoEditor() {
  const pedido = useOpenPedido();
  const editingLine = useRef<EditLineHandle>(null);
  const [sending, setSending] = useState(false);

  if (pedido.isPending) return <EditorSkeleton />;
  if (!pedido.data) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-4">
        <p className="text-sm">{MSG_LOAD_FAILED}</p>
        <Button type="button" variant="primary" onClick={() => pedido.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }

  const lines = pedido.data.lines;
  const count = plateCount(lines);

  async function handleSend() {
    if (editingLine.current && !(await editingLine.current.finish())) return;
    setSending(true);
  }

  return (
    <div
      className={cn(
        "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]",
        lines.length > 0 && "pb-20 **:scroll-mt-20 **:scroll-mb-24 lg:pb-0",
      )}
    >
      <div className="rounded-lg border border-border bg-card">
        <div className="p-4 sm:p-5">
          <NewLineForm />
        </div>
        <div className="border-t border-border p-4 sm:px-5">
          <PedidoImport storedPlates={count} />
        </div>
      </div>
      <PedidoPanel lines={lines} editingRef={editingLine} onSend={handleSend} />
      <SubmitDialog open={sending} onOpenChange={setSending} count={count} />
    </div>
  );
}
