"use client";

import { useRef, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { FormBanner } from "@/components/form-banner";
import { Button } from "@/components/ui/button";
import { useOpenPedido } from "@/features/portal/api/use-open-pedido";
import { EditorSkeleton } from "@/features/portal/components/editor-skeleton";
import type { EditLineHandle } from "@/features/portal/components/edit-line-form";
import { LineList } from "@/features/portal/components/line-list";
import { NEW_LINE_ID, NewLineForm } from "@/features/portal/components/new-line-form";
import { PedidoImport } from "@/features/portal/components/pedido-import";
import { SaveStatus } from "@/features/portal/components/save-status";
import { SubmitBar } from "@/features/portal/components/submit-bar";
import { SubmitDialog } from "@/features/portal/components/submit-dialog";
import { usePortalPedidoState } from "@/features/portal/context/portal-pedido-context";
import { plateCount } from "@/features/portal/schemas";

const MSG_LOAD_FAILED = "No pudimos cargar tu pedido. Revisa tu conexión e inténtalo de nuevo.";

export function PedidoEditor() {
  const pedido = useOpenPedido();
  const { save } = usePortalPedidoState();
  const editingLine = useRef<EditLineHandle>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [triedEmpty, setTriedEmpty] = useState(false);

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

  function handleNewLineFailure(message: string | null) {
    setTriedEmpty(false);
    setFailure(message);
  }

  function focusNewLine() {
    document.getElementById(`${NEW_LINE_ID}-plate_number`)?.focus();
  }

  async function handleSend() {
    setTriedEmpty(count === 0);
    if (count === 0) return focusNewLine();
    if (editingLine.current && !(await editingLine.current.finish())) return;
    setSending(true);
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="lines-title" className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="lines-title" className="text-base font-semibold">
            Placas
          </h2>
          <SaveStatus status={save} />
        </div>
        {failure && <FormBanner message={failure} />}
        <div className="rounded-lg border border-border bg-card">
          {lines.length === 0 ? (
            <EmptyState
              message="Aún no tienes placas en tu pedido."
              action={
                <Button
                  type="button"
                  variant="ghost"
                  onClick={focusNewLine}
                >
                  Agregar placa
                </Button>
              }
            />
          ) : (
            <LineList lines={lines} editingRef={editingLine} onFailure={setFailure} />
          )}
        </div>
      </section>
      <div className="rounded-lg border border-border bg-card p-4">
        <NewLineForm onFailure={handleNewLineFailure} />
      </div>
      <PedidoImport storedPlates={count} />
      <SubmitBar count={count} missing={triedEmpty && count === 0} onSend={handleSend} />
      <SubmitDialog open={sending} onOpenChange={setSending} count={count} />
    </div>
  );
}
