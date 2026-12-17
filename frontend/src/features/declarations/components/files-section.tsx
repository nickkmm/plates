import { DownloadIcon, ExternalLinkIcon } from "lucide-react";
import { PhotoThumbnail } from "@/components/photo-thumbnail";
import { buttonVariants } from "@/components/ui/button";
import { DetailSection } from "@/features/declarations/components/detail-section";
import type { Declaration } from "@/features/declarations/schemas";

const LINK =
  "inline-flex min-h-11 items-center gap-1.5 self-start rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring";

// The declarant's signature (one for every card), the notarized PDF, the
// cédula photos and the ZIP of every photo. Every URL comes from the API.
export function FilesSection({ declaration }: { declaration: Declaration }) {
  const { files, photos_zip_url: zip } = declaration;
  const cedula = [
    { url: files.id_front, label: "Cédula, frente" },
    { url: files.id_back, label: "Cédula, atrás" },
  ].filter((photo): photo is { url: string; label: string } => photo.url !== null);
  const empty = !files.signature && !files.notarized_pdf && cedula.length === 0 && !zip;
  return (
    <DetailSection title="Archivos">
      {empty && <p className="text-sm text-muted-foreground">Sin archivos adjuntos</p>}
      {files.signature && (
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold text-foreground">Firma del declarante</h4>
          {/* eslint-disable-next-line @next/next/no-img-element -- a cookie-authenticated /api file */}
          <img src={files.signature} alt="Firma del declarante" className="h-28 w-full max-w-80 rounded-md border bg-white object-contain" />
          <a href={files.signature} target="_blank" rel="noopener noreferrer" className={LINK}>
            <ExternalLinkIcon aria-hidden="true" className="size-4" />
            Abrir la firma
          </a>
        </div>
      )}
      {files.notarized_pdf && (
        <a href={files.notarized_pdf} target="_blank" rel="noopener noreferrer" className={LINK}>
          <ExternalLinkIcon aria-hidden="true" className="size-4" />
          Abrir el PDF notariado
        </a>
      )}
      {cedula.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold text-foreground">Cédula del declarante</h4>
          <div className="flex flex-wrap gap-2">
            {cedula.map((photo) => (
              <PhotoThumbnail key={photo.label} src={photo.url} label={photo.label} />
            ))}
          </div>
        </div>
      )}
      {zip && (
        <a href={zip} className={buttonVariants({ variant: "ghost", className: "self-start" })}>
          <DownloadIcon aria-hidden="true" />
          Descargar todas las fotos (ZIP)
        </a>
      )}
    </DetailSection>
  );
}
