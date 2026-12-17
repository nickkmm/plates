"use client";

import { DownloadIcon } from "lucide-react";
import { useId } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DetailSection } from "@/features/declarations/components/detail-section";
import type { Declaration } from "@/features/declarations/schemas";
import { formatDateTime } from "@/lib/format";

type NotarizationSectionProps = {
  declaration: Declaration;
  onNotarizedChange: (notarized: boolean) => void;
  saving: boolean;
};

const ATTENDED_HINT = "Ya tiene pedido: no se puede deshacer.";

// An approved declaration with a PÉRDIDA card waits for its notarized copy:
// the PDF to hand to the client and the Notarizada switch. Without that
// step the PDF is an optional download.
export function NotarizationSection({ declaration, onNotarizedChange, saving }: NotarizationSectionProps) {
  const switchId = useId();
  const hintId = useId();
  const { notarization, pdf_url: pdf } = declaration;
  if (!notarization.needed) {
    if (!pdf) return null;
    return (
      <div className="flex flex-wrap items-center gap-3">
        <a href={pdf} className={buttonVariants({ variant: "ghost" })}>
          <DownloadIcon aria-hidden="true" />
          Descargar PDF
        </a>
        <p className="text-sm text-muted-foreground">Opcional: esta declaración no requiere autenticación notarial.</p>
      </div>
    );
  }
  const attended = declaration.attended_order !== null;
  return (
    <DetailSection title="Autenticación notarial" highlighted={!notarization.received}>
      <p className="text-sm text-foreground">
        {notarization.received
          ? `Recibida el ${notarization.received_at ? formatDateTime(notarization.received_at) : "Sin dato"}, registrada por ${notarization.received_by ?? "Sin dato"}`
          : "Esta declaración tiene tarjetas por pérdida y debe autenticarse en una notaría antes de crear el pedido."}
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {pdf && (
          <a href={pdf} className={buttonVariants({ variant: "ghost" })}>
            <DownloadIcon aria-hidden="true" />
            Descargar PDF para autenticación
          </a>
        )}
        <div className="flex items-center gap-3">
          <Switch
            id={switchId}
            checked={notarization.received}
            disabled={attended || saving}
            aria-describedby={attended ? hintId : undefined}
            onCheckedChange={onNotarizedChange}
          />
          <Label htmlFor={switchId}>Notarizada</Label>
        </div>
      </div>
      {attended && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {ATTENDED_HINT}
        </p>
      )}
    </DetailSection>
  );
}
