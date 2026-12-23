"use client";

import { EmptyState } from "@/components/empty-state";
import { LineList } from "@/features/portal/components/line-list";
import { SaveStatus } from "@/features/portal/components/save-status";
import { StepHeading } from "@/features/portal/components/step-heading";
import { SubmitBar } from "@/features/portal/components/submit-bar";
import { usePortalPedidoState } from "@/features/portal/context/portal-pedido-context";
import { type PedidoLine, plateCount } from "@/features/portal/schemas";

type PedidoPanelProps = { lines: PedidoLine[]; sendLabel: string; onSend: () => void };

export function PedidoPanel({ lines, sendLabel, onSend }: PedidoPanelProps) {
  const { save } = usePortalPedidoState();

  return (
    <section aria-labelledby="lines-title" className="rounded-lg border border-border bg-card">
      <div className="flex min-h-16 items-center justify-between gap-3 border-b border-border px-4">
        <StepHeading id="lines-title" step={2}>
          Revisa y envía
        </StepHeading>
        <SaveStatus status={save} />
      </div>
      {lines.length === 0 ? (
        <EmptyState message="Aún no tienes placas en tu pedido." />
      ) : (
        <>
          <LineList lines={lines} />
          <SubmitBar count={plateCount(lines)} label={sendLabel} onSend={onSend} />
        </>
      )}
    </section>
  );
}
