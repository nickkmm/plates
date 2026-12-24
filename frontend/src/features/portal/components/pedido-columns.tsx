"use client";

import type { ReactNode } from "react";
import { NewLineForm } from "@/features/portal/components/new-line-form";
import { PedidoPanel } from "@/features/portal/components/pedido-panel";
import { useUnsavedEditGuard } from "@/features/portal/hooks/use-unsaved-edit-guard";
import type { PedidoLine } from "@/features/portal/schemas";

type PedidoColumnsProps = { lines: PedidoLine[]; sendLabel: string; onSend: () => void; importer?: ReactNode };

export function PedidoColumns({ lines, sendLabel, onSend, importer }: PedidoColumnsProps) {
  const hasUnsavedEdit = useUnsavedEditGuard();

  function handleSend() {
    if (!hasUnsavedEdit()) onSend();
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="rounded-lg border border-border bg-card">
        <div className="p-4 sm:p-5">
          <NewLineForm />
        </div>
        {importer && <div className="border-t border-border p-4 sm:px-5">{importer}</div>}
      </div>
      <PedidoPanel lines={lines} sendLabel={sendLabel} onSend={handleSend} />
    </div>
  );
}
