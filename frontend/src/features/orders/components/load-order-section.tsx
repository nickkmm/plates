"use client";

import { Loader2Icon } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FileDropzone } from "@/components/file-dropzone";
import { isLinked, linkedSourceName } from "@/features/orders/draft-links";
import { FormSection } from "@/features/orders/components/form-section";
import { usePrefillActions, usePrefillState } from "@/features/orders/context/order-prefill-context";
import { useSaving } from "@/features/orders/context/order-save-context";
import { MAX_FILE_BYTES, PEDIDO_ACCEPT } from "@/features/orders/hooks/use-prefill";

// "Cargar pedido": one pedido file (PDF or Excel) fills the form. It is read
// first; replacing what was typed is asked only then.
export function LoadOrderSection() {
  const { reading, fileError, pending } = usePrefillState();
  const { loadFile, confirmPending, cancelPending } = usePrefillActions();
  const saving = useSaving();
  const loaded = pending?.draft.source;
  const source = loaded && isLinked(loaded) ? linkedSourceName(loaded) : "el archivo";

  return (
    <FormSection title="Cargar pedido">
      <FileDropzone
        accept={PEDIDO_ACCEPT}
        acceptLabel="PDF o Excel"
        maxSizeBytes={MAX_FILE_BYTES}
        onFile={loadFile}
        disabled={reading !== null || saving}
        label="Arrastra el pedido aquí o elige el archivo"
        typeError={() => "Este tipo de archivo no se admite. Sube el pedido en PDF o Excel (.xlsx)."}
        error={fileError}
      />
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground empty:hidden">
        {reading === "file" && (
          <>
            <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            Leyendo el archivo
          </>
        )}
      </p>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) cancelPending();
        }}
        title="Reemplazar los datos del pedido"
        description={`Lo que escribiste en este pedido se reemplaza con los datos de ${source}. No se puede deshacer.`}
        confirmLabel="Reemplazar datos"
        onConfirm={confirmPending}
      />
    </FormSection>
  );
}
