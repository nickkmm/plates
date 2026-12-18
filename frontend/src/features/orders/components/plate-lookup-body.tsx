import { Loader2Icon } from "lucide-react";
import { FileDropzone } from "@/components/file-dropzone";
import { PlateLookupResults } from "@/features/orders/components/plate-lookup-results";
import { MAX_FILE_BYTES, PEDIDO_ACCEPT } from "@/features/orders/hooks/use-prefill";
import type { PlateLookup } from "@/features/orders/schemas";

type PlateLookupBodyProps = {
  /** The file is being looked up: the zone waits. */
  reading: boolean;
  /** Why the last file couldn't be looked up, under the zone. */
  error: string | null;
  result: { fileName: string; items: PlateLookup[] } | null;
  onFile: (file: File) => void;
  onOpenOrder: (orderId: number) => void;
};

// The lookup panel's body: one help line, the zone, the reading line and the
// result. The zone stays above the result, so another file replaces it.
export function PlateLookupBody({ reading, error, result, onFile, onOpenOrder }: PlateLookupBodyProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Sube un pedido para ver si sus placas ya están en otro pedido. No se guarda nada.
      </p>
      <FileDropzone
        accept={PEDIDO_ACCEPT}
        acceptLabel="PDF o Excel"
        maxSizeBytes={MAX_FILE_BYTES}
        onFile={onFile}
        disabled={reading}
        label="Arrastra el pedido aquí o elige el archivo"
        typeError={() => "Este tipo de archivo no se admite. Sube el pedido en PDF o Excel (.xlsx)."}
        error={error}
      />
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground empty:hidden">
        {reading && (
          <>
            <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            Buscando las placas
          </>
        )}
      </p>
      {result && <PlateLookupResults fileName={result.fileName} items={result.items} onOpenOrder={onOpenOrder} />}
    </div>
  );
}
