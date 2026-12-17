import { StatusBadge } from "@/components/status-badge";
import { type Declaration, STAGE_TONES, stageLabel } from "@/features/declarations/schemas";

// The top of the detail: its number, its stage and who declared.
export function DeclarationHeader({ declaration }: { declaration: Declaration }) {
  const { declarant } = declaration;
  const document = [declarant.document_type, declarant.document_number].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold text-foreground">Declaración #{declaration.id}</h2>
        <StatusBadge tone={STAGE_TONES[declaration.stage] ?? "neutral"} label={stageLabel(declaration.stage)} />
      </div>
      <p className="text-sm break-words text-muted-foreground">
        {declarant.name || "Sin nombre"}
        {document && `, ${document}`}
      </p>
    </div>
  );
}
