import { DownloadIcon } from "lucide-react";
import { PhotoThumbnail } from "@/components/photo-thumbnail";
import { buttonVariants } from "@/components/ui/button";
import { DeclarationCardDetails } from "@/features/production/components/declaration-card-details";
import { DetailList, DetailSection } from "@/features/production/components/detail-list";
import type { ProductionDeclaration } from "@/features/production/schemas";

type DeclarationSectionProps = {
  declaration: ProductionDeclaration;
  /** The user has declarations.review: an approved declaration offers its PDF. */
  canDownloadPdf: boolean;
};

// A declaration linked to the order: the declarant, the cédula photos and
// each ownership card. Only a reviewer gets the PDF, and only once approved
// (production.view can't download it).
export function DeclarationSection({ declaration, canDownloadPdf }: DeclarationSectionProps) {
  const { id } = declaration;
  const document = [declaration.declarant_document_type, declaration.declarant_document_number].filter(Boolean).join(" ");
  const idPhotos = [
    { kind: "id_front", label: "Cédula, frente", shown: declaration.has_id_front },
    { kind: "id_back", label: "Cédula, atrás", shown: declaration.has_id_back },
  ].filter((photo) => photo.shown);
  return (
    <DetailSection
      title={`Declaración #${id}`}
      action={
        canDownloadPdf &&
        declaration.status === "approved" && (
          <a href={`/api/declarations/${id}/pdf`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <DownloadIcon aria-hidden="true" />
            Descargar PDF
          </a>
        )
      }
    >
      <DetailList
        items={[
          { label: "Declarante", value: declaration.declarant_name },
          { label: "Documento", value: document },
          { label: "Teléfono", value: declaration.declarant_phone },
        ]}
      />
      {idPhotos.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold text-foreground">Cédula del declarante</h4>
          <div className="flex flex-wrap gap-2">
            {idPhotos.map((photo) => (
              <PhotoThumbnail key={photo.kind} src={`/api/declarations/${id}/files/${photo.kind}`} label={photo.label} />
            ))}
          </div>
        </div>
      )}
      {declaration.cards.map((card, index) => (
        <DeclarationCardDetails key={card.id} declarationId={id} card={card} number={index + 1} />
      ))}
    </DetailSection>
  );
}
