"use client";

import { type Ref, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { FormBanner } from "@/components/form-banner";
import type { EditLineHandle } from "@/features/portal/components/edit-line-form";
import { LineList } from "@/features/portal/components/line-list";
import { SaveStatus } from "@/features/portal/components/save-status";
import { StepHeading } from "@/features/portal/components/step-heading";
import { SubmitBar } from "@/features/portal/components/submit-bar";
import { usePortalPedidoState } from "@/features/portal/context/portal-pedido-context";
import { type PedidoLine, plateCount } from "@/features/portal/schemas";

type PedidoPanelProps = { lines: PedidoLine[]; editingRef: Ref<EditLineHandle>; onSend: () => void };

export function PedidoPanel({ lines, editingRef, onSend }: PedidoPanelProps) {
  const { save } = usePortalPedidoState();
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <section aria-labelledby="lines-title" className="rounded-lg border border-border bg-card">
      <div className="flex min-h-16 items-center justify-between gap-3 border-b border-border px-4">
        <StepHeading id="lines-title" step={2}>
          Revisa y envía
        </StepHeading>
        <SaveStatus status={save} />
      </div>
      {failure && (
        <div className="p-4">
          <FormBanner message={failure} />
        </div>
      )}
      {lines.length === 0 ? (
        <EmptyState message="Aún no tienes placas en tu pedido." />
      ) : (
        <>
          <LineList lines={lines} editingRef={editingRef} onFailure={setFailure} />
          <SubmitBar count={plateCount(lines)} onSend={onSend} />
        </>
      )}
    </section>
  );
}
